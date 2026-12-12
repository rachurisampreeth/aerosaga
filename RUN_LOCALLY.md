# AeroSaga V1 - Local Execution Guide

## 1. Project location

C:\Users\sampr\Downloads\builtinprojects\AeroSaga

This is AeroSaga V1 only. V2 is not included.

## 2. Software prerequisites

- Java JDK 21
- Apache Maven
- Node.js 22 or above
- npm
- Docker Desktop
- Microsoft Edge or Google Chrome

Verify installations:

java -version
mvn -version
node -v
npm -v
docker --version
docker compose version

## 3. First-time backend setup

Open PowerShell:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\backend"

mvn clean package

Expected result: BUILD SUCCESS

## 4. First-time frontend setup

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\frontend"

if (!(Test-Path .env)) { Copy-Item .env.example .env }

npm ci
npm run build

Keep package-lock.json unchanged.

## 5. Start Docker and Temporal

Open Docker Desktop and wait until its engine is running.

TERMINAL 1:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\infra"

if (!(Test-Path .env)) { Copy-Item .env.example .env; notepad .env }

If newly created, configure the database password in .env.
Save the file before continuing.

docker compose -p aerosaga-v1 up -d

docker compose -p aerosaga-v1 ps

Temporal UI:
http://localhost:8233

## 6. Start the backend

TERMINAL 2:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\backend"

if (!(Test-Path .env)) { Copy-Item .env.example .env }

java -jar target/aerosaga-1.0.0.jar

If the JAR does not exist, run mvn clean package first.

Backend health:
http://localhost:8081/api/health

Check from another PowerShell terminal:

Invoke-RestMethod http://localhost:8081/api/health

Expected:
status = UP
service = AeroSaga
temporalFresh = True

## 7. Start the GPS simulator

TERMINAL 3:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\simulator"

node simulate.mjs

Keep this terminal running.

## 8. Start the frontend

TERMINAL 4:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\frontend"

npm run preview -- --port 5173 --strictPort

Open:

http://localhost:5173

Alternatively, for development:

npm run dev -- --port 5173 --strictPort

Do not run both frontend commands simultaneously.

No Cesium ion token is required for Street Map and
Offline Earth.

## 9. Project ports

Frontend: 5173
Backend: 8081
Temporal Server: 7233
Temporal UI: 8233

WebSocket:
ws://localhost:8081/ws/telemetry

## 10. Project features

- Live 3D drone monitoring
- Up to 60 concurrent drones
- Hyderabad-based drone distribution
- Custom drop locations
- Realistic flight speed
- GPS telemetry
- Mission DAG
- Temporal durable workflows
- Saga compensation
- Emergency abort
- Low battery return
- Connection recovery
- Backend crash recovery

Mission workflow:

Takeoff -> Navigate -> Drop -> Return

## 11. Automated testing

Backend:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\backend"
mvn test

Frontend and simulator:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga"

node --test simulator/flight-path.test.mjs frontend/tests/fleet-view.test.mjs

Integration tests:

node scripts/final-audit.mjs integration

Crash recovery tests:

node scripts/final-audit.mjs resilience

Long navigation test:

node scripts/final-audit.mjs long-nav

Live audits require the application and simulator to be running.
Run them separately, with no other active test missions.

## 12. Troubleshooting

Backend not connected:
Check Docker, Temporal and backend health.

Frontend not connected:
Use localhost:5173, not another port.

Drones not moving:
Check whether the GPS simulator is running.

Map tiles not loading:
Switch to Offline Earth.

Missing frontend dependencies:
Run npm ci followed by npm run build.

Missing backend JAR:
Run mvn clean package.

Port already occupied:

Get-NetTCPConnection -LocalPort 5173,8081,7233,8233 -State Listen -ErrorAction SilentlyContinue

Identify the process before stopping it.

Docker logs:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\infra"

docker compose -p aerosaga-v1 logs --tail 100

## 13. Stop the application

Press Ctrl+C in the frontend terminal.
Press Ctrl+C in the simulator terminal.
Press Ctrl+C in the backend terminal.

Then:

cd "$env:USERPROFILE\Downloads\builtinprojects\AeroSaga\infra"

docker compose -p aerosaga-v1 down

Close Docker Desktop.

Do not use docker compose down -v unless intentionally
deleting the database and workflow history.

## 14. Run again in the future

If dependencies are already installed and builds exist:

1. Open Docker Desktop.
2. Start Docker Compose.
3. Start the backend JAR.
4. Start the GPS simulator.
5. Start the frontend.
6. Open http://localhost:5173.

No rebuilding is necessary unless source files change
or generated build files are removed.

## 15. Important notes

This project contains only V1.

Do not delete:
- Java source files
- React source files
- package-lock.json
- pom.xml
- Docker Compose configuration
- Simulator files
- Automated tests
- Environment example files

Generated dependencies and builds can be recreated.

Keep private environment files local.

AeroSaga is a drone simulation, not real flight-control software.

Original V1 testing completed on December 11, 2026.
The permanent archive is a clean source copy.

