# ShramSetu

AI-Powered Construction Workforce and Site Management System (JavaScript MERN stack).

## Current Status
Initial planning and project setup complete:
- React + Vite + Tailwind CSS v4 client (configured for `shadcn/ui`, JavaScript only)
- Node.js + Express + Mongoose server
- MongoDB connection helper (`server/src/config/db.js`)
- Health-check endpoint (`GET /api/health`)
- Environment templates (`server/.env.example`, `client/.env.example`)

> Authentication and business modules (1–13) are intentionally **not** built yet.

## Quick Start

### 1. Environment files
```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```
Update `MONGODB_URI` in `server\.env` to your local MongoDB or MongoDB Atlas URI.

### 2. Run Backend (`server/`)
```powershell
cd f:\ShramSetu\server
npm install
npm run dev
```

### 3. Run Frontend (`client/`)
```powershell
cd f:\ShramSetu\client
npm install
npm run dev
```

### 4. Verify
- API health check: `http://localhost:5000/api/health`
- Frontend dashboard: `http://localhost:5173`
