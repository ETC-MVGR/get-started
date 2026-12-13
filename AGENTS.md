## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Authentication Boundary (Mandatory — All Chats)

- **Single Combined Login Only (`/login` + `/register`):** All roles (`candidate`, `mentor`, `admin`) sign in through the combined [ClayAuthStage.svelte](file:///d:/Harsha/WebDev/ETC-v2/src/components/auth/ClayAuthStage.svelte) at `/login`. **Do NOT create a separate `/admin/login` page, admin login modal, or embedded admin credential form inside `/admin/*`.**
- Protect `/admin` and `/admin/events` via Supabase session + Postgres RLS `profiles.role`, redirecting unauthenticated visitors to `/login?next=/admin` (or `/login?next=/admin/events`). Role resolution (`admin` → `/admin`, `mentor` → `/workflows#mentor-workbench`, `candidate` → `/events`) is handled automatically inside [authService.ts](file:///d:/Harsha/WebDev/ETC-v2/src/lib/clay/authService.ts).

## Anti-AI-Slop & UI Polish Gate (Mandatory)

Before creating any new UI component, layout, or page — and whenever modifying existing UI files — follow `checking-anti-ai-slop`, `tactile-motion-editorial`, and `.gemini/rules/single-auth-and-ux.md`:

1. **Check before creating:** Reject AI-slop defaults upfront (no arrows welded to every button/link, no `A · B · C` middle-dot chains, no redundant uppercase eyebrows over headings, no one-italic-word-per-headline gimmicks, no decorative `01/02/03` on non-sequential lists, no mixed cool/warm grays, no undeclared font families, no missing OG meta tags).
2. **Audit existing files:** Run the scanner after UI edits and verify `0` P0/P1 findings (unless explicitly waived by `avoid-ai-design-ignore:`):
   ```powershell
   node "C:\Users\Dell\.gemini\config\skills\avoid-ai-design\scripts\detect.mjs" src
   ```
3. **Verify renders:** Check desktop (`1280×800`) and mobile (`360×740` / `390×844`) with zero horizontal overflow or console errors.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
