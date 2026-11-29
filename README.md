# Bolora

Care information that stays with the patient.

Bolora is a voice-first handover prototype for families and home caregivers. It opens with device-local sign-in. Caregivers can speak or type updates, review each extracted observation, keep discrepancies visible, and prepare a shift handover.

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

1. Create a local account, then explicitly create a fictional care profile. Each account starts without a patient or timeline.
2. On Home, choose **Enable hands-free** and allow microphone access. The green panel shows when the microphone is active. Say “Hey Bolora” and then your update. Tap to speak and typing work independently.
3. Try “She has taken the morning medicines on time and completed her breakfast.” Answer the details question, for example “She took two medicines, Paracetamol and Pan D.” The names are recorded as your report.
4. When asked about the handover, leave an instruction or decline. Bolora saves the conversation, acknowledges it and returns to idle on Home. The next caregiver can review the timeline and prepare a handover.
5. Disable hands-free in the panel at any time. Bolora pauses listening in hidden tabs, other screens and profile dialogs. The browser controls permission; repeated service interruptions require an explicit retry.

## Privacy and compatibility

The account password uses a salted PBKDF2 verifier. Sessions are tab-scoped. Care records are local, unencrypted and keyed by account. This prototype has no cloud identity, recovery or cross-device synchronization. Someone with browser storage access can read or modify records. Older unowned records are never loaded into new accounts. Settings offers a confirmed reset for the signed-in workspace.

Web Speech recognition availability varies by browser, microphone, locale and network. The browser vendor may process audio online. Foreground wake mode looks for recognized English activation words. Dictation then switches to the conversation locale. Exiting, hiding the tab and signing out stop listening. Bolora retains no raw audio. Typed entry works independently.

Language hints use scripts and words in the transcript. Recognition receives a locale before transcription. An incorrect first transcription may require changing the language and retrying. SenseCheck preserves original care text and uses local rules that require caregiver review. Bolora supports communication and does not make medical decisions.

Run `npm run build` and `npm test` for syntax and regression checks. CI also starts the Compose service and requests the app on port 8080.
