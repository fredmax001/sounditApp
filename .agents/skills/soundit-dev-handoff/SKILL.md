---
name: soundit-dev-handoff
description: >-
  Onboarding, platform architecture, mandatory default feature checklist (Light/Dark Mode,
  i18n en/fr/zh, mobile layout safety, entertainment-only rules), and pickup state for
  any agent working on the Sound It Web & Native Mobile codebase. Use at the start of any
  session in this workspace before creating pages, editing UI, or deploying changes.
---

# Sound It Development & Handoff Runbook

Read [AGENT_HANDOFF.md](../../../AGENT_HANDOFF.md) first to understand what Sound It is, what the last agent completed, and where to pick up immediately without re-auditing resolved issues. Read [AGENTS.md](../../../AGENTS.md) for historical detailed logs.

## Mandatory Defaults for Every New or Edited Page

Every page and component in `app/src/` MUST satisfy all four platform defaults automatically:

1. **Theme Support (Light Mode & Dark Mode)**
   - Never hardcode `bg-[#020b00]`, `bg-[#111111]`, `bg-black`, `text-white`, or `border-white/10` as the sole surface style.
   - Always pair surfaces with Tailwind `dark:` variants (`bg-white dark:bg-[#020b00]`, `bg-neutral-50 dark:bg-[#0D130D]`, `text-[#020b00] dark:text-white`, `text-gray-600 dark:text-gray-400`, `border-black/10 dark:border-white/10`) and high-contrast light accents (`text-[#7a8000] dark:text-[#d3da0c]`, keeping `#d3da0c` button fills with `text-black`).
   - Keep `text-white` ONLY inside dark photo/video overlays or solid colored badges/buttons.
   - For standalone routes (outside `MainLayout`, `ResponsiveLayout`, `DashboardLayout`, or `AdminLayout`), wrap the root in `<PageContainer>` (`app/src/components/ui/PageContainer.tsx`).
   - Router-level defaults are enforced automatically via `RouteDefaultsManager` (`app/src/components/RouteDefaultsManager.tsx`) in `App.tsx`, and theme state comes from `useThemeStore` (`app/src/store/themeStore.ts`).

2. **Internationalization (`en`, `fr`, `zh`)**
   - Import `useAppDefaults()` (`app/src/hooks/useAppDefaults.ts`) or `useTranslation()` in every page/component and wrap every visible UI string with literal English fallback: `t('namespace.section.key', 'English Default')`.
   - Never pass formatted `.toLocaleString()` strings into `{ count }` (i18next TypeScript expects `number` for `count`; pass `Number(val)` or use `{{amount}}` / `{{value}}`).
   - Sync new keys into `app/src/i18n/locales/en.json` and translate `fr.json` and `zh.json` using `python3 scripts/fill_translations.py --lang fr --lang zh` (run via `72.62.254.251` if local Google Translate access is blocked).

3. **Mobile Responsive & Horizontal Overflow Safety**
   - Always include unprefixed `grid-cols-1` before `md:grid-cols-*` / `lg:grid-cols-*`, add `min-w-0` on grid/flex children, and use `break-words` for CJK/English wrapping.
   - Do not use `overflow-x: hidden` to hide clipped UI; fix sizing cleanly across 320px–430px viewports.

4. **Entertainment-Only Platform Guardrail**
   - Vendors, vendor storefronts, and `/food` / `/marketplace` are disabled (`400`/`410` on backend, redirected on frontend). Active roles are strictly `user`, `business`, `artist`, and `admin`/`staff`.

## Verification Checklist Before Finishing Any Task

1. Run page defaults audit:
   ```bash
   cd app && npm run check:defaults
   ```
2. Run TypeScript + production build + Capacitor native sync (`export PATH="/Users/fredmax/.local/node/bin:$PATH"`):
   ```bash
   cd app && npm run build && npx cap sync ios && npx cap sync android
   ```
3. Bump `CACHE_NAME` in `app/public/service-worker.js` whenever `app/dist/` changes.
4. Deploy to `72.62.254.251:/var/www/soundit/releases/20261016182618/` (`chmod -R a+rX app/dist`, wait for `https://sounditent.com/health` → `{"status":"healthy"}` after any backend restart).
5. Update **Where Last Agent Ended** and **Next Pickup Checklist** in `AGENT_HANDOFF.md` before ending your session.
