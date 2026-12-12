package com.aerosaga.workflow;
import com.aerosaga.model.MissionModels.*;
import io.temporal.workflow.*;
@WorkflowInterface
public interface FleetMissionWorkflow {
    @WorkflowMethod(name="FleetMission") FleetResult run(FleetSpec spec);
}
