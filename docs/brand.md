# Brand: Offline Time Tracking

Tokens live in `packages/brand/src/tokens.ts` (single source). `theme.css` is generated from it
(`pnpm --filter @repo/brand gen:css`) and a test fails when it is stale. The mobile app still has its own
`apps/mobile/src/theme/tokens.ts` with the same values; moving it to `@repo/brand/tailwind-preset` is a
separate change (docs/decisions/2026-12-18-admin-layout.md).

## 1. Concept

A tool for supervisors who check who worked where, often from a phone in the field and a laptop at the office.
Three words guide every visual decision: **plain, dense, calm**.

- Plain: one primary button per screen, no ornament, state always said in words.
- Dense: tables and numbers first; full-width content, no decorative cards.
- Calm: dark by default, one accent color reserved for actions, red only for errors.

## 2. Logo

No final logo yet. The admin uses a monochrome clock mark drawn with `currentColor`
(`apps/admin/src/components/logo.tsx`). When the brand gets a real SVG, it goes to `packages/brand/src/` and the
app icons are generated from it (skill `store-assets`).

## 3. Colors

| Token                      | Light                 | Dark                  | Use                                          |
| -------------------------- | --------------------- | --------------------- | -------------------------------------------- |
| `bg`                       | `#F7F8FC`             | `#0B0F19`             | page background                              |
| `surface`                  | `#FFFFFF`             | `#121828`             | cards, panels, inputs, sidebar               |
| `surface-raised`           | `#FFFFFF`             | `#1A2136`             | menus, dialogs, popovers                     |
| `subtle`                   | `#EEF0F8`             | `#20283F`             | hover, active nav item, skeleton             |
| `border` / `border-strong` | `#D9DDEA` / `#858CA3` | `#232B41` / `#6B7590` | hairlines / input borders                    |
| `text` / `text-muted`      | `#0F1320` / `#5B6275` | `#F3F4F6` / `#9CA3AF` | text / secondary text                        |
| `primary` / `on-primary`   | `#5B63D3` / `#FFFFFF` | `#7C87F7` / `#0B0F19` | primary button fill and its text             |
| `primary-ink`              | `#454DB8`             | `#A5ADFA`             | the brand color as text (links, active icon) |
| `success` / `success-soft` | `#137A3A` / `#E3F5E9` | `#4ADE80` / `#0F2A1C` | "Active", synced                             |
| `warning` / `warning-soft` | `#8A5A00` / `#FFF1D6` | `#FBBF24` / `#2E2410` | needs attention                              |
| `danger` / `danger-soft`   | `#C62828` / `#FDE4E4` | `#F87171` / `#3A1619` | errors and destructive actions only          |
| `info` / `info-soft`       | `#0B6E80` / `#DDF4F8` | `#38BDF8` / `#0C2533` | neutral notices                              |

### Color rules

1. Screens use semantic tokens, never a raw palette. `packages/ui/src/no-loose-colors.test.ts` fails on hex,
   `rgb()`/`oklch()` and `bg-blue-500`-style classes outside `packages/brand`.
2. **Accent only on actions** (primary button, link, active item, focus).
3. **Red only for errors and destruction.**
4. **One primary per screen**, in the navbar on the right. Everything else is `outline` or `ghost`.
5. **State = color + text** ("Active", "Inactive", "Never"), never a colored dot alone.
6. Dark is the default everywhere; the profile menu offers Dark, Light, System, in that order.

### Contrast checked (WCAG AA)

Output of `pnpm --filter @repo/brand contrast`. Text ≥ 4.5:1, non-text ≥ 3:1, both schemes.

| Use                                 | Scheme | Colors                 | Contrast | AA            |
| ----------------------------------- | ------ | ---------------------- | -------- | ------------- |
| Text on background                  | light  | `#0F1320` on `#F7F8FC` | 17.4:1   | ok (min. 4.5) |
| Text on surface                     | light  | `#0F1320` on `#FFFFFF` | 18.5:1   | ok (min. 4.5) |
| Text on raised surface              | light  | `#0F1320` on `#FFFFFF` | 18.5:1   | ok (min. 4.5) |
| Muted text on background            | light  | `#5B6275` on `#F7F8FC` | 5.7:1    | ok (min. 4.5) |
| Muted text on surface               | light  | `#5B6275` on `#FFFFFF` | 6.1:1    | ok (min. 4.5) |
| Muted text on subtle                | light  | `#5B6275` on `#EEF0F8` | 5.4:1    | ok (min. 4.5) |
| Primary button text                 | light  | `#FFFFFF` on `#5B63D3` | 5.0:1    | ok (min. 4.5) |
| Primary button text (hover)         | light  | `#FFFFFF` on `#4A52C0` | 6.4:1    | ok (min. 4.5) |
| Link on background                  | light  | `#454DB8` on `#F7F8FC` | 6.6:1    | ok (min. 4.5) |
| Link on surface                     | light  | `#454DB8` on `#FFFFFF` | 7.0:1    | ok (min. 4.5) |
| Brand text on primary-soft          | light  | `#454DB8` on `#ECEEFC` | 6.1:1    | ok (min. 4.5) |
| Success on surface                  | light  | `#137A3A` on `#FFFFFF` | 5.4:1    | ok (min. 4.5) |
| Success on success-soft             | light  | `#137A3A` on `#E3F5E9` | 4.8:1    | ok (min. 4.5) |
| Warning on surface                  | light  | `#8A5A00` on `#FFFFFF` | 5.9:1    | ok (min. 4.5) |
| Warning on warning-soft             | light  | `#8A5A00` on `#FFF1D6` | 5.3:1    | ok (min. 4.5) |
| Error on surface                    | light  | `#C62828` on `#FFFFFF` | 5.6:1    | ok (min. 4.5) |
| Error on danger-soft                | light  | `#C62828` on `#FDE4E4` | 4.7:1    | ok (min. 4.5) |
| Destructive button text             | light  | `#FFFFFF` on `#C62828` | 5.6:1    | ok (min. 4.5) |
| Info on surface                     | light  | `#0B6E80` on `#FFFFFF` | 5.9:1    | ok (min. 4.5) |
| Info on info-soft                   | light  | `#0B6E80` on `#DDF4F8` | 5.2:1    | ok (min. 4.5) |
| Input border on surface (non-text)  | light  | `#858CA3` on `#FFFFFF` | 3.3:1    | ok (min. 3)   |
| Focus ring on background (non-text) | light  | `#5B63D3` on `#F7F8FC` | 4.7:1    | ok (min. 3)   |
| Focus ring on surface (non-text)    | light  | `#5B63D3` on `#FFFFFF` | 5.0:1    | ok (min. 3)   |
| Text on background                  | dark   | `#F3F4F6` on `#0B0F19` | 17.4:1   | ok (min. 4.5) |
| Text on surface                     | dark   | `#F3F4F6` on `#121828` | 16.1:1   | ok (min. 4.5) |
| Text on raised surface              | dark   | `#F3F4F6` on `#1A2136` | 14.5:1   | ok (min. 4.5) |
| Muted text on background            | dark   | `#9CA3AF` on `#0B0F19` | 7.5:1    | ok (min. 4.5) |
| Muted text on surface               | dark   | `#9CA3AF` on `#121828` | 7.0:1    | ok (min. 4.5) |
| Muted text on subtle                | dark   | `#9CA3AF` on `#20283F` | 5.8:1    | ok (min. 4.5) |
| Primary button text                 | dark   | `#0B0F19` on `#7C87F7` | 6.1:1    | ok (min. 4.5) |
| Primary button text (hover)         | dark   | `#0B0F19` on `#959EF9` | 7.8:1    | ok (min. 4.5) |
| Link on background                  | dark   | `#A5ADFA` on `#0B0F19` | 9.1:1    | ok (min. 4.5) |
| Link on surface                     | dark   | `#A5ADFA` on `#121828` | 8.4:1    | ok (min. 4.5) |
| Brand text on primary-soft          | dark   | `#A5ADFA` on `#1C2245` | 7.3:1    | ok (min. 4.5) |
| Success on surface                  | dark   | `#4ADE80` on `#121828` | 10.2:1   | ok (min. 4.5) |
| Success on success-soft             | dark   | `#4ADE80` on `#0F2A1C` | 8.8:1    | ok (min. 4.5) |
| Warning on surface                  | dark   | `#FBBF24` on `#121828` | 10.6:1   | ok (min. 4.5) |
| Warning on warning-soft             | dark   | `#FBBF24` on `#2E2410` | 9.1:1    | ok (min. 4.5) |
| Error on surface                    | dark   | `#F87171` on `#121828` | 6.4:1    | ok (min. 4.5) |
| Error on danger-soft                | dark   | `#F87171` on `#3A1619` | 5.8:1    | ok (min. 4.5) |
| Destructive button text             | dark   | `#0B0F19` on `#F87171` | 6.9:1    | ok (min. 4.5) |
| Info on surface                     | dark   | `#38BDF8` on `#121828` | 8.3:1    | ok (min. 4.5) |
| Info on info-soft                   | dark   | `#38BDF8` on `#0C2533` | 7.4:1    | ok (min. 4.5) |
| Input border on surface (non-text)  | dark   | `#6B7590` on `#121828` | 3.9:1    | ok (min. 3)   |
| Focus ring on background (non-text) | dark   | `#7C87F7` on `#0B0F19` | 6.1:1    | ok (min. 3)   |
| Focus ring on surface (non-text)    | dark   | `#7C87F7` on `#121828` | 5.6:1    | ok (min. 3)   |

## 4. Typography

| Role    | Font                      | Weights | Where                         |
| ------- | ------------------------- | ------- | ----------------------------- |
| Heading | Bricolage Grotesque (OFL) | 500–700 | `h1`–`h3`, big numbers        |
| Body    | Instrument Sans (OFL)     | 400–700 | everything else               |
| Mono    | system stack              | 400     | registrations, documents, IDs |

- Web: `next/font/local` in `@repo/ui/fonts`, latin-subset variable woff2 files committed in
  `packages/ui/assets/fonts/` (licenses next to them). Never `next/font/google`.
- Numbers in tables: `tabular-nums`.

## 5. Shape

Radii `sm` 4, `md` 6, `lg` 8, `xl` 12. **No shadows**: depth comes from a hairline `border` and
`surface-raised`. Base spacing 4. Touch targets 44 px on phones. Lucide icons, `currentColor`. No motion
with `prefers-reduced-motion`.

## 6. Voice

English UI. Buttons are verb + object ("Create admin", never "OK"). Page titles are nouns ("Support points").
Empty states say what to do next. Errors say how to fix them, in one line. No emoji.

## 7. In code

- Web theme: `@repo/brand/theme.css` + `@repo/ui/styles.css` in each app's `globals.css`.
- Classes: `bg-background text-foreground`, `bg-card`, `bg-primary text-primary-foreground`,
  `text-primary-ink`, `text-muted-foreground`, `border-border`, `border-input`, `ring-ring`,
  `text-danger bg-danger-soft`, `text-success bg-success-soft`.
- Components: `@repo/ui/components/<name>` (shadcn, ported). Panel layout: `@repo/ui/shell`.
