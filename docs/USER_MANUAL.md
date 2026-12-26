# i-Swachh SCET — User Manual

## 1. Student / Faculty / Staff (`Campus`)
- **Scan QR**: Tap **Scan QR Code** on the Home screen or the raised centre **Scan** button on mobile. If the camera is unavailable, use **Choose location**.
- **Rate Cleanliness**: Tap one of the 3 faces (`😊`, `😐`, `😞`) to rate the last scanned location.
- **Report Issue**: Select issue type, attach a compressed photo (includes **AI check (demo)**), or use **Voice Input** (`English`, `हिन्दी`, `ગુજરાતી`). Duplicate open issues show **Already reported** with a **+1** button.
- **Track & Confirm**: View the `Open -> Assigned -> In Progress -> Resolved -> Closed` timeline, then tap **Yes, fixed** or **Reopen** with a reason.

## 2. Worker
- Tasks are sorted by **Priority** (`40% usage + 35% complaints + 25% delay`).
- Tap **Scan QR to Start** (the QR must match the task's location).
- Complete **Before Photo**, full **Checklist**, and **After Photo** to enable **Submit Completed Task**.
- Works offline: submissions are saved in IndexedDB (`Pending sync`) and uploaded automatically when back online.

## 3. Contractor
- Assign or change workers on tasks, monitor attendance/progress, request re-cleaning, and view your **Performance Score** (`50% on-time + 30% first-time approval + 20% rating`).

## 4. Supervisor
- Allocate tasks to contractors, review before/after photos, and **Approve** or **Reject** with a reason. A 2nd rejection automatically escalates to **Admin**.

## 5. Admin
- Monitor the **Campus SVG Heatmap**, weekly charts, contractor scores, and open complaints.
- Manage **Resources & QR** (view, download PNG, print), **Schedules**, **Users** (including bulk JSON import via `sample-staff.json`), **Reports** (PDF & Excel), **Audit Trail**, and **Settings** (`Reset demo data`, `Simulate time passing`).
