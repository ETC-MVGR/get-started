# ADR-0001: Architecture, Free-Tier Constraints & Handover

**Date:** 2026-12-12  
**Status:** Accepted

## Context

ETC runs ~50-person workshops and ~650-person hackathons with annual student-team handover. Initial budget is \$0 (free tier), with college funding requested later. All participants are over 18.

## Decisions

1. **Static-First Astro + Svelte 5 Islands:** Minimizes mobile JS payload so Tier 0 hero renders under 2.5s on 4G and content pages (workflows, tasks, blog) stay fast and calm.
2. **Supabase Backend + Cloudflare Pages:** No custom server in MVP. All authorization enforced via Postgres RLS (`candidate`, `mentor`, `admin`).
3. **Email Volume vs. 650-User Hackathon Constraint:**
   - Supabase's built-in SMTP is limited to 2 emails/hour (team-only).
   - Resend Free caps at 100 emails/day (3,000/month), which is tight for a 650-user hackathon registration spike.
   - Mitigation: Prefer **Google OAuth** as primary sign-in during hackathons (zero verification emails) and/or configure **Brevo Free** (300 emails/day) or upgrade Resend when college funds arrive.
4. **3D Hero Asset Pipeline (`idol-sdk`):**
   - `speridlabs/idol-sdk` is Apache 2.0, but its dependent Hugging Face weights (`dinov3`, `FLUX.2-dev`) have separate model licenses that must be verified before production use.
   - Raw `.ply` splats (~1M Gaussians) must be compressed (e.g., `.spz` / quantized `.splat`) and hosted on Cloudflare R2 (\$0 egress, 10 GB free), never in Cloudflare Pages static assets (25 MiB file limit).
5. **Service Account Ownership:** All third-party accounts (Supabase, Cloudflare, GitHub, Resend/Brevo) must be registered under a shared club/organization email with documented handover credentials in the club vault.
