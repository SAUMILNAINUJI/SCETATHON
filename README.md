# i-Swachh SCET — Campus Sanitation Management

A frontend-only static prototype for **SCET Campus** (40,000+ sq. m, ~3,000 students & staff) built with React, Vite, Tailwind CSS, React Router, Recharts, `qrcode.react`, `html5-qrcode`, `jsPDF`, `xlsx` (SheetJS), and `react-i18next` (English, Hindi, Gujarati).

## Setup
```bash
npm install
npm run dev
```

Build for production:
```bash
npm run build
```

## Demo Accounts (One-Click Demo Login on `/login`)
- **Admin**: `admin@scet.ac.in`
- **Supervisor**: `supervisor@scet.ac.in`
- **Contractor**: `contractor@scet.ac.in`
- **Worker**: `worker@scet.ac.in`
- **Student / Faculty / Staff (`Campus`)**: `student@scet.ac.in`

## Architecture
- **Single Data Service (`src/services/dataService.js`)**: All reads and mutations go through one service backed by `localStorage` and seeded from `src/data/seed/*.json`. An Express + MongoDB API can replace this layer without changing UI components.
- **Offline Queue (`src/services/offlineQueue.js`)**: Stores offline submissions in IndexedDB and syncs automatically when back online without duplicates.
- **PWA (`public/manifest.webmanifest`, `public/sw.js`)**: Installable app shell with offline caching.

## Camera & QR Scanner Note
- Browser camera access requires **HTTPS** in production or **`localhost`** during local development.
- If camera permission is denied or unavailable, Students/Staff can use the **Choose location** fallback or upload a QR image.

## Deployment (Vercel / Netlify + Render + MongoDB Atlas)
- **Database**: Create a MongoDB Atlas cluster and set `MONGODB_URI` in `server/.env`.
- **Server (Render)**: Deploy `/server` with `npm start`, `NODE_ENV=production`, `CLIENT_URL=<your-client-url>`, `JWT_SECRET`, `CLOUDINARY_*`, and `ENABLE_DEMO_LOGIN=true`. Cross-domain `httpOnly` cookies use `SameSite=None; Secure` in production.
- **Client (Vercel / Netlify)**: Deploy root with `npm run build` (`dist/`). `vercel.json`, `netlify.toml`, and `public/_redirects` handle SPA route rewrites.

## What Is Simulated
- **AI Photo Check (Demo)**: Uses client-side HTML5 Canvas brightness and variance checks to flag dark/blurry images and suggest a category.
- **Time Passing & SLA Escalation**: Admin Settings includes a **Simulate time passing (+60m)** button to test Supervisor reminders and Admin escalations.
- **Authentication**: Client-side role switching via `localStorage` for demo purposes.
