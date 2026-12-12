# Security Assessment

## Security Practices

AeroSaga uses environment-based configuration, restricted network
bindings, API input validation and automated dependency analysis.

## Dependency Assessment

Assessment date: December 12, 2026.

Tools used:

- Trivy
- npm audit
- Source code inspection
- Network binding verification
- Automated regression tests

### Backend Dependency Remediation

| Severity | Initial Findings | Updated Findings |
|---|---:|---:|
| Critical | 9 | 2 |
| High | 24 | 0 |
| Total | 33 | 2 |

Targeted dependency upgrades reduced reported high and critical
findings by 93.94%.

Updated dependencies include Spring Boot, Apache Tomcat,
Jackson, Guava and gRPC.

All 17 backend automated tests passed following the upgrades.
The final integration audit also passed all 10 checks.

### Residual Findings

| Vulnerability | Dependency | Applicability Assessment |
|---|---|---|
| CVE-2026-47884 | Spring Web MVC | No affected XSLT feature references found |
| CVE-2026-47890 | Spring Web MVC | No affected SSE view feature references found |

Both findings remain classified as critical in the Trivy report.

The preliminary source review did not identify references to
the affected features. This assessment does not conclusively
establish non-exploitability.

### Frontend Dependencies

npm audit reported zero known vulnerabilities during the assessment.

## Deployment Security

The default configuration restricts application services to
loopback network interfaces.

Public deployment requires additional controls, including:

- Authentication and authorization.
- HTTPS and secure WebSocket connections.
- Rate limiting.
- Production credential management.
- Infrastructure hardening.
- Continuous dependency monitoring.

## Assessment Scope

The backend assessment used an offline Maven dependency scan
restricted to high and critical severity findings.

The review does not constitute a comprehensive penetration test
or production security certification. Infrastructure container
images were not comprehensively audited.

