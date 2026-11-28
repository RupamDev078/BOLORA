# Bolora

Care information that stays with the patient.

Bolora is a voice-first handover prototype for families and home caregivers. It opens with a fictional care circle. Caregivers can speak or type updates, review each extracted observation, keep discrepancies visible, and prepare a shift handover.

## Run with Docker

From the repository root, run:

```sh
docker compose up --build
```

Open **http://localhost:8080**. The service listens on `0.0.0.0:8080` in the container and publishes host port 8080. No API keys, environment file, database, or package installation is required. Docker needs internet access to pull the base image the first time. Stop with `docker compose down`.

## Run locally

Use Node.js 22 or later:

```sh
node server.mjs
```

Open **http://localhost:8080**. The browser application in `dist/` is authored as static HTML, CSS and JavaScript and requires no compilation. To deploy on a static host, publish that directory at the site root and enable HTTPS for microphone access.

## Demonstrate a handover

1. Open the care workspace and review the demo patient and current caregiver.
2. Choose a language and tap the microphone or select the typed-entry alternative. Use the sample option for a reproducible demonstration.
3. Try “Ma had breakfast at nine, but I am not sure if she took her medicine.” Review the separate observations and leave the medication uncertain.
4. Switch caregivers and enter “Ma skipped breakfast.” Inspect both breakfast reports in SenseCheck.
5. Open the handover for the shift, review the sources, edit the draft and confirm before copying or sharing.

## Data and limitations

The application keeps care data in the browser on the current origin. The demo supports caregivers taking turns on the same device. A separate device or browser has its own workspace. Use fictional information when presenting or testing. Browser storage is accessible to people with access to that browser profile.

Speech recognition depends on browser support, microphone permission, language availability and the browser vendor's speech service. That service may process audio online. Text entry works without microphone access. Wake-word demonstration is explicitly simulated where applicable. SenseCheck uses local rules, can miss ambiguity or contradictions, and retains original caregiver wording for human review.

Bolora supports caregiving communication. It does not provide diagnosis, prescribe treatment or replace medical professionals.
