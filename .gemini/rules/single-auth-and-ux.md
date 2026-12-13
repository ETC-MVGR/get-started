# Single Combined Auth Entry & UI/UX Interaction Rules

> **Note to all chats & agents working in `ETC-v2` (including Admin & Studio redesign chats):**

## 1. Single Combined Login Page (`/login` + `/register`) — NEVER Build a Separate Admin Login
- **One Auth Portal for All Roles:** Every user (`candidate`, `mentor`, and `admin`) authenticates exclusively through the combined `ClayAuthStage` at `/login` and `/register`.
- **Forbidden:** Never create `/admin/login`, a standalone admin login page, or an embedded admin email/password form inside `/admin/*` pages or dashboards.
- **How Admin / Studio Pages Handle Unauthenticated Visitors:**
  - Protected workspaces (`/admin`, `/admin/events`, `/workflows#mentor-workbench`) verify `profile.role` from Supabase (`profiles.role` via RLS) and link unauthenticated visitors directly to `/login?next=<safe-internal-path>` (e.g. `/login?next=/admin` or `/login?next=/admin/events`).
  - `/login` resolves role-based landing destinations automatically after sign-in (`admin` → `/admin`, `mentor` → `/workflows#mentor-workbench`, `candidate` → `/events`, or safe relative `?next=` path).

## 2. Interactive UI/UX Micro-Interactions (`@li.on.ai` · `Dg3ckdaxcyZ`)
Alongside the mandatory `checking-anti-ai-slop` and `tactile-motion-editorial` gates:
1. **Pulse to confirm:** Give state-changing actions (`Register`, `Mark complete`, saves, menu actions) a subtle tactile confirmation pulse (`.etc-pulse-confirm`).
2. **Expand the same element:** Open event/detail panels inside the triggering card rather than floating detached modals.
3. **Crossfade icons with blur:** Swapped stateful icons (menu/close, show/hide password, view/hide details, check state) crossfade via `.etc-icon-swap` (`opacity` + `filter: blur(4px)`) rather than hard `hidden` cuts.
4. **Rubber-band past the edge:** Interactive cards/drawers use subtle spring overshoot (`cubic-bezier(0.34, 1.56, 0.64, 1)`) at bounds while honoring `prefers-reduced-motion`.
5. **Reveal with masks:** Use directional `clip-path` wipes (`.etc-mask-reveal`) on drawers and expanded panels.
6. **Stage the focus:** Dim surrounding passive items softly when a card, drawer, or modal workflow owns focus.
7. **Fitts's Law & Hick's Law:** Keep touch targets >= 40–44px and avoid extra simultaneous controls.
8. **Doherty Threshold (`< 400ms`):** Update UI optimistically on clicks before network calls finish (with rollback on failure).
