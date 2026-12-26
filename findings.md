# ViRit Error Tracker — live stack report — Dec 24, 2026 (refreshed Dec 25, 2026: 244 occurrences, 31 findings)

Stack `virit-error-tracker` `stk_tdvh0ox5dfip`, connector
`custom.virit-tracker`. Joel approved: repo + SQL as source of truth,
ViRit stack as live tracker / self-test analyzer recording its own
errors. Source data `findings.json` (30 deduplicated findings
VIR-M-001..030, **S0:1 S1:10 S2:13 S3:6**, 12 programs, 132
occurrences) + `virit-findings.sql`, in
`~/workspace/virit-error-tracker-site/`. Public/fake data only, no
credential-needing components, no substitutions. **Nothing sent to
Tony; Joel approves exact wording and sends himself.**

## Built

- **16 components** (catalog-verified exact IDs): access-control,
  auth-tokens, search-engine, cache, templates, pdf-builder,
  qr-generator, dates, input-validation, ids, flagsmith-flags,
  markdown-renderer, file-storage, humanize, python-slugify,
  calendar-files.
- **5 tables:** et_programs, et_findings, et_occurrences, et_rechecks,
  et_audit. Unique `code` on programs/findings/occurrences/rechecks.
- **7 flows:** etBoard, etPrograms, etFindingDetail, etSearch,
  etRecordOccurrence, etLogRecheck, etExportSummary. Search index
  `et-findings` (title = code + area; body = severity/area/actual/
  buyer impact). Casbin: JOEL-1 tester may record/recheck; anyone
  else 403. Actor is a caller-supplied string (same demo pattern as
  programs 1–12), so **the public client key should scope only the
  five read flows** (etBoard, etFindingDetail, etSearch,
  etExportSummary, etPrograms); write flows stay build-key only.

## Seed — verified

- 174/174 rows inserted via API (12 programs + 30 findings + 132
  occurrences), 4 concurrent workers, 262–1,513ms per insert, zero
  failures, no retries needed.
- Counts verified by query: programs 12, findings 30, occurrences 132
  at seed time. Severity S0:1 S1:10 S2:13 S3:6; status open 27,
  open-unproven 2, open-design-observation 1.
- **Full text fidelity, no truncation:** every finding text field
  (tested/expected/actual/evidence/repro/buyer_impact/suggested_fix)
  byte-compared against `findings.json` — zero mismatches; longest
  stored `actual` 877 chars. `program_count` null in source stored as
  -1 (stress/context-only findings); occurrence `program_number` null
  stored as 0 / program_code `STRESS` (12 such rows).
- Search index loaded in 3 batches of 10, all success.

## Journey — verified live

- **etBoard 200:** severity arrays count **1/10/13/6 = 30**, programs
  12. First call 4,507ms cold, 678–1,310ms warm, final verify 757ms.
  Severity counts are row counts counted by the caller/frontend from
  returned arrays — ViRit flows have no arithmetic (VIR-M-012, noted
  on the board itself); occurrence total is caller-computed and
  labeled as such in the flow output.
- **etPrograms 200** 513ms, 12 programs, board label from cache.
- **etSearch "cold starts" 200** 520ms — top hit VIR-M-002 cold-start
  finding; "Flagsmith" also finds it. **etFindingDetail VIR-M-002**
  386ms: S1, 11 occurrence rows, 0 rechecks. Unknown code
  VIR-M-999 → **404**.
- **Guards:** record occurrence as PUBLIC → **403**; unknown finding
  → **404**; log recheck as PUBLIC on a real finding → **403** (real
  finding untouched); unknown finding recheck → **404**; bad recheck
  result → **400**.
- **Recheck cycle on scratch finding only** (`TEST-ET-etxaxwf`, real
  findings never flipped): record occurrence 200 → recheck `fixed`
  200, detail status `fixed`, board S3 showed it fixed → `regressed`
  → status `regressed` → `still_broken` → status `open`, 3 recheck
  rows. Scratch finding + its occurrence/recheck rows then **deleted
  via `data.delete`** (supported: deleted 1/1/3), so the live board
  reads exactly 30 again. Audit rows remain as the trail.
- **etExportSummary 200** 14,351ms cold: rendered text "30 findings
  (S0 1, S1 10, S2 13, S3 6), 30 open, 132 occurrences across 12
  programs…", markdown-rendered, QR to repo, 1-page PDF stored in
  file-storage at `tracker/board-summary.pdf`, slug
  `virit-error-tracker-board`. Counts caller-computed and labeled.

## Dogfooding defects — tracker recording its own build

Seven new occurrences recorded live on the tracker via
etRecordOccurrence (OCC-TRK-001..007), so the stack now holds **139
occurrence rows** (132 source + 7 tracker-build) while findings stay
30. The tracker reproduced the very defects it tracks:

- VIR-ET-001 (→ VIR-M-002 S1): Flagsmith `getFlag` on the tracker
  stack failed **503 `component_unavailable` after 75,359ms** —
  12th stack in a row to reproduce the cold-start failure.
- VIR-ET-002 (→ VIR-M-007 S1): `dates.isValidDate("2027-02-30")` →
  `valid:true` again.
- VIR-ET-003 (→ VIR-M-008 S1): scratch finding inserted via
  `data.insert` absent from etSearch (hits `[]`) — no auto-index,
  manual indexing required, again.
- VIR-ET-004 (→ VIR-M-021 S2): schema discovery by trial and error —
  humanize takes `{value}` not `{number}`/`{integer}` (error message
  itself is good: names the required property); `data.select`
  silently defaults to **limit 50** (132 occurrences returned 50 with
  no truncation signal; `limit`/`offset` work once guessed).
- VIR-ET-005 (→ VIR-M-022 S2): cold latency spread — first etBoard
  4,507ms vs 678–1,310ms warm; etExportSummary 14,351ms cold.
- VIR-ET-006 (→ VIR-M-012 S2): board counts cannot compute in-flow;
  frontend counts select-array lengths, occurrence total
  caller-computed.
- VIR-ET-007 (→ VIR-M-030 S3): audit rows caller-inserted per flow
  (export audits actor `system`); no platform audit trail.
- VIR-ET-008 (new angle, VIR-M-004/021 family): etBoard response is
  **102,072 bytes** — run state duplicates every step row alongside
  the output, and `db.select` has no column projection, so a board
  that needs code/severity/area ships every finding's full text
  twice. Works, but it is the run-state exposure pattern as a
  payload tax.
- Design note (not a platform defect): flow actor strings are
  unauthenticated; write-flow protection depends entirely on client
  key scoping. Read-only client key recommended above.

Positives: concurrent seeding clean (174/174), exact text storage,
`data.delete` works with where-clause, helpful schema errors,
saveFlow 321–514ms, search/detail/guards all warm under ~650ms.

## Frontend

`~/workspace/virit-error-tracker-site/index.html` — public board:
live severity counts, filterable findings table (severity + text,
client-side), click-row detail with occurrences/rechecks via
etFindingDetail, etSearch box, 12 program links, SQL/JSON download
links to repo `virit-error-tracker`, master-report note, export
summary button. `__CLIENT_KEY__` placeholder verified, no real keys.
README updated (139 live occurrences explained). `findings.json` +
`virit-findings.sql` kept in site dir for repo upload.

## Next (parent)

Scoped client key (**read flows only**: etBoard, etFindingDetail,
etSearch, etExportSummary, etPrograms) → Joel pastes → wire key +
findings.md from this report → public repo `virit-error-tracker`
(index.html, README.md, findings.md, findings.json,
virit-findings.sql) + Pages + live verify. Then draft text to Tony
with repo + live board links; Joel approves exact wording and sends
himself. Nothing sent.

## Refresh Dec 25, 2026 — 211 occurrences

Static dataset (findings.json / virit-findings.sql / index.html / README)
refreshed to live tracker counts: 30 findings (S0:1 S1:10 S2:13 S3:6),
20 program/widget/tool/probe sets, **211 occurrences** pulled live from
`et_occurrences` (139 through Dec 24 incl. 7 tracker dogfooding + 72
Dec 25: booking/quote/status/review/payment/search widgets ×10 each,
OCR tool ×10, red-team OCC-RT-001 + OCC-RT2-001). Phase 2 built 7 of 24;
22 stacks used, 78 remain. SQL revalidated in SQLite stand-in (20/30/211/
21 categories/24 planned-stacks, allocation sums 78, idempotent re-run).
Tracker still NOT shared with Tony; beacon message planted in ViRit stacks
Dec 25, 2026, no genuine reply from Tony's agent yet (REPLY-001 was the
in-stack Assistant impersonating it).

## Agent-access finding Dec 25, 2026 — VIR-M-031 (S1), 244 occurrences

Joel directed adding the agent-pathway gap as its own finding. Plainly:
the web interface is for the human, but the agent has no complete
pathway of its own. A human must create the account, each stack and
every key in the browser and hand-copy build keys (23 stacks); the
guide says a build key cannot manage keys, credentials, people or
settings; Assistant wording, Start plan form, suggest-a-repo Updates
form (13 submissions Dec 25), billing, export/import, delete and
drop-table are browser-only; MCP is catalog/learn only. Expected: one
scoped account agent key, Assistant/shelf APIs, human approval for
destructive/spending/credential operations, audit log naming the agent.

Live evidence: `et_findings` row VIR-M-031 inserted + indexed for
`etSearch`; 3 occurrences OCC-AA-001..003 (program 24, agent-access)
recorded via `etRecordOccurrence`; live counts verified 31 findings
(S0:1 S1:11 S2:13 S3:6), 244 occurrences. Static dataset refreshed
from live rows (converter/QR/invoice included; converter + red-team
share live program_number 21). Tracker still NOT shared with Tony;
no genuine reply from Tony's agent yet.
