package com.aerosaga;
import com.aerosaga.model.MissionModels.*;
import com.aerosaga.model.FlightGeometry;
import java.util.Map;
import java.util.List;
import com.aerosaga.workflow.*;
import io.temporal.client.*;
import io.temporal.testing.TestWorkflowEnvironment;
import io.temporal.worker.Worker;
import org.junit.jupiter.api.*;
import java.time.Duration;
import static org.junit.jupiter.api.Assertions.*;
class MissionWorkflowTest {
    private TestWorkflowEnvironment env;
    private WorkflowClient client;
    private static final String QUEUE="TEST_DRONES";
    @BeforeEach void setup(){
        env=TestWorkflowEnvironment.newInstance();Worker worker=env.newWorker(QUEUE);
        worker.registerWorkflowImplementationTypes(DroneMissionWorkflowImpl.class,FleetMissionWorkflowImpl.class);
        worker.registerActivitiesImplementations(new DroneActivitiesImpl(false));env.start();client=env.getWorkflowClient();
    }
    @AfterEach void close(){env.close();}
    private DroneMissionWorkflow drone(String id){return client.newWorkflowStub(DroneMissionWorkflow.class,WorkflowOptions.newBuilder().setWorkflowId(id).setTaskQueue(QUEUE).build());}
    private String result(DroneMissionWorkflow d){return WorkflowStub.fromTyped(d).getResult(String.class);}
    @Test void happyPath(){DroneMissionWorkflow d=drone("happy");assertEquals("COMPLETED",d.run(new MissionSpec(2,false)));assertTrue(d.state().terminal());assertEquals("COMPLETED",d.state().steps().get("DROP"));}
    @Test void dropFailureReturns(){DroneMissionWorkflow d=drone("failure");assertEquals("COMPENSATED",d.run(new MissionSpec(2,true)));assertEquals("FAILED",d.state().steps().get("DROP"));assertEquals("COMPLETED",d.state().steps().get("RETURN"));}
    @Test void offlinePausesThenResumes(){DroneMissionWorkflow d=drone("offline");WorkflowClient.start(d::run,new MissionSpec(30,false));
        d.setOnline(false);env.sleep(Duration.ofSeconds(2));MissionState paused=d.state();assertEquals("PAUSED_OFFLINE",paused.status());
        env.sleep(Duration.ofMinutes(2));MissionState later=d.state();assertEquals(paused.phase(),later.phase());assertEquals(paused.remainingMs(),later.remainingMs());
        d.setOnline(true);assertEquals("COMPLETED",result(d));}
    @Test void emergencyAbort(){DroneMissionWorkflow d=drone("abort");WorkflowClient.start(d::run,new MissionSpec(30,false));d.emergencyAbort();assertEquals("ABORTED",result(d));assertEquals("COMPLETED",d.state().steps().get("RETURN"));}
    @Test void lowBattery(){DroneMissionWorkflow d=drone("battery");WorkflowClient.start(d::run,new MissionSpec(30,false));d.setBattery(15);assertEquals("LOW_BATTERY_RETURNED",result(d));assertEquals("COMPLETED",d.state().steps().get("RETURN"));}
    @Test void fleet(){FleetMissionWorkflow f=client.newWorkflowStub(FleetMissionWorkflow.class,WorkflowOptions.newBuilder().setWorkflowId("fleet-test").setTaskQueue(QUEUE).build());FleetResult r=f.run(new FleetSpec(60,2,false));assertEquals(60,r.count());assertEquals(60,r.outcomes().get("COMPLETED"));}
    @Test void customDropUsesDurablePlanAndTravelTime(){
        FlightPlan home=FlightGeometry.defaultPlan(17);
        FlightPlan plan=new FlightPlan(home.homeLongitude(),home.homeLatitude(),home.homeLongitude()+0.002,home.homeLatitude());
        FlightGeometry.validate(plan);
        MissionSpec spec=new MissionSpec(2,false,plan);
        long travel=FlightGeometry.travelMillis(spec);
        assertTrue(travel>2000);
        DroneMissionWorkflow d=drone("custom-drop");
        assertEquals("COMPLETED",d.run(spec));
        MissionState state=d.state();
        assertEquals(plan,state.flightPlan());
        assertEquals(travel,state.navigationDurationMs());
        assertEquals(travel,state.phaseDurationMs());
        assertEquals(Long.valueOf(travel),state.navigationElapsedMs());
        assertEquals(2,state.secondsPerStep());
    }
    @Test void customFleetAssignsSeparateFlightPlans(){
        FlightPlan a=FlightGeometry.defaultPlan(0),b=FlightGeometry.defaultPlan(1);
        FlightPlan custom=new FlightPlan(b.homeLongitude(),b.homeLatitude(),b.homeLongitude()+0.002,b.homeLatitude());
        FleetMissionWorkflow f=client.newWorkflowStub(FleetMissionWorkflow.class,WorkflowOptions.newBuilder().setWorkflowId("custom-fleet").setTaskQueue(QUEUE).build());
        FleetResult result=f.run(new FleetSpec(2,2,false,Map.of(1,a,2,custom)));
        assertEquals(2,result.outcomes().get("COMPLETED"));
        assertEquals(a,client.newWorkflowStub(DroneMissionWorkflow.class,"custom-fleet-drone-1").state().flightPlan());
        assertEquals(custom,client.newWorkflowStub(DroneMissionWorkflow.class,"custom-fleet-drone-2").state().flightPlan());
    }
    @Test void routeValidationRejectsInvalidCoordinates(){
        FlightPlan home=FlightGeometry.defaultPlan(0);
        assertThrows(IllegalArgumentException.class,()->FlightGeometry.validate(new FlightPlan(home.homeLongitude(),home.homeLatitude(),0.0,0.0)));
        assertThrows(IllegalArgumentException.class,()->FlightGeometry.validate(new FlightPlan(home.homeLongitude(),home.homeLatitude(),home.homeLongitude(),home.homeLatitude())));
        assertThrows(IllegalArgumentException.class,()->FlightGeometry.validate(new FlightPlan(home.homeLongitude(),home.homeLatitude(),null,home.homeLatitude())));
    }
    @Test void explicitDroneListPreservesSelectedNumbers(){
        FleetMissionWorkflow f=client.newWorkflowStub(FleetMissionWorkflow.class,WorkflowOptions.newBuilder().setWorkflowId("numbered-fleet").setTaskQueue(QUEUE).build());
        FleetResult r=f.run(new FleetSpec(3,2,false,null,List.of(4,27,99)));
        assertEquals(3,r.outcomes().get("COMPLETED"));
        for(int number:List.of(4,27,99)) assertTrue(client.newWorkflowStub(DroneMissionWorkflow.class,"numbered-fleet-drone-"+number).state().terminal());
    }
    @Test void tenMinuteNavigationUsesDurableTimer(){
        DroneMissionWorkflow d=drone("long-nav");
        WorkflowClient.start(d::run,new MissionSpec(600,false));
        env.sleep(Duration.ofSeconds(605));
        MissionState s=d.state();
        assertEquals("NAVIGATE",s.phase());
        assertEquals(600000L,s.phaseDurationMs());
        assertEquals("COMPLETED",result(d));
    }
}
