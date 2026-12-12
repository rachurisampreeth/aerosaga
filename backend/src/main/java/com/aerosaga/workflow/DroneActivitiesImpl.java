package com.aerosaga.workflow;
import io.temporal.failure.ApplicationFailure;
import io.temporal.activity.Activity;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
public class DroneActivitiesImpl implements DroneActivities {
    private static final Logger log = LoggerFactory.getLogger(DroneActivitiesImpl.class);
    private final boolean continuousHeartbeat;
    public DroneActivitiesImpl() { this(true); }
    // Time-skipping tests use a one-shot heartbeat rather than real-time sleeping.
    public DroneActivitiesImpl(boolean continuousHeartbeat) { this.continuousHeartbeat=continuousHeartbeat; }
    public void navigationHeartbeat(String id) {
        var context=Activity.getExecutionContext();
        long sequence=context.getHeartbeatDetails(Long.class).orElse(0L);
        log.info("{} navigation heartbeat started/resumed at checkpoint {}",id,sequence);
        do {
            context.heartbeat(++sequence);
            if(!continuousHeartbeat) return;
            try { Thread.sleep(1000); }
            catch(InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException("Heartbeat worker interrupted",e); }
        } while(true);
    }
    public void takeoff(String id) { log.info("{} TAKEOFF acknowledged (simulated)", id); }
    public void navigate(String id) { log.info("{} NAVIGATE acknowledged (simulated)", id); }
    public void dropPackage(String id, boolean fail) {
        if (fail) throw ApplicationFailure.newNonRetryableFailure("Simulated package drop failure", "DROP_FAILURE");
        log.info("{} DROP acknowledged (simulated)", id);
    }
    public void returnToBase(String id) { log.info("{} RETURN acknowledged (simulated)", id); }
}
