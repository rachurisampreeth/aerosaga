package com.aerosaga.workflow;
import io.temporal.activity.*;
@ActivityInterface
public interface DroneActivities {
    void takeoff(String id);
    void navigate(String id);
    void navigationHeartbeat(String id);
    void dropPackage(String id, boolean forceFailure);
    void returnToBase(String id);
}
