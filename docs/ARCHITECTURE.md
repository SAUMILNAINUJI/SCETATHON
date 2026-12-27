# System architecture

## Overview

i-Swachh SCET is a browser-based React application backed by an Express REST API and MongoDB. User-facing data and operational workflows are persisted through Mongoose. Uploaded photos are stored on the backend filesystem; the database stores metadata and references.

```mermaid
flowchart LR
  Browser[React + Vite browser app] -->|JSON, multipart, HTTP-only session cookie| API[Express API]
  API --> Security[Helmet, CORS, origin check, auth and role middleware]
  Security --> Controllers[Route controllers and workflow services]
  Controllers --> Mongo[(MongoDB via Mongoose)]
  Controllers --> Uploads[Local backend/uploads files]
  Uploads -->|authorized photo routes| Browser
  API --> Jobs[Task generation and complaint escalation timers]
  Jobs --> Controllers
```

The backend exposes `/api/health`, `/api/auth`, `/api/workspaces`, `/api/admin`, `/api/tasks`, `/api/complaints`, and `/api/analytics`. The frontend is a single-page application with role-aware routes and navigation. Each workspace reads server data through the API; business records are not held in permanent frontend arrays.

## Repository layout

```text
frontend/
  src/                 React application, role workspaces, shared UI and API client
  public/              Static public assets and the fictional staff-import sample
backend/
  src/
    config/            MongoDB connection configuration
    controllers/       Request handling and response shaping
    middleware/        Authentication, authorization, origin, uploads and errors
    models/            Mongoose schemas and indexes
    routes/            API route definitions and role gates
    scripts/           Development seed command
    services/          Scheduling, complaint workflow and analytics
    utils/             Shared domain and security helpers
  test/                Node test-runner integration and unit tests
  uploads/             Runtime local uploads; user files are ignored by Git
docs/                  Architecture, user, API, database and audit documentation
```

## Authentication and authorization

1. Registration validates input and accepts only public signup roles. Admin is assigned only through the development seed or server-side staff administration. Supervisor, contractor and worker self-registration creates a pending account.
2. Passwords are hashed with bcrypt. Reset tokens are random, stored as SHA-256 hashes, single-use, and time limited.
3. Login issues a signed JWT in the `iswachh_session` HTTP-only cookie. Cookies use `SameSite=Lax`; `Secure` is enabled when `COOKIE_SECURE=true` or `NODE_ENV=production`. The JWT session lasts 12 hours.
4. Authentication middleware validates the JWT and current account status/auth version. Role middleware checks permissions on the server; frontend route guards are only a navigation/UX layer.
5. Mutating requests require an `Origin` exactly matching `CLIENT_ORIGIN`. Credentialed CORS, Helmet headers, request validation, and endpoint-specific rate limits are also configured.

## Main data flows

### Campus resources and schedules

Resources form a parent/child hierarchy (building → block → floor → facility). Resource IDs and QR payloads are generated server-side. One schedule is stored per resource. The startup task generator and an hourly timer create future task occurrences; a partial unique MongoDB index on `(schedule, occurrenceAt)` makes retries idempotent.

Task priority is deterministic: `40% × normalized resource usage + 35% × normalized active complaints + 25% × normalized overdue delay`. The score is a rule-based operational priority, not an AI result.

### Cleaning and verification

An eligible worker verifies the task QR code, starts work, completes the required checklist and submits before/after photos. A submission is retained as an attempt with its worker, QR value, timestamps and review metadata. Contractor re-clean requests and supervisor review are distinct workflow actions. A verified submission creates a cleaning record used by history and analytics.

### Complaints and escalation

Students and faculty submit reports against a QR-identified campus resource. Reports retain the reporter, status timeline, assignments, photo metadata, linked issue, ratings and escalation history. Duplicate suggestions use database complaint history and do not erase the individual complaint. The API checks overdue reports at startup and every five minutes, applies the configured deadlines, and records supervisor/admin escalations.

### Analytics

Analytics, report exports, priorities and hotspots are computed from MongoDB records. Supervisor results are limited to assigned campus areas and descendants; supervisors with no assigned areas have campus-wide scope. Hygiene scores are unavailable when their required data is insufficient; the formula and thresholds are documented in the root [README](../README.md).

## File storage and access

- Cleaning evidence is stored under `backend/uploads/cleaning/`; complaint photos are stored under `backend/uploads/complaints/`.
- Uploads have file-count and size limits, allowed image MIME types, generated filenames and leading-byte signature checks.
- These two directories are explicitly blocked from public static serving. Photo retrieval goes through task/complaint endpoints that enforce the caller's role and record-level access.
- The generic `/uploads` static route is for non-private files only. Do not place private user content there.

## Configuration and runtime

Required backend settings are in `backend/.env.example`: MongoDB URI, a 32+ character JWT secret, client origin and port. `COOKIE_SECURE=true` should be used for HTTPS deployments. The frontend API base can be changed through `frontend/.env.example`.

The development server starts Vite and Express together with `npm run dev`. Scheduled tasks and escalations run in-process; this is suitable for the single-instance demonstration environment. A multi-instance deployment would need a distributed job/locking strategy before running multiple API replicas.

## Demonstration-only behavior

No external AI service is called. Image classification, image validation and voice-to-text examples are fixed, explicitly labeled simulations. Hotspots and cleaning priorities are real database/rule-based features. Password-reset email delivery is not configured; the demo reset token is available only in non-production when enabled.
