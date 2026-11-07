# Plataforma Emprendimientos

pnpm workspace monorepo.

## Structure

- `apps/api` — Express REST API (TypeScript, Zod, Supabase admin client stub)
- `apps/web` — Next.js 15 App Router landing page (React 19)
- `packages/shared` — shared Zod schemas and inferred types

## Quickstart

```bash
pnpm install
pnpm dev
```

`pnpm dev` builds `@plataforma/shared` first, then runs the API (`tsx watch`,
port 4000) and the web app (`next dev`, port 3000) in parallel.

- API health check: http://localhost:4000/health
- Web landing page: http://localhost:3000

## Global scripts

| Command        | Description                                        |
| -------------- | -------------------------------------------------- |
| `pnpm dev`     | Build shared, then run api + web in parallel       |
| `pnpm dev:api` | Run only the API                                   |
| `pnpm dev:web` | Run only the web app                               |
| `pnpm build`   | Build all packages (topological order)             |
| `pnpm typecheck` | Run `tsc --noEmit` in every package              |
| `pnpm lint`    | Run `lint` script in packages that define it       |

## Environment

Copy the example env files if you want Supabase wiring:

```bash
cp apps/api/.env.example apps/api/.env
```

The API boots and serves `/health` even without Supabase credentials; the
Supabase admin client is created lazily and throws a descriptive error only
when it is actually used without configuration.
