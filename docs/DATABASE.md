# Database schema

## Database

MongoDB is connected through Mongoose using `MONGODB_URI`. The database name is part of that URI. Model schemas declare validation and indexes; Mongoose manages declared indexes according to its runtime configuration. There is no separate migration framework in this project, so production schema/index changes should be applied and verified deliberately.

## Entity relationships

```mermaid
erDiagram
  USER ||--o{ CLEANING_TASK : works_on
  USER ||--o{ CLEANING_TASK : contracted_for
  CAMPUS_RESOURCE ||--o{ CAMPUS_RESOURCE : parent_of
  CAMPUS_RESOURCE ||--o| CLEANING_SCHEDULE : scheduled_for
  CLEANING_SCHEDULE ||--o{ CLEANING_TASK : generates
  CAMPUS_RESOURCE ||--o{ CLEANING_TASK : cleaned_by
  CLEANING_TASK ||--o{ TASK_SUBMISSION : has_attempts
  TASK_SUBMISSION ||--o| CLEANING_RECORD : verifies_into
  CAMPUS_RESOURCE ||--o{ COMPLAINT : reported_at
  USER ||--o{ COMPLAINT : reports
  COMPLAINT ||--o{ COMPLAINT : links_to
  COMPLAINT ||--o{ AUDIT_EVENT : audited_by
  CLEANING_TASK ||--o{ AUDIT_EVENT : audited_by
  USER ||--o{ TASK_NOTIFICATION : receives
  USER ||--o{ COMPLAINT_NOTIFICATION : receives
```

## Collections

| Model / collection | Purpose and key relationships |
| --- | --- |
| `User` | Identity, role/status, bcrypt hash, employee ID, contractor parent and assigned supervisor areas. `passwordHash`, reset-token hash and auth version are excluded from normal reads. |
| `CampusResource` | Building/block/floor/facility tree, immutable generated resource ID, type, cleaning frequency, usage score and parent reference. |
| `CleaningSchedule` | One schedule per resource, frequency inputs, start time, weekdays, active contractor, enabled flag and creator. |
| `CleaningTask` | Generated/manual occurrence, resource, schedule, contractor/worker assignments, status, timestamps and priority factors. |
| `TaskSubmission` | Worker attempt: QR/resource verification, checklist, photos, remarks, hygiene rating, status and supervisor/contractor review metadata. |
| `CleaningRecord` | Verified cleaning history used by resource history and analytics; links to task/submission, worker and verifier. |
| `Complaint` | Reporter/resource/category/description, status, assignments, private photo metadata, embedded progress timeline, linked complaint, rating and escalation history. |
| `ComplaintPolicy` | Singleton policy with per-category resolution hours and admin-escalation delay. |
| `TaskNotification` | Recipient/task assignment and review notifications, read timestamp and assignment version. |
| `ComplaintNotification` | Recipient/complaint progress, deadline and escalation notifications. |
| `AuditEvent` | Append-only application audit entry with immutable actor/action/reference/details fields and occurrence time. |
| `AdminActivity` | Recent admin-facing activity summaries for resource/staff/account changes. This is separate from task/complaint audit events. |
| `StaffImport` | Import totals, role counts and row-level errors, without passwords or row-level personal data. |

All timestamped business schemas use Mongoose `createdAt`/`updatedAt`, except `AuditEvent`, which uses immutable `occurredAt` and omits the version key.

## Important constraints and indexes

- `User.email`, `CampusResource.resourceId`, and schedule `resource` are unique.
- `User.employeeId` is unique when present (sparse index).
- Resource tree queries are indexed by `(type, parent)`; resource name/ID have a text index.
- `CleaningTask(schedule, occurrenceAt)` is unique for generated occurrences when both values exist. This is the duplicate-generation guard.
- `TaskSubmission(task, attempt)` and the task-linked `CleaningRecord(task)` are unique.
- `Complaint` indexes status/creation, resource/category/status/creation, and supervisor/status/deadline query paths.
- Notification recipient/read/creation indexes support inbox views; task notification identity is unique by recipient/task/type/assignment version.
- Audit events have time and task/complaint/resource time indexes.

## State and validation

### Users

Roles: `admin`, `supervisor`, `contractor`, `worker`, `student`, `faculty`. Account statuses: `pending`, `active`, `rejected`, `suspended`. Only supervisor/contractor/worker signup is approval-gated by default; admin is not a public registration role.

### Tasks and submissions

Task states: `scheduled`, `pending`, `in-progress`, `pending-verification`, `re-clean-required`, `completed`, `cancelled`. Submission states: `pending-verification`, `re-clean-requested`, `rejected`, `verified`. Every submission stores an attempt number, required checklist booleans, QR/resource verification timestamps, and one or two photos per before/after group.

### Complaints

Categories: `dirty-washroom`, `water-leakage`, `overflowing-dustbin`, `bad-smell`, `unclean-classroom`, `broken-sanitation-facilities`, `other-hygiene-issues`. Statuses: `open`, `assigned`, `in-progress`, `resolved`, `closed`. Updates and escalation entries are embedded to preserve a complaint's timeline alongside its reporter/resource record.

## Files and privacy

Photo bytes are outside MongoDB. Submission photo metadata stores generated filename, backend path, MIME type and size. Complaint photo metadata stores generated filename, MIME type and size. The API returns private photos only after authorization; collection references alone are not public URLs.

Import history stores row numbers and validation messages, aggregate success/failure counts and counts by role. It does not retain initial passwords or raw imported user records.

## Audit integrity boundary

`AuditEvent` fields are marked immutable in the Mongoose schema, and the normal REST API has read-only audit endpoints with no edit/delete route. This is application-level protection, not cryptographic tamper evidence: a database administrator or privileged direct database client can still alter collections. Production deployments requiring legal-grade integrity should export or replicate audit events to a separately controlled append-only store.
