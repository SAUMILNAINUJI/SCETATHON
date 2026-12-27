# User manual

## Local setup

### Requirements

- Node.js 20.19 or newer and npm
- MongoDB running locally or a reachable MongoDB URI

From the project root in PowerShell:

```powershell
npm install
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Edit `backend\.env` and set `MONGODB_URI`, `CLIENT_ORIGIN`, and a private JWT secret of at least 32 characters. Generate a secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

For local development, the example values use MongoDB at `127.0.0.1:27017`, the API at port `5000`, and Vite at port `5173`. Start MongoDB, then run:

```powershell
npm run seed:dev
npm run dev
```

Open `http://localhost:5173`. The API health check is `http://localhost:5000/api/health`. For HTTPS deployment, set `NODE_ENV=production`, configure a production JWT secret and `CLIENT_ORIGIN`, and use secure cookies. Do not use the development credentials in a deployed environment.

### Demo accounts

The development seed is idempotent and refuses to run in production. Its six local-only accounts share the password `CampusDemo@2026`:

| Role | Email |
| --- | --- |
| Admin | `admin@iswachh.test` |
| Supervisor | `supervisor@iswachh.test` |
| Contractor | `contractor@iswachh.test` |
| Worker | `worker@iswachh.test` |
| Student | `student@iswachh.test` |
| Faculty | `faculty@iswachh.test` |

These are fictional demonstration accounts. Use the seeded data to explore dashboards, linked resource trees, schedules, tasks, complaints, activities and reports.

## Role walkthroughs

### Admin

1. Sign in as `admin@iswachh.test`.
2. Review campus metrics and recent activity on the admin dashboard.
3. Use **Campus resources** to search and filter the hierarchy, open a resource, view its QR code/history, or add/edit a resource. Resource deletion is blocked while referenced by child resources or operational records.
4. Use **Staff management** to create/edit staff, assign campus areas, update account status and inspect performance. Pending supervisor, contractor and worker signups can be approved or rejected under account management.
5. Under **Cleaning schedules**, select a resource, frequency, start date/time, weekday selection if applicable, and an eligible contractor. Use schedule generation to materialize due task records immediately.
6. Use **Reports & analytics** for live trends, resource hygiene, heatmap details and PDF/Excel exports. **Smart tools** shows actual complaint hotspots and rule-based task priorities.
7. Under staff JSON import, preview before importing. The initial password is entered in the admin UI and is not included in the JSON file or import history. The supplied 50-person sample is at `frontend/public/sample-staff-50.json`; all sample email domains use `.invalid`.

### Supervisor

1. Sign in as `supervisor@iswachh.test`.
2. Review assigned-area tasks, reports awaiting verification, complaint deadlines and notifications.
3. Open a submitted task to inspect its checklist, QR scan information, timestamps and private before/after photos.
4. Approve a submission, reject it with a reason, or return it for re-cleaning. Use complaint views to assign, update, link, resolve and audit reports within the areas available to the account.
5. Supervisors assigned no areas have campus-wide scope; otherwise task/complaint visibility and analytics are constrained to their areas and descendants.

### Contractor

1. Sign in as `contractor@iswachh.test`.
2. Review tasks and workers assigned to the contractor's campus areas.
3. Assign eligible workers to tasks, monitor submissions and inspect evidence.
4. Request re-cleaning with a reason if evidence/work needs another attempt. Final verification remains with a supervisor or admin.

### Worker

1. Sign in as `worker@iswachh.test` and open an assigned task.
2. Scan its QR label or enter the QR value manually. A task can start only when the resource matches the task assignment.
3. Start work, complete all checklist items, add optional remarks, attach one or two before photos and one or two after photos, then submit for verification.
4. Track submission status, notifications and history from the worker workspace. Never upload real personal or sensitive images to a demo environment.

### Student and faculty

1. Sign in with the student or faculty demo account.
2. Open **Complaints** and choose **Report an issue**.
3. Identify the resource by scanning or entering its QR value, choose a category, describe the issue and optionally attach up to three images.
4. Follow status updates and responsible-team details. After resolution, rate and confirm it or reopen it with a reason if the issue remains unsatisfactory.
5. Complaint details and photos are private to the reporter and authorized staff.

## Simulated demonstrations

The complaint form contains explicitly labeled simulated examples for image classification, image quality and voice-to-text. Their fixed sample output is not derived from uploaded images or microphone input. Do not use the simulation as a real inspection result. Hotspots are database aggregations and task priorities use the documented 40/35/25 deterministic formula.

## Password recovery

The reset workflow validates a short-lived, single-use token. No email sender is configured. In local development, the reset token is displayed only when `DEMO_RESET_ENABLED=true` and `NODE_ENV` is not production. A production deployment must connect a trusted delivery provider before enabling user password recovery.

## Useful commands

Run these from the project root:

```powershell
npm run dev
npm test
npm run build
npm audit --audit-level=high
```

`npm test` requires MongoDB and uses the isolated `i-swachh-scet-auth-test` database unless `AUTH_TEST_MONGODB_URI` is set. `npm run build` creates the frontend production bundle. The full dependency audit includes development dependencies.

## Troubleshooting

- **API does not start:** confirm MongoDB is reachable, `MONGODB_URI` is set, and `JWT_SECRET` is at least 32 characters.
- **Browser API requests are blocked:** use the exact frontend origin configured in `CLIENT_ORIGIN` (including scheme, host and port).
- **Demo user cannot sign in:** rerun `npm run seed:dev` against the intended local database and verify the account status. Do not run the seed against production.
- **Photos are unavailable:** confirm the API process can write to the uploads directories and use the authenticated task/complaint photo route; private photo folders are not public static URLs.
- **Password reset email is absent:** email delivery is not implemented; use the local demo reset workflow only.
- **QR camera scanning is unavailable:** use the manual QR-value entry available in the workflow. Physical camera/hardware compatibility depends on device/browser permissions and was not part of this audit.
