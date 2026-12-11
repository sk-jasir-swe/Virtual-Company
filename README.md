# RemoteAtrium — Production Virtual Office SaaS (100% Vercel Fullstack)

A multi-tenant, audio-first Virtual Office SaaS built with **TypeScript, Next.js (App Router), MongoDB, Redis Pub/Sub SSE, and audio-only LiveKit WebRTC** — engineered to deploy **100% fullstack on Vercel** with zero extra backend servers.

> **Privacy & Storage Guarantee:** All voice communication is strictly **audio-only, live, and ephemeral** (zero video, zero audio recording, zero media file storage). MongoDB stores only workspace structure, employee profiles, RBAC rules, and room-scoped chat messages.

---

## Architecture (Single Fullstack Vercel App)

```text
├── apps/
│   └── web/         # Next.js 15 Fullstack App (Floor Plan UI, Admin Console, Auth/Admin APIs,
│                    #   Serverless SSE Realtime Stream, Redis Presence/Knocks, LiveKit Token Server)
└── packages/
    ├── shared/      # Shared TypeScript DTOs, Zod schemas, 11 default architectural rooms
    ├── db/          # Mongoose models with strict multi-tenant companyId guard + seed script
    └── rbac/        # Deterministic backend Room Access & Knock Policy Resolver + unit tests
```

- **Database (MongoDB Atlas):** Multi-tenant companies, profiles, roles, departments, rooms, RBAC permissions, invitations, audit logs, and room-scoped chat (`room_messages` with optional native TTL expiration).
- **Real-Time Presence, Knocks & Chat Push (Redis Cloud + SSE):** Multiplexed Redis Pub/Sub over Next.js streaming SSE (`/api/realtime/stream`) with atomic Redis `GETDEL` knock consumption and automatic TTL presence cleanup.
- **Continuous Live Audio (LiveKit Cloud / Self-Hosted LiveKit):** Short-lived, microphone-only JWTs minted by Next.js API routes (`c_{companyId}__r_{roomId}`), Opus speech preset + DTX silence suppression + RED packet recovery, and live admin SFU eviction.

---

## Local Development

```bash
cp .env.example .env
# Fill MONGODB_URI, REDIS_URL, LIVEKIT_URL, NEXT_PUBLIC_LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET

npm install
npm run seed    # Optional: seeds 10-employee demo company "Meridian Labs"
npm run dev     # Starts fullstack app on http://localhost:3000
```

---

## Deploy 100% Fullstack to Vercel

1. Push repository to GitHub and import into **Vercel**.
2. Set **Root Directory** to `apps/web` *(Vercel auto-reads `apps/web/vercel.json`)*.
3. Add these Environment Variables in Vercel:
   - `MONGODB_URI`
   - `REDIS_URL`
   - `LIVEKIT_URL`
   - `NEXT_PUBLIC_LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
   - `JWT_ACCESS_SECRET` *(generate with `openssl rand -hex 32`)*
   - `JWT_REFRESH_SECRET` *(generate with `openssl rand -hex 32`)*
   - `NEXT_PUBLIC_APP_URL` *(`https://remoteatrium.vercel.app` in production)*
   - Optional: `RESEND_API_KEY`, `EMAIL_FROM`
4. In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0`.
5. Deploy — verify `/api/health` returns `mongodb: "connected"`, `redis: "connected"`, `audio: "livekit-sfu"`.
