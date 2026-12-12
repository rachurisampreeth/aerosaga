# AeroSaga

### Durable Drone Mission Orchestration & Real-Time Fleet Intelligence

![Java](https://img.shields.io/badge/Java-21-orange)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.5.16-6DB33F)
![Temporal](https://img.shields.io/badge/Temporal-1.29.0-000000)
![React](https://img.shields.io/badge/React-18.3.1-61DAFB)
![CesiumJS](https://img.shields.io/badge/CesiumJS-1.127.0-blue)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED)

## Overview

AeroSaga is a distributed drone mission orchestration and real-time
fleet monitoring platform powered by Temporal durable execution,
Spring Boot, React and CesiumJS.

It combines persistent workflow orchestration, concurrent fleet
management, real-time geospatial intelligence, GPS telemetry and
automated failure recovery into a unified operational dashboard.

AeroSaga addresses the challenges of coordinating long-running,
mission-critical workflows while maintaining execution consistency,
operational visibility and resilience against backend process failures.

## Engineering Highlights

| Engineering Metric | Verified Result |
|---|---|
| Concurrent fleet orchestration | 60 drones |
| Automated and integration checks | 41/41 passed |
| Backend crash recovery | Successfully validated twice |
| Long-running workflow execution | 10-minute navigation |
| Flight dynamics | 40-80 km/h |
| Mission failure compensation | Successfully validated |
| Real-time telemetry | WebSocket-based |
| Connectivity recovery | Successfully validated |
| Emergency return handling | Successfully validated |

## Core Capabilities

### Durable Mission Orchestration

- Persistent workflow execution using Temporal.
- Automatic recovery following backend process interruptions.
- Durable timers and activity heartbeats.
- Concurrent child workflow execution.
- Real-time mission state queries.

### Fleet Management

- Concurrent orchestration of multiple drone missions.
- Geographically distributed fleet positions across Hyderabad.
- Individual drone selection and monitoring.
- Custom delivery destinations.
- Dynamic flight-path generation.
- Realistic flight speeds and geographic calculations.

### Real-Time Fleet Intelligence

- Interactive 3D Earth visualization.
- Live GPS telemetry through WebSockets.
- Real-time mission dependency graphs.
- Individual drone battery and connectivity monitoring.
- Mission progress and execution history.
- Street Map and Offline Earth visualization modes.

### Operational Resilience

- Saga-based failure compensation.
- Emergency mission termination and return.
- Automatic low-battery return.
- Connectivity-aware mission execution.
- Offline pause and subsequent recovery.
- Persistent workflow history.

## System Architecture

![AeroSaga System Architecture](docs/architecture.png)

Temporal manages durable mission state and workflow execution.
Spring Boot provides the mission management API and telemetry gateway.

The GPS telemetry generator calculates geographic positions based on
mission progress. The React and CesiumJS dashboard presents fleet
activity through an interactive geospatial interface.

## Mission Lifecycle

```mermaid
flowchart LR
    A[Takeoff] --> B[Navigate]
    B --> C[Drop]
    C --> D[Return]
    D --> E[Completed]
    C -->|Delivery Failure| F[Saga Compensation]
    F --> D
```

Each drone mission executes through four coordinated phases.

| Phase | Responsibility |
|---|---|
| Takeoff | Mission initialization and ascent |
| Navigate | Geographic movement toward destination |
| Drop | Delivery operation |
| Return | Navigation back to launch location |

Emergency events and delivery failures trigger appropriate recovery
or compensation workflows.

## Technology Stack

| Layer | Technology |
|---|---|
| Backend | Java 21, Spring Boot 3.5.16 |
| Workflow Orchestration | Temporal Java SDK 1.29.0 |
| Workflow Infrastructure | Temporal Server 1.27.2 |
| Frontend | React 18.3.1 |
| Geospatial Visualization | CesiumJS 1.127.0 |
| Frontend Build | Vite 6.4.6 |
| Communication | REST, WebSocket, gRPC |
| Persistence | PostgreSQL 16 |
| Telemetry Engine | Node.js |
| Container Infrastructure | Docker Compose |
| Backend Build | Apache Maven |
| API Testing | Postman |
| Security Analysis | Trivy, npm audit |
| Continuous Integration | GitHub Actions |

## Project Structure

```text
AeroSaga/
├── .github/workflows/
├── backend/
│   ├── src/main/
│   ├── src/test/
│   └── pom.xml
├── frontend/
│   ├── src/
│   ├── public/
│   ├── tests/
│   └── package.json
├── infra/
│   └── docker-compose.yml
├── simulator/
├── scripts/
├── tests/
├── .gitignore
├── README.md
└── RUN_LOCALLY.md
```

## Getting Started

### Prerequisites

- Java JDK 21
- Apache Maven
- Node.js 22 or later
- npm
- Docker Desktop
- WebGL-compatible browser

### 1. Clone the Repository

```bash
git clone https://github.com/rachurisampreeth/aerosaga.git
cd aerosaga
```

### 2. Build the Backend

```powershell
cd backend
mvn clean package
```

### 3. Build the Frontend

```powershell
cd ../frontend
npm ci
npm run build
```

### 4. Configure Infrastructure

Start Docker Desktop.

```powershell
cd ../infra

if (!(Test-Path .env)) {
    Copy-Item .env.example .env
    notepad .env
}
```

Configure the database password in the environment file before
starting the infrastructure.

```powershell
docker compose -p aerosaga-v1 up -d
docker compose -p aerosaga-v1 ps
```

### 5. Start the Backend

From the backend directory, in a separate terminal:

```powershell
java -jar target/aerosaga-1.0.0.jar
```

Verify service health:

```powershell
Invoke-RestMethod http://localhost:8081/api/health
```

### 6. Start the GPS Telemetry Engine

From the simulator directory, in a separate terminal:

```powershell
node simulate.mjs
```

### 7. Start the Frontend

From the frontend directory, in a separate terminal:

```powershell
npm run preview
```

Access the dashboard at:

http://localhost:5173

Additional configuration, troubleshooting and shutdown instructions
are available in [RUN_LOCALLY.md](RUN_LOCALLY.md).

## Service Endpoints

| Service | Address |
|---|---|
| AeroSaga Dashboard | http://localhost:5173 |
| Spring Boot API | http://localhost:8081 |
| Temporal Server | localhost:7233 |
| Temporal Web UI | http://localhost:8233 |
| WebSocket Gateway | ws://localhost:8081/ws/telemetry |

## REST API

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/health | Service health |
| POST | /api/missions | Create a drone mission |
| POST | /api/fleets | Launch concurrent fleet missions |
| GET | /api/missions | Retrieve mission snapshots |
| GET | /api/missions/{id}/state | Query mission execution state |
| POST | /api/missions/{id}/connection | Update connection status |
| POST | /api/missions/{id}/battery | Update battery state |
| POST | /api/missions/{id}/abort | Request emergency return |
| POST | /api/telemetry | Ingest GPS telemetry |
| WebSocket | /ws/telemetry | Stream fleet telemetry |

A Postman collection is included in the tests directory.

## Testing

### Backend

```powershell
cd backend
mvn test
```

### Frontend and Flight Paths

From the project root:

```powershell
node --test simulator/flight-path.test.mjs frontend/tests/fleet-view.test.mjs
```

### End-to-End Integration

With all application services running:

```powershell
node scripts/final-audit.mjs integration
```

### Workflow Resilience

```powershell
node scripts/final-audit.mjs resilience
```

### Long-Running Workflow Verification

```powershell
node scripts/final-audit.mjs long-nav
```

Run live audits independently without competing active missions.

## Security Engineering

AeroSaga incorporates security-conscious engineering practices across application development, dependency management and infrastructure configuration.

- Environment-based credential management.
- REST API input validation and structured error handling.
- Dependency vulnerability analysis using Trivy and npm audit.
- Targeted dependency upgrades with automated regression testing.
- Restricted network bindings for local services.
- Git-based exclusion of sensitive configuration files.

The default configuration restricts services to localhost. Public deployment requires additional authentication, authorization and infrastructure security controls.

Detailed security assessments are available in [SECURITY.md](SECURITY.md).

## Engineering Principles

- Distributed systems architecture
- Durable execution
- Fault-tolerant workflows
- Saga compensation
- Concurrent workflow orchestration
- Event-driven communication
- Real-time data streaming
- Geospatial computation
- Dependency security management
- Automated regression testing
- Reproducible infrastructure

## Author

**Sampreeth Rachuri**

Computer Science and Engineering

Chaitanya Bharathi Institute of Technology

Developed during the Infotact Solutions internship.

GitHub: https://github.com/rachurisampreeth

Repository: https://github.com/rachurisampreeth/aerosaga




