package com.aerosaga.api;
import com.aerosaga.model.MissionModels.*;
import com.aerosaga.model.FlightGeometry;
import io.temporal.client.WorkflowNotFoundException;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
@RestController
@RequestMapping("/api")
public class MissionController {
    private final MissionService missions;
    public MissionController(MissionService missions) { this.missions=missions; }
    @GetMapping("/health") public Map<String,Object> health() {
        return Map.of("service","AeroSaga","temporalFresh",missions.fresh(),"status",missions.fresh()?"UP":"DEGRADED");
    }
    @GetMapping("/missions") public Map<String,Object> list() {
        return Map.of("missions",missions.snapshot(),"fresh",missions.fresh(),"refreshedAt",missions.refreshedAt());
    }
    @PostMapping("/missions") @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String,String> start(@RequestBody MissionSpec spec) { validateSeconds(spec.secondsPerStep()); validatePlan(spec.flightPlan()); return Map.of("id", missions.start(spec)); }
    @PostMapping("/fleets") @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String,String> fleet(@RequestBody FleetSpec spec) {
        validateSeconds(spec.secondsPerStep());
        List<Integer> numbers=spec.droneNumbers();
        int count=spec.count();
        if(numbers!=null) {
            if(numbers.isEmpty()||numbers.size()>100||numbers.stream().anyMatch(n->n==null||n<1||n>100)||new HashSet<>(numbers).size()!=numbers.size()) bad("droneNumbers must contain 1–100 unique numbers in the range 1–100");
            if(count!=0&&count!=numbers.size()) bad("count must match droneNumbers length");
            count=numbers.size();
        }
        if(count<1||count>100) bad("count must be 1–100");
        if(spec.flightPlans()!=null) for(var entry:spec.flightPlans().entrySet()) {
            Integer n=entry.getKey();
            if(n==null||entry.getValue()==null||(numbers==null?(n<1||n>count):!numbers.contains(n))) bad("Invalid drone number or missing flight plan");
            validatePlan(entry.getValue());
        }
        return Map.of("id",missions.startFleet(new FleetSpec(count,spec.secondsPerStep(),spec.failDrop(),spec.flightPlans(),numbers)));
    }
    @GetMapping({"/missions/{id}","/missions/{id}/state"}) public MissionState state(@PathVariable String id) { return missions.query(id); }
    public record Online(Boolean online) {} public record Battery(Integer percent) {}
    @PostMapping("/missions/{id}/connection") @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String,String> connection(@PathVariable String id, @RequestBody Online input) {
        if(input.online()==null) bad("online is required");
        active(id); missions.stub(id).setOnline(input.online()); return Map.of("accepted","connection");
    }
    @PostMapping("/missions/{id}/battery") @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String,String> battery(@PathVariable String id, @RequestBody Battery input) {
        if(input.percent()==null||input.percent()<0||input.percent()>100) bad("percent must be 0–100");
        active(id); missions.stub(id).setBattery(input.percent()); return Map.of("accepted","battery");
    }
    @PostMapping("/missions/{id}/abort") @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String,String> abort(@PathVariable String id) { active(id); missions.stub(id).emergencyAbort(); return Map.of("accepted","abort"); }
    private void active(String id) { if(missions.query(id).terminal()) throw new ResponseStatusException(HttpStatus.CONFLICT,"Mission is already terminal"); }
    private static void validatePlan(FlightPlan plan) { try { FlightGeometry.validate(plan); } catch(IllegalArgumentException e) { bad(e.getMessage()); } }
    private static void validateSeconds(int seconds) { if(seconds<2||seconds>1800) bad("secondsPerStep must be 2–1800"); }
    private static void bad(String message) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
    @ExceptionHandler(WorkflowNotFoundException.class) @ResponseStatus(HttpStatus.NOT_FOUND)
    public Map<String,String> notFound() { return Map.of("error","Workflow not found or closed before signal"); }
    @ExceptionHandler(io.temporal.client.WorkflowServiceException.class) @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public Map<String,String> unavailable() { return Map.of("error","Temporal unavailable or query failed"); }
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String,String>> statusError(ResponseStatusException e) { return ResponseEntity.status(e.getStatusCode()).body(Map.of("error",Objects.toString(e.getReason(),"Request rejected"))); }
}
