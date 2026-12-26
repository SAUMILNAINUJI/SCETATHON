# i-Swachh SCET Architecture

## Overview
- **Frontend**: React + Vite + Tailwind CSS, PWA-enabled with `sw.js` and IndexedDB `offlineQueue`.
- **Backend (`/server`)**: Node.js + Express + Mongoose (MongoDB Atlas via `MONGODB_URI`).
- **Security**: `helmet`, `cors` restricted to `CLIENT_URL`, `express-rate-limit` on `/api/auth/*`, `zod` request validation, JWT auth, and role-based guards.
- **Media**: `multer` memory storage (images only, max 5 MB) streamed to **Cloudinary**; only secure URLs are stored in MongoDB.
- **Automation (`node-cron`)**:
  - `0 6 * * *`: Generates daily tasks from active schedules.
  - `*/5 * * * *`: Checks open/assigned complaints against SLA limits, sends Supervisor reminders, and escalates breaches to Admin.

## Scoring Formulas
- **Block Score**: `40% on-time tasks + 30% rating + 30% complaint score` (`100 - 20 * openComplaints`, min `0`). Green `80+`, Yellow `50–79`, Red `<50`.
- **Contractor Performance**: `50% on-time + 30% first-time approval + 20% rating`.
- **Task Priority**: `40% usage + 35% complaints + 25% delay`.
