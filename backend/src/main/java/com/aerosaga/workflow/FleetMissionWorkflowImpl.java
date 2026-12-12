package com.aerosaga.workflow;
import com.aerosaga.model.MissionModels.*;
import io.temporal.workflow.*;
import java.util.*;
public class FleetMissionWorkflowImpl implements FleetMissionWorkflow {
    public FleetResult run(FleetSpec spec) {
        List<Promise<String>> children = new ArrayList<>();
        List<Integer> numbers=spec.droneNumbers()==null?java.util.stream.IntStream.rangeClosed(1,spec.count()).boxed().toList():spec.droneNumbers();
        for (int i : numbers) {
            String id = Workflow.getInfo().getWorkflowId() + "-drone-" + i;
            DroneMissionWorkflow child = Workflow.newChildWorkflowStub(DroneMissionWorkflow.class,
                ChildWorkflowOptions.newBuilder().setWorkflowId(id).build());
            children.add(Async.function(child::run, new MissionSpec(spec.secondsPerStep(), spec.failDrop(), spec.flightPlans()==null?null:spec.flightPlans().get(i)))
                .exceptionally(error -> "WORKFLOW_FAILED"));
        }
        Promise.allOf(children).get();
        Map<String,Integer> outcomes = new LinkedHashMap<>();
        for (Promise<String> child : children) outcomes.merge(child.get(), 1, Integer::sum);
        return new FleetResult(spec.count(), outcomes);
    }
}
