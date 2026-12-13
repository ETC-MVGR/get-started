# ADR 0002: New-User Intro Detection via Lightweight Device Fingerprinting

- **Status**: Proposed (pending approval)
- **Context**: First-time visitors arriving on `/` experience the scroll-driven 3D singularity intro (`ScrollSingularityHero.svelte`) before landing in the community workspace or signing in. Returning visitors and signed-in members should not be forced through the full intro replay on every visit, including when navigating via bookmarks, opening Incognito, or after soft cache eviction.

## Architecture Plan

1. **Deterministic Signal Set (Zero Extra Heavy Dependencies)**
   - Collect a small, fast set of stable hardware/environment traits on mount (`< 8 ms`, zero blocking render):
     - Canvas 2D geometry + sub-pixel text baseline hash
     - WebGL2 `UNMASKED_RENDERER_WEBGL` / `VENDOR` (when exposed) + max texture size
     - Screen dimensions (`width x height`), `devicePixelRatio`, timezone (`Intl.DateTimeFormat`), hardwareConcurrency, platform, and language list
   - Concatenate traits with an app-scoped domain pepper (`"etc-intro-v1"`) and digest with `crypto.subtle.digest('SHA-256', ...)` into an irreversible 64-char hex `device_hash`.

2. **Two-Tier Gate (Instant Paint + Cross-Session Lookup)**
   - **Tier A (`0 ms` fast path before hydration)**: Check `localStorage['etc_intro_seen_v1']` OR active Supabase Auth session (`localStorage` token check). Returning/authenticated devices jump cleanly to the workspace state (`stay=1`) with **zero intro flash**.
   - **Tier B (Privacy-preserving Supabase check for Incognito / cleared storage)**:
     - Table `public.device_intros` (`device_hash text primary key`, `first_seen_at timestamptz`, `last_seen_at timestamptz`, `visit_count integer`).
     - RLS: revoke all direct table selects from `anon, authenticated`; expose a single narrow RPC `public.check_and_mark_intro(p_device_hash text)` returning `boolean` (`is_new_user`) so callers can NEVER list or enumerate other hashes!

3. **Failure Modes, Privacy & Browser Limits**
   - **Safari ITP / Brave / Firefox ETP**: Anti-fingerprinting shields intentionally add per-session noise to Canvas/Audio readbacks. Consequence: Tier B may classify hardened-privacy Incognito browsers as "new" again, falling back smoothly to the normal intro with a manual Skip (`->|`) button cleanly visible.
   - **India DPDP Act Compliance**: Never store raw IP addresses, raw Canvas pixels, or user-identifying trait payloads—only the salted one-way `SHA-256` hash (`device_hash`) scoped solely to intro replay suppression, never shared with third parties and never used as an auth/security factor.
   - **Opt-Out / Replay**: Keep a subtle `Replay intro` control in the footer (`/?replay=1`) so returning members can re-watch the 3D hero whenever they want.

4. **Planned Files (Once Approved)**
   - `supabase/migrations/<ts>_device_intro_gate.sql` (`device_intros` + `check_and_mark_intro` RPC)
   - `src/lib/hero/deviceFingerprint.ts` (WebCrypto SHA-256 signal digest + localStorage fast cache)
   - Update `ScrollSingularityHero.svelte` (`stay=1` default for known devices, play intro for new devices, `replay=1` override).
