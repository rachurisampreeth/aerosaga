package com.aerosaga;
import com.aerosaga.api.*;
import com.aerosaga.model.MissionModels.*;
import com.aerosaga.telemetry.*;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.http.MediaType;
import java.util.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
class ApiContractTest {
    MissionService missions; TelemetryGateway gateway; MockMvc mvc;
    @BeforeEach void setup() {
        missions=mock(MissionService.class); gateway=mock(TelemetryGateway.class);
        mvc=MockMvcBuilders.standaloneSetup(new MissionController(missions),new TelemetryController(gateway)).setControllerAdvice(new ApiErrors()).build();
    }
    @Test void stateAliasReturnsWorkflowState() throws Exception {
        when(missions.query("demo")).thenReturn(new MissionState("demo","TAKEOFF","RUNNING",Map.of("TAKEOFF","ACTIVE"),true,100,"",2000,1000,2000,false,null,2,2000,0L));
        mvc.perform(get("/api/missions/demo/state")).andExpect(status().isOk()).andExpect(jsonPath("$.phase").value("TAKEOFF"));
    }
    @Test void explicitFleetList() throws Exception {
        when(missions.startFleet(new FleetSpec(2,2,false,null,List.of(4,99)))).thenReturn("fleet-demo");
        mvc.perform(post("/api/fleets").contentType(MediaType.APPLICATION_JSON).content("{\"droneNumbers\":[4,99],\"secondsPerStep\":2}")).andExpect(status().isAccepted()).andExpect(jsonPath("$.id").value("fleet-demo"));
        verify(missions).startFleet(new FleetSpec(2,2,false,null,List.of(4,99)));
    }
    @Test void rejectsDuplicateDroneNumbers() throws Exception {
        mvc.perform(post("/api/fleets").contentType(MediaType.APPLICATION_JSON).content("{\"droneNumbers\":[4,4],\"secondsPerStep\":2}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").exists());
        verifyNoInteractions(missions);
    }
    @Test void rejectsInvalidGps() throws Exception {
        mvc.perform(post("/api/telemetry").contentType(MediaType.APPLICATION_JSON).content("[{\"id\":\"demo\",\"latitude\":99,\"longitude\":78,\"altitude\":10,\"timestamp\":123}]")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").exists());
        verifyNoInteractions(gateway);
    }
    @Test void acceptsValidGps() throws Exception {
        mvc.perform(post("/api/telemetry").contentType(MediaType.APPLICATION_JSON).content("[{\"id\":\"demo\",\"latitude\":17.4,\"longitude\":78.4,\"altitude\":10,\"timestamp\":123}]")).andExpect(status().isOk()).andExpect(jsonPath("$.accepted").value(1));
        verify(gateway).accept(List.of(new GpsPing("demo",17.4,78.4,10,123)));
    }
    @Test void malformedJsonReturnsError() throws Exception {
        mvc.perform(post("/api/missions").contentType(MediaType.APPLICATION_JSON).content("{")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").exists());
    }
}
