package com.aerosaga.api;
import com.aerosaga.model.MissionModels.*;
import com.aerosaga.model.FlightGeometry;
import com.aerosaga.workflow.*;
import io.temporal.client.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import jakarta.annotation.PreDestroy;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Service
public class MissionService {
    private static final Logger log = LoggerFactory.getLogger(MissionService.class);
    private final Set<String> failedQueries = ConcurrentHashMap.newKeySet();
    private final WorkflowClient client;
    private final String queue;
    private final ExecutorService queries = Executors.newVirtualThreadPerTaskExecutor();
    private final ConcurrentMap<String,MissionState> cache = new ConcurrentHashMap<>();
    private final Set<String> known = ConcurrentHashMap.newKeySet();
    private volatile boolean fresh = false;
    private volatile long refreshedAt = 0;
    public MissionService(WorkflowClient client, @Value("${aerosaga.queue}") String queue) { this.client = client; this.queue = queue; }
    private WorkflowOptions options(String id) { return WorkflowOptions.newBuilder().setWorkflowId(id).setTaskQueue(queue).build(); }
    public String start(MissionSpec spec) {
        String id = "mission-" + UUID.randomUUID();
        DroneMissionWorkflow stub = client.newWorkflowStub(DroneMissionWorkflow.class, options(id));
        MissionSpec planned = spec.flightPlan()!=null ? spec : new MissionSpec(spec.secondsPerStep(),spec.failDrop(),FlightGeometry.defaultPlan(id.hashCode()));
        WorkflowClient.start(stub::run, planned); known.add(id); return id;
    }
    public String startFleet(FleetSpec spec) {
        String id = "fleet-" + UUID.randomUUID();
        FleetMissionWorkflow stub = client.newWorkflowStub(FleetMissionWorkflow.class, options(id));
        Map<Integer,FlightPlan> plans=new LinkedHashMap<>();
        List<Integer> numbers=spec.droneNumbers()==null?java.util.stream.IntStream.rangeClosed(1,spec.count()).boxed().toList():spec.droneNumbers();
        for(int i:numbers) plans.put(i,FlightGeometry.defaultPlan(i-1));
        if(spec.flightPlans()!=null)plans.putAll(spec.flightPlans());
        WorkflowClient.start(stub::run, new FleetSpec(spec.count(),spec.secondsPerStep(),spec.failDrop(),plans,spec.droneNumbers())); return id;
    }
    public DroneMissionWorkflow stub(String id) { return client.newWorkflowStub(DroneMissionWorkflow.class, id); }
    public MissionState query(String id) { MissionState state = stub(id).state(); cache.put(id,state); return state; }
    public List<MissionState> snapshot() { return cache.values().stream().sorted(Comparator.comparing(MissionState::id)).toList(); }
    public boolean fresh() { return fresh && System.currentTimeMillis()-refreshedAt < 10000; }
    public long refreshedAt() { return refreshedAt; }
    @Scheduled(fixedDelay=1200)
    public void refresh() {
        try {
            // Visibility is persisted by Temporal, not a local in-memory registry.
            try (Stream<WorkflowExecutionMetadata> stream = client.listExecutions("WorkflowType = 'DroneMission'")) {
                stream.limit(500).forEach(m -> known.add(m.getExecution().getWorkflowId()));
            }
            List<Callable<Boolean>> work = new ArrayList<>();
            for (String id : known) {
                MissionState old = cache.get(id);
                if (old != null && old.terminal()) continue;
                work.add(() -> { try { query(id); failedQueries.remove(id); return true; } catch (RuntimeException e) { if(failedQueries.add(id)) log.warn("Temporal state query failed for {}",id,e); return false; } });
            }
            boolean ok = true;
            for (Future<Boolean> f : queries.invokeAll(work, 8, TimeUnit.SECONDS)) {
                try { if (!f.get()) ok = false; } catch (Exception e) { ok = false; }
            }
            fresh = ok; refreshedAt = System.currentTimeMillis();
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); fresh=false; }
          catch (RuntimeException e) { if(fresh) log.warn("Temporal refresh failed",e); fresh=false; }
    }
    @PreDestroy void close() { queries.shutdownNow(); }
}
