package com.aerosaga.telemetry;
import com.aerosaga.api.MissionService;
import com.aerosaga.model.MissionModels.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import org.springframework.web.socket.handler.*;
import java.util.*;
import java.util.concurrent.*;
@Component
public class TelemetryGateway extends TextWebSocketHandler {
    private final MissionService missions;
    private final ObjectMapper mapper;
    private final Map<String,GpsPing> positions = new ConcurrentHashMap<>();
    private final Map<String,WebSocketSession> sessions = new ConcurrentHashMap<>();
    public TelemetryGateway(MissionService missions,ObjectMapper mapper) { this.missions=missions; this.mapper=mapper; }
    public void accept(List<GpsPing> pings) {
        long now=System.currentTimeMillis();
        for (GpsPing p:pings) positions.put(p.id(),new GpsPing(p.id(),p.latitude(),p.longitude(),p.altitude(),now));
    }
    private String payload() throws Exception {
        return mapper.writeValueAsString(Map.of("type","snapshot","missions",missions.snapshot(),"positions",positions.values(),
            "fresh",missions.fresh(),"refreshedAt",missions.refreshedAt(),"serverTime",System.currentTimeMillis()));
    }
    @Override public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        WebSocketSession wrapped = new ConcurrentWebSocketSessionDecorator(session,3000,1024*1024);
        sessions.put(session.getId(),wrapped); wrapped.sendMessage(new TextMessage(payload()));
    }
    @Override public void afterConnectionClosed(WebSocketSession session, CloseStatus status) { sessions.remove(session.getId()); }
    @Override public void handleTransportError(WebSocketSession session,Throwable error) { sessions.remove(session.getId()); try {session.close();} catch(Exception ignored){} }
    @Scheduled(fixedDelay=500)
    public void broadcast() {
        if(sessions.isEmpty()) return;
        try {
            String json=payload();
            for(WebSocketSession s:sessions.values()) try {s.sendMessage(new TextMessage(json));}
            catch(Exception e){sessions.remove(s.getId());try{s.close();}catch(Exception ignored){}}
        }catch(Exception ignored){}
    }
}
