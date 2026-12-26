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

## What Is Simulated
- **AI Photo Check (Demo)**: Uses client-side HTML5 Canvas brightness and variance checks to flag dark/blurry images and suggest a category.
- **Time Passing & SLA Escalation**: Admin Settings includes a **Simulate time passing (+60m)** button to test Supervisor reminders and Admin escalations.
- **Authentication**: Client-side role switching via `localStorage` for demo purposes.
