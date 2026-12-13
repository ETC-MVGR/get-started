# ETC — Emerging Technologies Club Platform

Community learning platform for **ETC (Department of Data Engineering, MVGR College of Engineering (A))**: events, step-by-step catch-up workflows, mentor-reviewed tasks, anonymous feedback, blog/announcements, and verifiable PDF certificates.

## Stack

- **Frontend:** Astro (static-first, TypeScript strict) + Svelte 5 islands + Tailwind CSS v4
- **Hosting:** Cloudflare Pages + Cloudflare Turnstile + Cloudflare R2 (for public media/3D splats)
- **Backend (Phase 1B+):** Supabase (Auth, Postgres + RLS, Storage, Edge Functions) + Resend/Brevo SMTP
- **CI/CD:** GitHub Actions

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

Or using background mode (per project `AGENTS.md`):
```bash
astro dev --background
```

## Verification

```bash
npm run check   # Astro + TypeScript check
npm run build   # Production static build to ./dist
```

## Architecture & Handover Docs

- [ADR-0001: Architecture, Free-Tier Constraints & Handover](docs/adr/0001-architecture-and-free-tier.md)
