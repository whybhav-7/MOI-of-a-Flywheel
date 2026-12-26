# Deploying Flywheel Moment of Inertia Lab (Render + Vercel)

The project is organized into two independent folders:

- **`backend/`** — Standalone Express + TypeScript physics API (deploy to **Render**)
- **`frontend/`** — Standalone React + Vite + Three.js app (deploy to **Vercel**)

---

## 1. Deploy Backend on Render

1. Push this repository to GitHub.
2. In Render, click **New → Blueprint** (uses `render.yaml`) **or** **New → Web Service**.
3. If creating manually, set:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
4. Add environment variables in Render:
   - `NODE_ENV=production`
   - `FRONTEND_URL=https://your-app.vercel.app` (exact Vercel URL, no trailing slash)
   - `ALLOWED_ORIGINS=https://your-app.vercel.app` (optional comma-separated extra origins)
   - `ALLOW_VERCEL_PREVIEWS=true` (allows `*.vercel.app` preview links; set to `false` to restrict strictly to `FRONTEND_URL`)
5. Copy the live Render URL (e.g., `https://flywheel-lab-backend.onrender.com`).

---

## 2. Deploy Frontend on Vercel

1. In Vercel, click **Add New → Project** and select this GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Vercel automatically detects `frontend/vercel.json` (Vite build to `dist` with SPA rewrites).
4. Add environment variable:
   - `VITE_API_URL=https://flywheel-lab-backend.onrender.com` (no trailing slash)
5. Deploy, then copy your final Vercel domain and paste it into `FRONTEND_URL` on Render (and trigger a redeploy on Render if you set `ALLOW_VERCEL_PREVIEWS=false`).

---

## 3. Local Development (Two Terminals)

```bash
# Terminal 1 — Backend (http://localhost:4000)
cd backend && npm install && npm run dev

# Terminal 2 — Frontend (http://localhost:5173, proxies /api to :4000)
cd frontend && npm install && npm run dev
```

## Notes on CORS

- The backend explicitly handles `OPTIONS` preflight requests with `204` and returns `Vary: Origin`.
- Origins are matched strictly against `FRONTEND_URL`, `ALLOWED_ORIGINS`, local dev URLs (in non-production), and optionally `https://<subdomain>.vercel.app` when `ALLOW_VERCEL_PREVIEWS=true`.
- Requests without an `Origin` header (such as Render health checks or `curl`) are allowed through normally.
