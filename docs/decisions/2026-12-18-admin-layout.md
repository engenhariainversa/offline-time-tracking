# Decisions — admin panel layout (deploy-kit shell and design system)

## 2026-12-18 — Admin on `@repo/ui` shell and `@repo/brand` tokens

Base: deploy-kit 1.10.0, `spa-app-shell` (shell, `PageBar`, audit test), `web-design-system` (`packages/brand`,
`packages/ui`, shadcn port, cookie theme, local fonts, no-loose-colors test), `project-baseline` checklist
sections 3 and 4. The skill wins where it and the old admin differed. Deviations and gaps are below.

- **The whole skill stack came in, not only a layout.** The shell is built on shadcn's `Sidebar` in
  `packages/ui` and on the brand tokens, so `packages/brand` and `packages/ui` were created first (the skill
  says "design system before screens"). The admin's own `components/shell.tsx` (top bar with `max-w-6xl`) is
  gone: navigation is the sidebar, the page title/description/breadcrumb/actions live in the navbar, content is
  full width.
- **"Footer" = the sidebar footer.** The skill's anatomy has no page footer; the footer is the `SidebarFooter`
  with the signed-in admin (name, "Admin · <company>", email) and the profile menu (theme Dark/Light/System,
  Sign out). No content footer was added, since the skill does not define one.
- **Fix to the skill's `AppShell`: `defaultShellLabels` moved to `shell/labels.ts`.** In the skill
  `app-shell.tsx` (server component) imports `defaultShellLabels` from `app-sidebar.tsx` (`'use client'`). A plain
  value exported from a client module reaches a server component as a client reference, so `labels.themes`
  was undefined and the profile menu crashed on render ("Cannot read properties of undefined (reading
  'dark')"). The labels now live in a module without `'use client'`. Should go back into the skill.
- **React compiler lint fixes in copied code.** `eslint-config-next` 16 rejects `setState` inside effects and
  `Math.random()` during render. `useIsMobile` now uses `useSyncExternalStore`; the topbar's "⋯" menu derives
  "open" from the route where it was opened (no closing effects); the sidebar skeleton width comes from
  `useId`. Same behaviour.
- **Shell texts in English.** The package defaults were pt-BR; the repo rule is English everywhere, so the
  defaults (`Collapse menu`, `Theme`, `Sign out`, `Breadcrumb`, `More actions`...) and every comment are English.
- **A "Support points" list page was added (`/support-points`).** The skill's detail pattern needs a parent:
  the breadcrumb "Support points / North Base", the back button on phones and the active nav item by prefix.
  The overview keeps its support points table; the new page reuses the same component. No API change.
- **Loading, error and empty states (asked by Pedro; the skill does not prescribe them).** `(shell)/loading.tsx`
  (skeleton inside the shell), `(shell)/error.tsx` (title in the navbar via `<PageBar>`, "Try again" as the
  navbar action), root `error.tsx` (outside the shell, for when the shell layout itself fails: API down) and
  `components/empty-state.tsx` used by every table.
- **Login, setup and not-found stay outside `(shell)`** on a shared `AuthFrame` (logo + centered card), each with
  its own `<h1>`. Login stays email + password: the skill's Google + email-code login and the staff/user split
  (`StaffUser`, `/sem-acesso`, permissions filter) are API work, out of scope here (see
  `2026-12-18-first-admin-setup.md`). With one role, `nav.ts` has nothing to filter.
- **Tokens keep the OTT palette.** `tokens.ts` uses the colors the admin and mobile already had (indigo primary on
  blue-black), extended to the skill's semantic set and checked by the AA contrast test (light `success` darkened
  from `#15803D` to `#137A3A` to pass on `success-soft`).
- **Fonts: Instrument Sans (body) and Bricolage Grotesque (headings), both SIL OFL 1.1.** Latin variable woff2
  taken from the Fontsource npm packages, committed in `packages/ui/assets/fonts/` with their licenses. The skill
  forbids `next/font/google` and the default families (Inter, Geist, Roboto).
- **No-loose-colors test skips `apps/mobile`.** The mobile app still has its own
  `apps/mobile/src/theme/tokens.ts` (same values). Moving it to `@repo/brand/tailwind-preset` is mobile work for
  its own PR; then the skip goes away.
- **Not done in this PR (skill items outside the admin layout):** `/dev/components` catalog (P2), the `m.`
  subdomain and its nginx redirect (no mobile web version yet), a real logo SVG (a placeholder clock mark in
  `currentColor` is used).
- **Dev only: Next's dev indicator moved to bottom-right** so it does not cover the profile footer.
- **Docker:** the `source` stage also builds `@repo/brand` (the admin reads `colors` from its `dist/` for
  `theme-color`); `@repo/ui` is consumed as source through `transpilePackages`.
