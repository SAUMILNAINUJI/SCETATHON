# API reference

## Conventions

- Base URL: `http://localhost:5000/api` by default.
- Request/response bodies use JSON unless an endpoint accepts multipart form data.
- Successful JSON responses use `{ "status": "ok", ... }`; errors use `{ "status": "error", "message": "..." }`.
- Authentication uses the `iswachh_session` HTTP-only cookie. The browser client sends credentials. Do not send a role value as an authorization claim.
- All state-changing requests require an `Origin` exactly equal to the configured `CLIENT_ORIGIN`. The API uses credentialed CORS for that origin.
- Common responses: `400` invalid input, `401` missing/invalid session, `403` insufficient role/origin, `404` unavailable record/route, `409` duplicate key, `429` rate limit, and `500` unexpected server error.
- IDs in path/body fields are MongoDB ObjectIds unless the field is explicitly a resource/QR ID.
- API role names are lowercase: `admin`, `supervisor`, `contractor`, `worker`, `student`, `faculty`.

## Health

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | API and MongoDB health state |

## Authentication

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Create student/faculty account or pending staff-role signup |
| POST | `/auth/login` | Public | Authenticate and set session cookie |
| POST | `/auth/forgot-password` | Public, rate-limited | Request a reset workflow |
| POST | `/auth/reset-password` | Public, rate-limited | Consume reset token and change password |
| GET | `/auth/me` | Authenticated | Read current account |
| POST | `/auth/logout` | Authenticated | Revoke current session and clear cookie |
| PATCH | `/auth/profile` | Authenticated | Update permitted profile fields |
| PATCH | `/auth/password` | Authenticated | Change password with current-password verification |

Registration body:

```json
{
  "fullName": "Taylor Example",
  "email": "taylor@example.invalid",
  "password": "choose-a-strong-password",
  "role": "student"
}
```

Admin registration is rejected. Supervisor, contractor and worker self-registration accounts require approval; student/faculty registration is activated immediately. Demo reset token delivery is not email-backed.

## Role workspaces

| Method | Path | Access |
| --- | --- | --- |
| GET | `/workspaces/admin` | Admin |
| GET | `/workspaces/supervisor` | Supervisor |
| GET | `/workspaces/contractor` | Contractor |
| GET | `/workspaces/worker` | Worker |
| GET | `/workspaces/student` | Student |
| GET | `/workspaces/faculty` | Faculty |

Each route returns a role-specific, server-authorized workspace summary.

## Admin and campus management

All `/admin` routes require admin authorization unless otherwise stated.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/dashboard` | Dashboard metrics and recent summary |
| GET | `/admin/activities` | Recent administrator activity |
| GET | `/admin/users` | Account approval/status management list |
| PATCH | `/admin/users/:userId/approval/:decision` | Approve or reject a pending account |
| PATCH | `/admin/users/:userId/status` | Activate/suspend an eligible account |
| GET | `/admin/resources/tree` | Campus hierarchy |
| GET | `/admin/resources` | Search/filter/paginate resources (`search`, `type`, `page`, `limit`) |
| POST | `/admin/resources` | Create resource; server generates immutable resource ID |
| GET | `/admin/resources/:resourceId` | Resource details and related history |
| GET | `/admin/resources/:resourceId/qr` | QR payload/image data for a resource |
| PATCH | `/admin/resources/:resourceId` | Update permitted resource fields |
| DELETE | `/admin/resources/:resourceId` | Delete only when no protected references remain |
| GET | `/admin/staff` | Staff table (`role`, `status`, `search`, `page`, `limit`) |
| POST | `/admin/staff` | Create worker, contractor or supervisor |
| PATCH | `/admin/staff/:staffId` | Update staff details/assignments |
| GET | `/admin/staff/:staffId/performance` | Staff performance |
| GET | `/admin/schedules` | List resource schedules |
| PUT | `/admin/schedules` | Create/update a resource schedule |
| POST | `/admin/schedules/generate` | Generate eligible task occurrences immediately |
| PATCH | `/admin/tasks/:taskId/contractor` | Assign an active eligible contractor |
| POST | `/admin/staff/import/preview` | Validate/preview JSON records without creating accounts |
| POST | `/admin/staff/import` | Import valid records using supplied initial password |
| GET | `/admin/staff/imports` | Paginated, privacy-conscious import history |

Schedule body uses `resourceId`, `cleaningFrequency`, `startAt`, `contractorId`, optional `enabled`, optional `customFrequencyDays`, and `daysOfWeek` for weekly/twice-weekly schedules.

Import preview body uses `records` (array) and optional `fileName`. Import body also requires `initialPassword`. The import supports worker, contractor and supervisor rows; required row fields are `fullName`, `email`, `role`, and `employeeId`.

## Cleaning tasks

Task-list and dashboard endpoints authenticate callers and apply role/resource scoping.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/tasks` | Authenticated operational roles | List tasks; supports `status`, `search`, pagination |
| GET | `/tasks/dashboard` | Worker, contractor, supervisor | Role-scoped task summary |
| GET | `/tasks/eligible-workers?taskId=...` | Admin, supervisor, contractor | Workers eligible for task assignment |
| PATCH | `/tasks/:taskId/assign-worker` | Admin, supervisor, contractor | Assign an eligible worker (`workerId`) |
| POST | `/tasks/:taskId/verify-resource` | Worker | Verify QR value (`qrValue`) for assigned resource |
| POST | `/tasks/:taskId/start` | Assigned worker | Start eligible task |
| POST | `/tasks/:taskId/submit` | Assigned worker | Submit checklist, remarks and photos |
| PATCH | `/tasks/:taskId/reclean` | Task contractor | Request another attempt (`reason`) |
| PATCH | `/tasks/:taskId/verify` | Admin, supervisor | Review latest submission (`action`, `reason` when rejecting/returning) |
| PATCH | `/tasks/:taskId/complete` | Assigned worker | Legacy/direct completion guard; use QR-verified submission workflow |
| GET | `/tasks/audit` | Admin, supervisor | Read task audit events; supports task scope filters |
| GET | `/tasks/notifications` | Authenticated | Current user's task notifications |
| PATCH | `/tasks/notifications/:notificationId/read` | Authenticated recipient | Mark notification read |
| GET | `/tasks/submissions/:submissionId/photos/:filename` | Authorized task participants | Stream private photo |

`/tasks/:taskId/submit` is multipart form data. Use `checklist` as JSON with `floorsCleaned`, `surfacesSanitized`, `wasteDisposed`, and `suppliesChecked`; include `remarks`, optional `hygieneScore`, one/two `beforePhotos` and one/two `afterPhotos`. Supported image types are JPEG, PNG and WebP; each file is limited to 4 MB. QR values use the server-generated `ISWACHH:<resourceId>` format.

Task statuses include `scheduled`, `pending`, `in-progress`, `pending-verification`, `re-clean-required`, `completed`, and `cancelled`. Submission review statuses are separate from task status.

## Complaints

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/complaints/resources/resolve?qrValue=...` | Authenticated | Resolve QR value to campus resource |
| GET | `/complaints/policy` | Authenticated | Read resolution/escalation policy |
| PATCH | `/complaints/policy` | Admin | Update category deadlines and escalation interval |
| GET | `/complaints/supervisors` | Admin, supervisor | List available supervisors |
| GET | `/complaints` | Authenticated | List visible reports (`status`, `category`, `overdue`, pagination) |
| POST | `/complaints` | Student, faculty | Create report |
| GET | `/complaints/:complaintId` | Reporter or authorized staff | Read report and timeline |
| GET | `/complaints/:complaintId/audit` | Admin, scoped supervisor | Read complaint audit events |
| PATCH | `/complaints/:complaintId/assign` | Admin, scoped supervisor | Assign supervisor/team |
| PATCH | `/complaints/:complaintId/status` | Admin, scoped supervisor | Change workflow status |
| POST | `/complaints/:complaintId/updates` | Admin, scoped supervisor | Add progress note |
| PATCH | `/complaints/:complaintId/link` | Admin, scoped supervisor | Link a duplicate report (`targetComplaintId`) |
| POST | `/complaints/:complaintId/confirm` | Reporter | Rate and confirm resolution |
| POST | `/complaints/:complaintId/reopen` | Reporter | Reopen with `reason` |
| GET | `/complaints/notifications` | Authenticated | Current user's complaint notifications |
| PATCH | `/complaints/notifications/:notificationId/read` | Authenticated recipient | Mark notification read |
| GET | `/complaints/:complaintId/photos/:filename` | Reporter or authorized staff | Stream private complaint photo |

Complaint creation is multipart form data with `qrValue`, `category`, `description`, and optional up to three `photos`. Categories are `dirty-washroom`, `water-leakage`, `overflowing-dustbin`, `bad-smell`, `unclean-classroom`, `broken-sanitation-facilities`, and `other-hygiene-issues`. Statuses are `open`, `assigned`, `in-progress`, `resolved`, and `closed`.

Supervisors with assigned areas are constrained to those areas and descendants. Complaint linking retains each reporter's own record and history.

## Analytics and exports

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/analytics` | Admin, supervisor | Database-backed analytics dashboard and heatmap data |
| GET | `/analytics/hotspots` | Admin, supervisor | Recent unlinked complaint hotspots |
| GET | `/analytics/reports/:type?format=pdf|xlsx` | Admin, supervisor | Generate a current-data report |

Supported `:type` values: `daily-cleaning`, `monthly-cleaning`, `worker-performance`, `contractor-performance`, `complaint-reports`, `resource-hygiene`. Daily reports accept `date=YYYY-MM-DD`; monthly and complaint reports accept `month=YYYY-MM`. Supervisor report rows use the supervisor's assigned-area scope.

## Error handling and security notes

The API does not expose stack traces in 500 responses. Validation and upload failures return an error status and a human-readable message. Duplicate database keys return `409`. Authentication endpoints apply rate limits; do not retry failed credentials in a tight loop.

No public endpoint serves private cleaning/complaint photos. The static `/uploads` path is not a substitute for the authorized photo endpoints. For full route role declarations, consult `backend/src/routes/`.
