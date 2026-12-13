# Project UI Quality & Anti-AI-Slop Rule

Every frontend change in `ETC-v2` MUST pass the `checking-anti-ai-slop` gate **before creation** and **after editing existing files**:

1. **Same Neutral Temperature:** Keep all backgrounds, surfaces, borders, and muted text on the warm paper ramp (`#f5f4f0`, `#fbfaf7`, `#ebe8e0`, `#161513`, `#5c5850`). Never mix cool slate grays (`#52555d`, `#64748b`).
2. **Zero AI-Slop Chrome:**
   - Do not put `→` / `↗` on every button or link.
   - Do not join metadata with middle dots (`A · B · C`).
   - Do not add uppercase tracked mono eyebrows (`COMMUNITY INDEX`, `EVENTS`) above headings.
   - Do not italicize or color one random word inside headlines.
   - Do not add `01 / 02 / 03` numbering to unordered nav links or directory rows.
   - Do not use `backdrop-blur` unless a floating layer actively scrolls over real media/content, and never stack purple/indigo gradients.
3. **Automated Scan:** Run `node "C:\Users\Dell\.gemini\config\skills\avoid-ai-design\scripts\detect.mjs" src` after UI edits and resolve P0/P1 findings before finishing.
