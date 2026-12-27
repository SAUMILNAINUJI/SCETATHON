# Backend

Express API with MongoDB-backed accounts, campus resources, recurring cleaning schedules, cleaning tasks and records, worker evidence submissions, student/faculty complaints, in-app notifications, configurable complaint SLAs/escalations, and admin activity. It uses bcrypt password hashing, HTTP-only JWT session cookies, role authorization, rate-limited authentication, generated resource QR codes, and local uploads. The server starts listening only after Mongoose connects successfully and requires a `JWT_SECRET` of at least 32 characters.

1. Copy `.env.example` to `.env`.
2. Set `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_ORIGIN`.
3. Start MongoDB and run `npm run seed:dev` from the repository root for local demo accounts.
4. Run `npm run dev:backend` from the repository root.

Public self-registration supports student and faculty accounts, plus approval-request roles worker, contractor, and supervisor. Admin accounts can only be created by the development seed or an existing administrator; the public registration API refuses role `admin`.

`GET /api/health` reports API and database readiness. Files in `uploads/` are served from `/uploads/`; user uploads are excluded from version control.

The admin API is mounted at `/api/admin` and protected by authentication plus the `admin` role. It provides dashboard aggregates and recent activity; paginated/filterable resource and staff directories; hierarchical campus resource CRUD; QR data URLs; resource cleaning history; staff creation/update, assignments, and performance summaries. Resource deletion returns a conflict while child resources, cleaning tasks/history, or contractor-area assignments exist.

Admins configure schedules at `/api/admin/schedules`, generate tasks immediately with `/api/admin/schedules/generate`, and can assign active tasks to eligible contractors. The API also supports role-scoped task lists, contractor-to-worker assignment, per-user assignment/workflow notifications, and worker/contractor dashboards. Contractor assignment is checked against the resource’s ancestor hierarchy; workers are restricted to active members of that contractor.

Automatic generation runs after database connection and hourly, generating a seven-day rolling task window. Resource frequency determines occurrences: three fixed UTC times daily for multiple-daily, daily, selected weekdays for weekly/twice-weekly, 14/30-day intervals for fortnightly/monthly, and the configured interval for custom schedules. Unique schedule/occurrence and notification indexes make retries idempotent.

Task priority is deterministic: resource usage contributes up to 40 points, open/in-progress complaints up to 35 points (saturating at three), and time overdue up to 25 points (saturating at 48 hours). The sum is stored from normalized inputs; no AI service is used.

Workers must validate the task's resource ID against an `ISWACHH:<resourceId>` QR value, start the task, complete the required cleaning checklist, and submit one or two before and after photos with optional remarks and hygiene score. The task then waits in `pending-verification`. Contractors can inspect authenticated evidence and request a re-clean; the assigned worker must scan the resource again and submit another attempt. Supervisors (or admins) can approve, reject with a required reason, or return the latest attempt for re-cleaning. Approval transitions the task to `completed` and creates the cleaning-history record. Task submissions preserve attempt number, worker, QR resource and scan time, start/submission timestamps, checklist, photo references, review status, and verification/rejection/re-clean details.

Administrators can assign supervisor campus areas from staff management. Supervisors without assigned areas have campus-wide task scope; otherwise task lists, evidence access, verification, reassignment, task audit queries, and performance summaries include only assigned areas and descendants. Supervisors can reassign eligible tasks only to active workers belonging to that task's contractor.

`AuditEvent` is append-only through the application: records have immutable actor/action/timestamp and resource/task/submission/complaint references. Task creation/assignment, QR scans, starts, photo uploads, submissions, approvals/rejections/re-clean requests, complaint submissions/assignments/resolutions/reopenings, and automated escalations are recorded. Authorized staff can read task history with `GET /api/tasks/audit?taskId=<id>` and complaint history with `GET /api/complaints/:complaintId/audit`; no normal API supports editing or deleting audit events.

Photo uploads use Multer memory storage and are validated as JPEG, PNG, or WebP by both declared MIME type and file signature. At most two photos per stage are accepted, each limited to 4 MB. Server-generated UUID filenames are stored under `uploads/cleaning/`. Cleaning files are blocked from the public static `/uploads` route and are served through `/api/tasks/submissions/:submissionId/photos/:filename` only after role and task-assignment checks.

Student and faculty users can submit reports with a campus QR value, one of seven categories, a 10–2,000 character description, and up to three photos. Complaint photos are validated by MIME type and signature, limited to 4 MB each, stored with random UUID names under `uploads/complaints/`, and only accessible through authenticated complaint photo routes by the reporter, administrators, or supervisors.

Complaint status progresses through `open` → `assigned` → `in-progress` → `resolved` → `closed`. The reporter confirms resolution with a required 1–5 cleanliness rating; a report can be reopened from `resolved` or `closed` with a reason. Every report retains its reporter, status/progress timeline, assignment, private photos, duplicate link, rating, and escalation history. Only administrators and supervisors can assign reports, add staff progress updates, change operational status, or link a duplicate. Students/faculty can read only their own complaints.

Admins configure resolution hours per category (1–720 hours) and the additional admin-escalation grace period (1–720 hours) using `PATCH /api/complaints/policy`. The server checks overdue complaints at startup and every five minutes: supervisors receive notifications after the resolution deadline, and admins are notified if the report is still unresolved after the configured grace period. Potential duplicates are ranked from same-resource/category active reports within 30 days using token overlap; reporter details are returned only to authorized staff.

Complaint endpoints include `GET/POST /api/complaints`, `GET /api/complaints/:complaintId`, `GET /api/complaints/resources/resolve`, `PATCH /:complaintId/assign`, `PATCH /:complaintId/status`, `POST /:complaintId/updates`, `PATCH /:complaintId/link`, reporter `/confirm` and `/reopen` actions, `/policy`, `/notifications`, and private `/:complaintId/photos/:filename`. Mutating requests require the configured client origin.

Analytics are available at `GET /api/analytics` to administrators and supervisors. Dashboard metrics, daily/monthly trends, issue frequencies, worker and contractor performance, resource hygiene scores, and the building/block heatmap are aggregated from MongoDB records. Supervisors are restricted to assigned areas and descendants. Hygiene scores use 40 points for scheduled-task completion, 40 for the average supervisor-verified numeric hygiene rating, and 20 for complaint history (up to five reports in the last 30 days); a score is unavailable until there is at least one scheduled task and one verified numeric rating. Bands are green 80–100, yellow 50–79, and red below 50.

`GET /api/analytics/reports/:type?format=pdf|xlsx` exports daily/monthly cleaning, worker performance, contractor performance, complaint, or resource hygiene reports as PDF or Excel workbooks. Use `date=YYYY-MM-DD` for daily cleaning and `month=YYYY-MM` for monthly cleaning or complaint reports. Exports are generated from live records and use the same supervisor resource scope as the dashboard.

Administrators can preview and import up to 50 staff records with `POST /api/admin/staff/import/preview` and `POST /api/admin/staff/import`; import history is available from `GET /api/admin/staff/imports`. The JSON array requires `fullName`, `email`, `role`, and `employeeId`, permits optional `phone`, and rejects passwords or other fields. The server revalidates MongoDB duplicates at import time, hashes the administrator-supplied shared initial password, activates valid accounts, and records only row numbers, validation messages, aggregate role counts, and import metadata in `StaffImport`. Assign campus areas or workers to imported accounts later in staff management. The endpoints require admin authorization and same-origin checks for mutations.

`GET /api/analytics/hotspots` is available to admins and supervisors. It groups live, unlinked complaint records from the last 30 days by resource/category; supervisors with assigned areas are restricted to those areas and descendants, while supervisors without assigned areas retain the documented campus-wide scope. No reporter data is returned. The Smart Tools page combines this database analysis with persisted task priority values from the rule-based scheduler. Complaint image classification, image warnings, and voice text are fixed frontend samples clearly marked simulated; no images are inspected, microphone access is requested, or external AI service is called.

`npm run seed:dev` inserts six development accounts and an idempotent sample campus hierarchy, recurring schedules, cleaning history/tasks, assignment notification, assigned/open complaint examples, complaint policy defaults, staff assignments, and activity record. Run it from the repository root; the script refuses production mode. All six demo roles use `CampusDemo@2026`.

The password reset demo returns a single-use token only when `NODE_ENV` is not production and `DEMO_RESET_ENABLED=true`. No email provider is configured. The seed command refuses to run with `NODE_ENV=production`.

See the root README for demo credentials and API endpoint notes.

Run the backend auth/RBAC integration test with `npm test` from the repository root. It uses the isolated `i-swachh-scet-auth-test` database by default.
