package com.aerosaga.telemetry;
import com.aerosaga.model.MissionModels.GpsPing;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.util.*;
@RestController
@RequestMapping("/api/telemetry")
public class TelemetryController {
    private final TelemetryGateway gateway;
    public TelemetryController(TelemetryGateway gateway){this.gateway=gateway;}
    @PostMapping public Map<String,Integer> ingest(@RequestBody List<GpsPing> pings){
        if(pings==null||pings.isEmpty()||pings.size()>100 || pings.stream().anyMatch(p->p==null||p.id()==null||p.id().length()>128||p.id().isBlank()||!Double.isFinite(p.latitude())||Math.abs(p.latitude())>90||!Double.isFinite(p.longitude())||Math.abs(p.longitude())>180||!Double.isFinite(p.altitude())||p.altitude()<0||p.altitude()>20000))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid GPS batch");
        gateway.accept(pings);return Map.of("accepted",pings.size());
    }
}
