# i-Swachh SCET REST API (`/api`)

All protected endpoints require `Authorization: Bearer <token>`.
List endpoints support `?page=1&limit=20&sort=-createdAt&search=...` plus resource-specific filters.

## Auth
- `POST /api/auth/login` — Body: `{ email, password }` -> `{ token, user }` (Rate-limited: 30 req / 15m)
- `POST /api/auth/demo` — Body: `{ role }` -> `{ token, user }`
- `GET /api/auth/me` — Returns `{ user }`

## Users
- `GET /api/users` — Filters: `role`, `block` -> `{ items, pagination }`
- `POST /api/users` (Admin) — Body: `{ staffId?, name, email, role, block }` -> `201 User`
- `POST /api/users/import` (Admin) — Body: `[{ staffId, name, email, role, block }]` -> `{ added, updated, failed }`
- `DELETE /api/users/:id` (Admin) -> `{ deleted: true }`

## Resources
- `GET /api/resources` — Filters: `block`, `type` -> `{ items, pagination }`
- `POST /api/resources` (Admin) — Body: `{ code?, block, floor, name, type }` -> `201 Resource`
- `PUT /api/resources/:id` (Admin) -> `Resource`
- `DELETE /api/resources/:id` (Admin) -> `{ deleted: true }`

## Schedules
- `GET /api/schedules` -> `{ items, pagination }`
- `POST /api/schedules` (Admin) — Body: `{ resourceId, frequency, checklist }` -> `Schedule`
- `POST /api/schedules/generate` (Admin) -> `{ created }`

## Tasks
- `GET /api/tasks` — Filters: `block`, `status`, `priority`, `assignedTo` -> `{ items, pagination }`
- `PATCH /api/tasks/:id/allocate` — Body: `{ contractorId }` -> `Task`
- `PATCH /api/tasks/:id/assign` — Body: `{ workerId }` -> `Task`
- `POST /api/tasks/:id/submit` — `multipart/form-data` (`beforePhoto`, `afterPhoto`, `checklistDone`) -> `Task`
- `PATCH /api/tasks/:id/review` — Body: `{ approved, reason? }` -> `Task` (2nd rejection escalates to Admin)

## Complaints
- `GET /api/complaints` — Filters: `block`, `status`, `priority` -> `{ items, pagination }`
- `POST /api/complaints` — `multipart/form-data` (`title`, `resourceId`, `block`, `category`, `description`, `photo`) -> `201 Complaint` (or `409` if duplicate open)
- `POST /api/complaints/:id/upvote` -> `Complaint`
- `PATCH /api/complaints/:id/status` — Body: `{ status, reason? }` -> `Complaint`

## Ratings
- `GET /api/ratings` -> `{ items, pagination }`
- `POST /api/ratings` — Body: `{ resourceId, block, rating, comment? }` -> `201 Rating`

## Analytics & System
- `GET /api/dashboard` -> `{ completedTasks, overdueTasks, openComplaints, avgRating }`
- `GET /api/heatmap` -> `{ blocks: [{ block, score, status, onTimePct, ratingScore, complaintScore, openComplaints }] }`
- `GET /api/reports` -> `{ blocks, weekly }`
- `GET /api/notifications` -> `{ items }`
- `GET /api/audit` -> `{ items, pagination }`
- `GET /api/settings` -> `Setting`
- `PUT /api/settings` (Admin) -> `Setting`
