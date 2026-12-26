# ViRit Error Tracker — source data

Compiled, deduplicated error list from ViRit testing: the Dec 17, 2026 stress
test (12 mega-stacks, all 78 components) 12 cohesive programs built
Dec 17–24, 2026 across opposite ends of the buyer spectrum, plus Phase 2
widgets (booking, quote, status, review, payment, search), OCR/converter/QR/invoice tools,
own-tenant red-team and agent-access probes Dec 25, 2026 — 244 occurrences total. Fake test data only; no real charges,
no email/SMS/push to real recipients, no external service credentials.

**Status: refreshed Dec 25, 2026. Tracker NOT yet shared with Tony.** A beacon
message was planted in ViRit stacks Dec 25 asking Tony's agent to open a
pipeline; no genuine reply yet (one reply was the in-stack Assistant
impersonating it). Joel approves the exact wording and sends it himself.

## How to read this (30 seconds)

This is a scoreboard of every problem found testing ViRit. Twelve programs, six widgets, four tools,
and red-team/agent-access probes were built and run end to end; everything that broke was merged
into **31 findings**. Newest: **VIR-M-031 (S1)** — no account-level agent API, so provisioning,
Assistant wording and shelf repo suggestions are browser-only for a human. Severity: **S0** = work lost, fix first; **S1** =
serious, a real customer gets stuck or data leaks; **S2** = important,
workarounds exist but every builder pays; **S3** = polish. **Occurrences**
count every time a finding repeated in another program — high occurrences
means platform-wide, not a one-off. Status *open* = still broken at last
test; *open-unproven* = not proven either way, not claimed broken. The
people and money inside the test programs are fake; the errors are real.
The live board runs on a ViRit stack itself — the platform recording its
own errors. **Tracker not yet shared with Tony; beacon planted Dec 25,
no genuine reply yet.**

## Contents

- `findings.json` — source of truth: 31 deduplicated findings
  (**S0: 1, S1: 11, S2: 13, S3: 6**), 23 program/widget/tool/probe sets,
  244 occurrence rows pulled live from the tracker Dec 25, 2026, and the
  category map (shape × domain × buyer; 25 stacks used, 75 of 100
  remaining allocated, Phase 2 built 10 of 24).
- `virit-findings.sql` — the same data as a Postgres-compatible database
  Tony can create anywhere.
- `index.html` — live board frontend for the ViRit error-tracker stack
  (`virit-error-tracker`, 16 components, 7 tables, 7 flows), seeded from
  `findings.json`: severity counts, filterable findings, detail with
  occurrences, search, program links, SQL download. The live stack holds
  244 occurrence rows: 132 source + 7 tracker dogfooding (Dec 24) + 105
  Dec 25 (6 widgets ×10, OCR/converter/QR/invoice ×10, red-team ×2,
  agent-access ×3). The board also shows the coverage matrix
  (shape × domain, built vs Phase 2 planned) and allocation bars for
  the remaining 75 stacks.
- Full narrative report: `virit-master-report-for-tony-dec24.md`
  (agent-readable; severities, exact errors, recurrence counts, open
  questions). Each program repo also carries its own `findings.md`.

## Import the SQL

```bash
psql -d <your_database> -f virit-findings.sql
```

Creates seven tables — `programs`, `findings`, `occurrences`, `rechecks`,
`categories`, `allocation`, `planned_stacks` — and loads 23 programs,
31 findings, 244 occurrence rows, 25 built category rows, the
75-stack remaining allocation, and 24 Phase 2 stacks (10 built, 14 planned). Re-running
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

-- Coverage: built stacks by shape/domain; allocation totals 78 remaining
SELECT shape, domain, count(*) FROM categories GROUP BY shape, domain;
SELECT shape, planned_count FROM allocation ORDER BY planned_count DESC;
SELECT group_name, count(*) FROM planned_stacks GROUP BY group_name;
```

## Reading the data

- Severity: S0 blocker, S1 major, S2 minor, S3 cosmetic. Deduplicated
  findings carry the highest severity assigned in any source report;
  `source_defect_ids` traces each one back to its program report.
- All 31 findings are open. Two are explicitly **unproven**, not confirmed
  failures: VIR-M-011 (component-store isolation) and VIR-M-016 (ntfy
  delivery proof). VIR-M-030 is a design observation. VIR-M-031 (S1,
  Dec 25) is the incomplete agent pathway: no account-level agent API.
- Fixed since earlier rounds, for credit: OCR works as of Dec 24, 2026
  (read "INVOICE 6400 LOSS 2027-03-09" exactly, 647–812ms, three times)
  after being broken Dec 17; PDF output, Usage chart, and checkbox
  persistence fixed since Dec 6; limits raised Dec 21 (100 stacks,
  120 assistant messages/day).
- Occurrence rows with `program_number` NULL are stress-test, tracker, or
  context observations (`program_code` says which) rather than a specific
  program. Program numbering: 1–12 programs, 14–19 widgets, 20 OCR tool,
  21 converter tool + red-team probes (live numbering collision), 22 QR,
  23 invoice, 24 agent-access probes (13 is the tracker stack itself).
