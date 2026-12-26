# Moon SMP — DIMS Portal

Svelte 5 + Vite + Tailwind. `npm run dev` runs everything locally (file storage in `data/`, realtime over SSE).

## Deploy on Vercel
1. Import this repo in Vercel (framework preset: Vite).
2. Storage tab → add **Upstash Redis** (Marketplace). It injects `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`).
3. Settings → Environment Variables → `ADMIN_EMAIL` = the email that should become Admin (that email gets Admin when it registers; without it, the first person to register becomes Admin).
4. Redeploy, then register that email.

Realtime on Vercel uses 2.5 s polling (serverless can't keep connections open). Backend code is shared: `server/core.ts`.
