# Perfume Finder

Search every perfume shop listed in `backend/links.md` at once and see price, sizes and
availability, live. MERN stack:

| Part | Tech | Production target |
|------|------|-------------------|
| `frontend/` | React + Vite, served by nginx in Docker | Vercel |
| `backend/`  | Node.js + Express (scrapers for WooCommerce, Shopify, Softs.ai) | Hugging Face Docker Space |
| database    | MongoDB (shop list + search/platform cache with TTL) | MongoDB Atlas |

## Run everything locally with Docker

```bash
docker compose up --build
```

Open http://localhost:8080. The API is also on http://localhost:7860/api/health.

### Shops that only work over IPv6

Some shops (fragwavebd.com at the time of writing) answer only on IPv6. Docker doesn't give containers
IPv6 by default, so such a shop shows `ETIMEDOUT` / `ENETUNREACH`. The compose network enables IPv6, but
Docker itself must too: in Docker Desktop go to Settings > Docker Engine and add
`"ipv6": true, "fixed-cidr-v6": "fd00::/80"`, then restart. If outbound IPv6 still fails (common with the
WSL2 backend on Windows), run the backend on the host instead (below) and keep Mongo/frontend in Docker.

## Run without Docker

```bash
# terminal 1: API (MongoDB optional; without MONGODB_URI it uses an in-memory cache)
cd backend && npm install && MONGODB_URI=mongodb://localhost:27017/perfumecrawler npm run dev

# terminal 2: UI on http://localhost:5173 (proxies /api to :7860)
cd frontend && npm install && npm run dev
```

Tests: `cd backend && npm test`.

## Adding / removing shops

Edit `backend/links.md` (one URL per line) and restart the backend; the `shops` collection is
synced to the file on startup. A shop's platform is auto-detected on first search.

## Configuration

| Variable | Where | Meaning |
|----------|-------|---------|
| `PORT` | backend | default `7860` (what Hugging Face expects) |
| `MONGODB_URI` | backend | Atlas / local Mongo URI; unset = no database |
| `CORS_ORIGIN` | backend | comma-separated allowed origins, e.g. your Vercel URL |
| `VITE_API_URL` | frontend build | backend base URL; empty = same-origin `/api` |

## Deploying later

- **MongoDB Atlas:** create a cluster, a database user, allow network access, and copy the connection string.
- **Hugging Face:** create a Docker Space and push the contents of `backend/` (it already listens on 7860 and runs as uid 1000). Add `MONGODB_URI` and `CORS_ORIGIN` as Space secrets.
- **Vercel:** import the repo with root directory `frontend/`, framework Vite, and set `VITE_API_URL` to the Space URL (`https://<user>-<space>.hf.space`).
