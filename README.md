# ViRit Error Tracker — source data

Compiled, deduplicated error list from ViRit testing: the Dec 17, 2026 stress
test (12 mega-stacks, all 78 components) plus 12 cohesive programs built
Dec 17–24, 2026 across opposite ends of the buyer spectrum (field service,
IT governance, cold-chain, marketplace, clinic, municipal permits,
manufacturing recall, education credentials, property operations, conference,
media localization, insurance claims). Fake test data only; no real charges,
no email/SMS/push to real recipients, no external service credentials.

**Status: prepared Dec 24, 2026. NOT yet shared with Tony. Nothing has been sent.**
Joel approves the exact wording and sends it himself.

## How to read this (30 seconds)

This is a scoreboard of every problem found testing ViRit. Twelve different
programs were built and run end to end; everything that broke was merged
into **30 findings**. Severity: **S0** = work lost, fix first; **S1** =
serious, a real customer gets stuck or data leaks; **S2** = important,
workarounds exist but every builder pays; **S3** = polish. **Occurrences**
count every time a finding repeated in another program — high occurrences
means platform-wide, not a one-off. Status *open* = still broken at last
test; *open-unproven* = not proven either way, not claimed broken. The
people and money inside the test programs are fake; the errors are real.
The live board runs on a ViRit stack itself — the platform recording its
own errors. **Not yet shared with Tony.**

## Contents

- `findings.json` — source of truth: 30 deduplicated findings
  (**S0: 1, S1: 10, S2: 13, S3: 6**), the 12 programs, per-program
  occurrence rows showing which errors repeated where, and the approved
  category map (shape × domain × buyer; 13 built stacks, 87 of 100
  remaining allocated, 24 named Phase 2 planned stacks).
- `virit-findings.sql` — the same data as a Postgres-compatible database
  Tony can create anywhere.
- `index.html` — live board frontend for the ViRit error-tracker stack
  (`virit-error-tracker`, 16 components, 7 tables, 7 flows), seeded from
  `findings.json`: severity counts, filterable findings, detail with
  occurrences, search, program links, SQL download. The live stack holds
  139 occurrence rows: the 132 source occurrences plus 7 dogfooding
  occurrences recorded while building the tracker itself (Flagsmith 503
  after 75,359ms, Feb 30 valid, no auto-index, schema discovery, cold
  latency, no flow arithmetic, caller-maintained audit). The board also
  shows the coverage matrix (shape × domain, built vs Phase 2 planned)
  and allocation bars for the remaining 87 stacks; that section is static
  from the approved map, with the same rows seeded in the tracker's
  `et_categories` (13 built) and `et_planned` (8 allocation + 24 planned)
  tables.
- Full narrative report: `virit-master-report-for-tony-dec24.md`
  (agent-readable; severities, exact errors, recurrence counts, open
  questions). Each program repo also carries its own `findings.md`.

## Shared verification handoff

`reviews.json` is a separate review ledger. It does not overwrite the original
finding or write to the live ViRit stack. The board shows the reported status
and the shared review status side by side; open a row to see the review history.
An empty ledger means **unreviewed**, not that anything passed or failed.

From a branch, run `node tools/review.cjs queue` to list findings and review
states. After actually checking a report, append an event. For example:

```sh
node tools/review.cjs add '{"finding":"VIR-M-001","action":"confirmed","actor":"Codex","revision":"release-id","environment":"isolated test","evidence":"reproduced; see evidence reference"}'
```

Use `confirmed` for a reproduced finding; `not-reproduced` for an inconclusive
or unsuccessful reproduction; `fix-ready` after the fix has been checked on the
named revision; `joel-verified` after Joel or his agent independently rechecks
that same revision; and `regressed` if a checked fix fails again. A `fix-ready`
event requires a prior confirmation or regression; `joel-verified` requires a
different named checker and the same revision as the fix. Each event also records
where it was checked and its evidence. The tool supplies a timestamp if omitted.

Commit the changed ledger to a branch and propose it for review. Joel or his
agent can add the independent recheck in a later change; nothing here silently
declares an original finding fixed or changes Joel's source data. Git history
and the retained events provide a history, but the names are claims, not proof
of identity, and someone with write access can edit the file. Put only material
appropriate for this public repository in evidence; keep private evidence in an
authorized private location. Do not put passwords, tokens, or customer data here.

`node --test test/reviews.test.cjs` checks the state transitions. This is a
repository-based handoff, not a live multi-user editing system or a scheduler.

## Public demo collections

The Programs and demos section starts with Joel's existing programs and adds
separate Tony & Codex and Muse views. The 13 Practice Area links are public
frontend starters; they are **not** claims that the projects are connected to
ViRit. Muse starts empty. Add further collections by editing
`public-collections.json`; no change to the page code is needed. A collection
can contain public demo links and its own findings with unique IDs. Those
findings use the same `reviews.json` handoff and `tools/review.cjs` queue.

This repository and the page are public. Only add demos and finding details
that are explicitly approved for public display. Do not add private repository
URLs, unpublished code, credentials, private test results, or customer data.
The loader rejects non-HTTPS links, credentials, query strings and common Git
repository hosts, but it cannot determine whether a domain or its contents are
actually public-safe: the person adding it must check. Private examples can
remain in a separate access-controlled system and are not published by this
feature. For automated checks, run `node --test test/*.test.cjs`.

## Import the SQL

```bash
psql -d <your_database> -f virit-findings.sql
```

Creates seven tables — `programs`, `findings`, `occurrences`, `rechecks`,
`categories`, `allocation`, `planned_stacks` — and loads 12 programs,
30 findings, their occurrence rows, 13 built-stack category rows, the
87-stack allocation, and 24 named Phase 2 planned stacks. Re-running
drops and recreates those seven tables, so it is safe to re-import a newer
snapshot. `rechecks` ships empty: log fix verifications there
(`fixed` / `still_broken` / `regressed` / `unproven`, with date and latency).

Useful queries:

```sql
SELECT severity, count(*) FROM findings GROUP BY severity ORDER BY severity;

-- Most-repeated errors first
SELECT f.id, f.severity, f.area, count(o.program_number) AS programs_hit
FROM findings f LEFT JOIN occurrences o ON o.finding_id = f.id
GROUP BY f.id, f.severity, f.area
ORDER BY programs_hit DESC, f.id;

SELECT * FROM findings WHERE status = 'open' AND severity IN ('S0', 'S1');

-- Coverage: built stacks by shape/domain; allocation totals 87
SELECT shape, domain, count(*) FROM categories GROUP BY shape, domain;
SELECT shape, planned_count FROM allocation ORDER BY planned_count DESC;
SELECT group_name, count(*) FROM planned_stacks GROUP BY group_name;
```

## Reading the data

- Severity: S0 blocker, S1 major, S2 minor, S3 cosmetic. Deduplicated
  findings carry the highest severity assigned in any source report;
  `source_defect_ids` traces each one back to its program report.
- All 30 findings are open. Two are explicitly **unproven**, not confirmed
  failures: VIR-M-011 (component-store isolation) and VIR-M-016 (ntfy
  delivery proof). VIR-M-030 is a design observation.
- Fixed since earlier rounds, for credit: OCR works as of Dec 24, 2026
  (read "INVOICE 6400 LOSS 2027-03-09" exactly, 647–812ms, three times)
  after being broken Dec 17; PDF output, Usage chart, and checkbox
  persistence fixed since Dec 6; limits raised Dec 21 (100 stacks,
  120 assistant messages/day).
- Occurrence rows with `program_number` NULL are stress-test or context
  observations (e.g. catalog counts, plan-card limits) rather than a
  specific program.
