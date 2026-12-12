package com.aerosaga.config;
import com.aerosaga.workflow.*;
import io.temporal.client.*;
import io.temporal.serviceclient.*;
import io.temporal.worker.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import java.time.Duration;
@Configuration
public class TemporalConfig {
    @Bean(destroyMethod="shutdown") WorkflowServiceStubs temporalService(@Value("${aerosaga.temporal-target}") String target) {
        return WorkflowServiceStubs.newServiceStubs(WorkflowServiceStubsOptions.newBuilder().setTarget(target)
            .setRpcTimeout(Duration.ofSeconds(5)).build());
    }
    @Bean WorkflowClient temporalClient(WorkflowServiceStubs service, @Value("${aerosaga.namespace}") String namespace) {
        return WorkflowClient.newInstance(service, WorkflowClientOptions.newBuilder().setNamespace(namespace).build());
    }
    @Bean(destroyMethod="shutdown") WorkerFactory workerFactory(WorkflowClient client, @Value("${aerosaga.queue}") String queue) {
        WorkerFactory factory = WorkerFactory.newInstance(client);
        Worker worker = factory.newWorker(queue);
        worker.registerWorkflowImplementationTypes(DroneMissionWorkflowImpl.class, FleetMissionWorkflowImpl.class);
        worker.registerActivitiesImplementations(new DroneActivitiesImpl());
        factory.start(); return factory;
    }
}
