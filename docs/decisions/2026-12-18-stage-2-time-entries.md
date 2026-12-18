# Decisions — Stage 2 (time entries)

## 2026-12-18 — Spec and plan for punches, devices and sync

Spec: `docs/superpowers/specs/2026-12-18-stage-2-time-entries-design.md`. Plan:
`docs/superpowers/plans/2026-12-18-stage-2-time-entries.md`. Base: deploy-kit 1.10.0 (`react-native-mobile-app`
offline queue, `spa-app-shell`, `nextjs-server-action-form`, `nestjs-api-baseline`).

- **The phone's queue and upload history live in expo-sqlite (Pedro).** `time_entries` and `sync_batches` in
  `ott.db`; MMKV keeps app state, configuration and the employee list; SecureStore keeps the device token. Replaces,
  for these two tables only, the deploy-kit default of an MMKV queue and the CLAUDE.md rule "persistence only in MMKV"
  (updated in the same PR).
- **Every open decision of the spec follows the recommendation (Pedro: "pode seguir recomendado do início ao
  fim").** Alternatives stay in spec §12, and their impact is in §13:
  - D1: the code is unique per company, not globally.
  - D2: a deactivated employee frees their code (partial unique index on active employees).
  - D3: an employee can punch at any support point of the company; the phone downloads every active employee.
  - D4: plain punch; in/out is worked out later in reports.
  - D5: the admin types the code; the form pre-fills the lowest free one.
  - D6: devices are registered in the admin and paired with a one-time 8-character code (15 min); the admin login
    leaves the phone.
  - D7: after a punch the phone shows the name and time for 4 s, with Undo.
  - D8: an unknown code is refused on the phone; if online, the employee list refreshes.
  - D9: the same employee within 60 s is ignored and the first time is shown.
  - D10: sync 10 s after a punch, on foreground, every 5 min while open, on "Sync now"; backoff up to 15 min;
    no background task in this stage.
  - D11: entries are read-only in the admin in this stage.
  - D12: the phone time is stored as reported; suspicious clocks are flagged, never corrected or refused.
  - D13: a revoked phone keeps its pending entries; they upload after it is paired again.
  - D14: support points are deactivated, never deleted.
  - D15: entries are shown in the support point's time zone (default America/Sao_Paulo).
- **Client ids are final, not temporary.** The API stores entries under the UUID the phone made, so no id mapping
  exists. Entry id and batch id are the two idempotency keys.
- **The upload is attributed to the token's device, and the device of the punch travels in the body.** This lets a
  re-paired phone upload what it recorded before, while a revoked token can never upload (spec §7.7).
- **One migration, written by one track.** Track 0 owns the schema and the contract; the API, admin and mobile
  tracks run in parallel on disjoint paths (plan, "Parallel work and file ownership").
- **Mobile repository tests use Node's built-in `node:sqlite` behind a `SqlDatabase` port.** Checked: it loads in the
  Jest `logic` project on Node 22.23. No new dev dependency; root `engines.node` becomes `>=22.13`.
- **Stage-1 `POST /devices` stays until the pairing build is everywhere**; a later PR removes it (expand/contract).
