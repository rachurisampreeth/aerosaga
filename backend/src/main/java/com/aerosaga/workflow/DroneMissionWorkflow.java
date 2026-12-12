package com.aerosaga.workflow;
import com.aerosaga.model.MissionModels.*;
import io.temporal.workflow.*;
@WorkflowInterface
public interface DroneMissionWorkflow {
    @WorkflowMethod(name="DroneMission") String run(MissionSpec spec);
    @QueryMethod MissionState state();
    @SignalMethod void setOnline(boolean online);
    @SignalMethod void setBattery(int percent);
    @SignalMethod void emergencyAbort();
}
