package com.aerosaga.config;
import com.aerosaga.telemetry.TelemetryGateway;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.*;
import org.springframework.web.socket.config.annotation.*;
@Configuration
@EnableWebSocket
public class WebConfig implements WebSocketConfigurer, WebMvcConfigurer {
    private final TelemetryGateway gateway; private final String origin;
    public WebConfig(TelemetryGateway gateway,@Value("${aerosaga.allowed-origin}") String origin){this.gateway=gateway;this.origin=origin;}
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry){registry.addHandler(gateway,"/ws/telemetry").setAllowedOrigins(origin);}
    public void addCorsMappings(CorsRegistry registry){registry.addMapping("/api/**").allowedOrigins(origin).allowedMethods("GET","POST","OPTIONS");}
}
