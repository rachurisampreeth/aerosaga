package com.aerosaga.model;
import java.util.Map;
import java.util.List;
public final class MissionModels {
    private MissionModels() {}
    public record FlightPlan(Double homeLongitude, Double homeLatitude, Double dropLongitude, Double dropLatitude) {}
    public record MissionSpec(int secondsPerStep, boolean failDrop, FlightPlan flightPlan) {
        public MissionSpec(int secondsPerStep, boolean failDrop) { this(secondsPerStep, failDrop, null); }
    }
    public record FleetSpec(int count, int secondsPerStep, boolean failDrop, Map<Integer,FlightPlan> flightPlans, List<Integer> droneNumbers) {
        public FleetSpec(int count, int secondsPerStep, boolean failDrop) { this(count, secondsPerStep, failDrop, null, null); }
        public FleetSpec(int count, int secondsPerStep, boolean failDrop, Map<Integer,FlightPlan> flightPlans) { this(count, secondsPerStep, failDrop, flightPlans, null); }
    }
    public record MissionState(String id, String phase, String status, Map<String,String> steps,
                               boolean online, int battery, String reason, long remainingMs,
                               long phaseStartedAt, long phaseDurationMs, boolean terminal,
                               FlightPlan flightPlan, int secondsPerStep, long navigationDurationMs,
                               Long navigationElapsedMs) {}
    public record FleetResult(int count, Map<String,Integer> outcomes) {}
    public record GpsPing(String id, double latitude, double longitude, double altitude, long timestamp) {}
}
