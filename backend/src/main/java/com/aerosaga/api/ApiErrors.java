package com.aerosaga.api;
import java.util.Map;
import java.util.Objects;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiErrors {
    @ExceptionHandler(HttpMessageNotReadableException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String,String> invalidJson() { return Map.of("error","Missing or malformed JSON request body"); }
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String,String>> statusError(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("error",Objects.toString(e.getReason(),"Request rejected")));
    }
}
