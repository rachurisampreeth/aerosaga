package com.aerosaga.workflow;
import com.aerosaga.model.MissionModels.*;
import com.aerosaga.model.FlightGeometry;
import io.temporal.activity.ActivityOptions;
import io.temporal.activity.ActivityCancellationType;
import io.temporal.common.RetryOptions;
import io.temporal.failure.ActivityFailure;
import io.temporal.workflow.*;
import java.time.Duration;
import java.util.*;

/** All mission decisions, timers and signals live in Temporal's durable history. */
public class DroneMissionWorkflowImpl implements DroneMissionWorkflow {
    private final String workflowId = Workflow.getInfo().getWorkflowId();
    private final Map<String,String> steps = new LinkedHashMap<>();
    private final DroneActivities activities = Workflow.newActivityStub(DroneActivities.class,
        ActivityOptions.newBuilder().setStartToCloseTimeout(Duration.ofSeconds(10))
          .setScheduleToCloseTimeout(Duration.ofMinutes(3))
          .setRetryOptions(RetryOptions.newBuilder().setMaximumAttempts(3).build()).build());
    private boolean online = true, terminal = false;
    private int battery = 100;
    private String phase = "WAITING", status = "PENDING", reason = "";
    private long remainingMs, phaseStartedAt, phaseDurationMs;
    private FlightPlan flightPlan;
    private int secondsPerStep;
    private long navigationDurationMs, navigationElapsedMs;
    public DroneMissionWorkflowImpl() {
        for (String s : List.of("TAKEOFF","NAVIGATE","DROP","RETURN")) steps.put(s,"PENDING");
    }
    public String run(MissionSpec spec) {
        String id = Workflow.getInfo().getWorkflowId();
        flightPlan=spec.flightPlan(); secondsPerStep=spec.secondsPerStep();
        navigationDurationMs=FlightGeometry.travelMillis(spec);
        Saga saga = new Saga(new Saga.Options.Builder().build());
        saga.addCompensation(() -> performReturn(id, spec));
        boolean divert = false;
        try {
            perform("TAKEOFF", spec, false, () -> activities.takeoff(id));
            // Version marker preserves old histories whose navigation had only a durable timer.
            if(Workflow.getVersion("navigation-heartbeat-v1",Workflow.DEFAULT_VERSION,1)==Workflow.DEFAULT_VERSION) {
                perform("NAVIGATE", spec, false, () -> activities.navigate(id));
            } else {
                performNavigation(id,spec);
            }
            perform("DROP", spec, false, () -> activities.dropPackage(id, spec.failDrop()));
        } catch (DivertException e) {
            divert = true;
            if (steps.get(phase) != null && !"COMPLETED".equals(steps.get(phase))) steps.put(phase,"INTERRUPTED");
        } catch (ActivityFailure e) {
            divert = true;
            reason = phase + "_FAILED";
            steps.put(phase,"FAILED");
        }
        if (divert) {
            for (String s : List.of("TAKEOFF","NAVIGATE","DROP"))
                if ("PENDING".equals(steps.get(s))) steps.put(s,"SKIPPED");
        }
        try {
            if (divert) saga.compensate(); else performReturn(id, spec);
            status = reason.isEmpty() ? "COMPLETED" : switch (reason) {
                case "EMERGENCY_ABORT" -> "ABORTED";
                case "LOW_BATTERY" -> "LOW_BATTERY_RETURNED";
                default -> "COMPENSATED";
            };
        } catch (RuntimeException e) {
            // Saga wraps a failed compensating activity in a runtime exception.
            if (!(e instanceof ActivityFailure) && !(e instanceof Saga.CompensationException)) throw e;
            steps.put("RETURN","FAILED"); status = "RETURN_FAILED";
            reason = reason.isEmpty() ? "RETURN_FAILED" : reason + "; RETURN_FAILED";
        }
        terminal = true; phaseStartedAt = 0; remainingMs = 0;
        return status;
    }
    private void performNavigation(String id, MissionSpec spec) {
        DroneActivities monitor=Workflow.newActivityStub(DroneActivities.class,
            ActivityOptions.newBuilder().setStartToCloseTimeout(Duration.ofHours(2))
                .setHeartbeatTimeout(Duration.ofSeconds(10))
                .setCancellationType(ActivityCancellationType.TRY_CANCEL)
                .setRetryOptions(RetryOptions.newBuilder().setInitialInterval(Duration.ofSeconds(1)).setMaximumInterval(Duration.ofSeconds(10)).build())
                .build());
        // The monitor reports worker liveness; flight progress remains a durable workflow timer.
        CancellationScope scope=Workflow.newCancellationScope(() ->
            Async.procedure(monitor::navigationHeartbeat,id).exceptionally(error -> null));
        scope.run();
        try { perform("NAVIGATE",spec,false,() -> activities.navigate(id)); }
        finally { scope.cancel(); }
    }
    private void performReturn(String id, MissionSpec spec) {
        perform("RETURN", spec, true, () -> activities.returnToBase(id));
    }
    private void perform(String step, MissionSpec spec, boolean returning, Runnable command) {
        phase = step;
        phaseDurationMs = (step.equals("NAVIGATE") || step.equals("RETURN")) ? navigationDurationMs : spec.secondsPerStep() * 1000L;
        remainingMs = phaseDurationMs;
        steps.put(step,"ACTIVE");
        // Pause the remaining flight time on disconnect; a durable signal resumes it.
        while (remainingMs > 0) {
            checkStop(returning);
            if (!online) {
                status = "PAUSED_OFFLINE"; phaseStartedAt = 0;
                Workflow.await(() -> online || (!returning && !reason.isEmpty()));
                continue;
            }
            status = returning && !reason.isEmpty() ? "RETURNING_TO_BASE" : "RUNNING";
            phaseStartedAt = Workflow.currentTimeMillis();
            long start = phaseStartedAt;
            boolean interrupted = Workflow.await(Duration.ofMillis(remainingMs),
                () -> !online || (!returning && !reason.isEmpty()));
            remainingMs = interrupted ? Math.max(0, remainingMs - (Workflow.currentTimeMillis() - start)) : 0;
            phaseStartedAt = 0;
            if(step.equals("NAVIGATE")) navigationElapsedMs=phaseDurationMs-remainingMs;
        }
        checkStop(returning);
        while (!online) {
            status = "PAUSED_OFFLINE";
            Workflow.await(() -> online || (!returning && !reason.isEmpty()));
            checkStop(returning);
        }
        status = returning && !reason.isEmpty() ? "RETURNING_TO_BASE" : "RUNNING";
        command.run();
        steps.put(step,"COMPLETED");
        checkStop(returning);
    }
    private void checkStop(boolean returning) {
        if (!returning && !reason.isEmpty()) throw new DivertException();
    }
    private static class DivertException extends RuntimeException {}
    public MissionState state() {
        return new MissionState(workflowId, phase, status,
            new LinkedHashMap<>(steps), online, battery, reason, remainingMs, phaseStartedAt, phaseDurationMs, terminal, flightPlan, secondsPerStep, navigationDurationMs, navigationElapsedMs);
    }
    public void setOnline(boolean value) { if (!terminal) online = value; }
    public void setBattery(int percent) {
        if (!terminal) { battery = Math.max(0, Math.min(100, percent));
            if (battery <= 20 && reason.isEmpty()) reason = "LOW_BATTERY"; }
    }
    public void emergencyAbort() { if (!terminal && reason.isEmpty()) reason = "EMERGENCY_ABORT"; }
}
