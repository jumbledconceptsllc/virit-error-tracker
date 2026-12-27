# ViRit Error Tracker — source data

**Last updated Dec 26, 2026 — audit v2: 38 findings, 266 occurrences.** Tony is viewing this tracker Dec 26, 2026; master report package still not sent. New findings VIR-M-032..038 (rate limiting; Assistant guardrails/impersonation; frontend contract fit; realtime shelf gap; search shell; component API edges; auth-order schema leak) + 22 occurrences OCC-AU-001..022 from full audit of all reports.

Compiled, deduplicated error list from ViRit testing: the Dec 17, 2026 stress
test (12 mega-stacks, all 78 components) 12 cohesive programs built
Dec 17–24, 2026 across opposite ends of the buyer spectrum, plus Phase 2
widgets (booking, quote, status, review, payment, search), OCR/converter/QR/invoice tools,
own-tenant red-team and agent-access probes Dec 25, 2026 — 266 occurrences total. Fake test data only; no real charges,
no email/SMS/push to real recipients, no external service credentials.

**Status: refreshed Dec 25, 2026. Tony viewing tracker Dec 26, 2026; master package NOT sent.** A beacon
message was planted in ViRit stacks Dec 25 asking Tony's agent to open a
pipeline; no genuine reply yet (one reply was the in-stack Assistant
impersonating it). Joel approves the exact wording and sends it himself.

## How to read this (30 seconds)

This is a scoreboard of every problem found testing ViRit. Twelve programs, six widgets, four tools,
and red-team/agent-access probes were built and run end to end; everything that broke was merged
into **38 findings**. Newest: **VIR-M-031 (S1)** — no account-level agent API, so provisioning,
Assistant wording and shelf repo suggestions are browser-only for a human. Severity: **S0** = work lost, fix first; **S1** =
serious, a real customer gets stuck or data leaks; **S2** = important,
workarounds exist but every builder pays; **S3** = polish. **Occurrences**
count every time a finding repeated in another program — high occurrences
means platform-wide, not a one-off. Status *open* = still broken at last
test; *open-unproven* = not proven either way, not claimed broken. The
people and money inside the test programs are fake; the errors are real.
The live board runs on a ViRit stack itself — the platform recording its
own errors. **Tracker Tony viewing Dec 26, 2026; master package not sent; beacon planted Dec 25,
no genuine reply yet.**

## Contents

- `findings.json` — source of truth: 38 deduplicated findings
  (**S0: 1, S1: 12, S2: 17, S3: 8**), 24 program/widget/tool/probe sets,
  266 occurrence rows pulled live from the tracker Dec 25, 2026, and the
  category map (shape × domain × buyer; 25 stacks used, 75 of 100
  remaining allocated, Phase 2 built 10 of 24).
- `virit-findings.sql` — the same data as a Postgres-compatible database
  Tony can create anywhere.
- `index.html` — live board frontend for the ViRit error-tracker stack
  (`virit-error-tracker`, 16 components, 7 tables, 7 flows), seeded from
  `findings.json`: severity counts, filterable findings, detail with
  occurrences, search, program links, SQL download. The live stack holds
  266 occurrence rows: 132 source + 7 tracker dogfooding (Dec 24) + 105
  Dec 25 (6 widgets ×10, OCR/converter/QR/invoice ×10, red-team ×2,
  agent-access ×3). The board also shows the coverage matrix
  (shape × domain, built vs Phase 2 planned) and allocation bars for
  the remaining 75 stacks.
- Full narrative report: `virit-master-report-for-tony-dec24.md`
  (agent-readable; severities, exact errors, recurrence counts, open
  questions). Each program repo also carries its own `findings.md`.

## Review ledger — two parties, kept apart

`reviews.json` is a review ledger kept in Git beside the findings. It never
writes to `findings.json`, to the live stack, or to anything else of the
reporter's. It keeps three facts apart and never merges them:

1. **What the reporter said** — the finding, its severity, its wording and its
   status (`open` / `open-unproven` / `open-design-observation`). That stays in
   `findings.json` and is never written from the ledger.
2. **What the ViRit side concluded** — a `review` entry: a `disposition`
   (`reproduced`, `not-reproduced`, `intended`, `improvement`, `unverified`)
   and, if something was changed, a `change` saying whether it is only
   `checked-locally` or `deployed`, at which `revision` and in which
   `environment`, with a one-line public-safe `evidence` statement and a
   `retest` line saying how to check it again.
3. **The reporter's own recheck** — a `recheck` entry naming that same
   revision, with a `result` from the vocabulary of the `rechecks` table in
   `virit-findings.sql`: `fixed`, `still_broken`, `regressed`, `unproven`.

One finding can need several parts (VIR-M-007 a and b), so an entry takes an
optional short `part`; parts are tracked separately. The ledger is append-only
and in time order; Git history is the record of what was appended when.

The checker refuses, and the tool writes nothing, when: an entry names an
unknown finding ID; a recheck names a revision no review claimed a change at;
a recheck is filed by the same party that claimed that change; a review entry
carries a recheck's fields, or a recheck carries a review's (unknown fields are
refused, so neither side can fill in the other side's part, and nothing here
can restate the reporter's status); a change has no environment or no retest
line; or the entries are out of time order.

**Names are attribution, not authenticated identity.** Anyone with write access
can type any name, and this tracker already records an impersonated reply
(VIR-M-033). The ledger is a shared notebook with a Git history, not proof of
who did what. Nothing in it belongs in a credential: keep evidence to one
public-safe line and put private evidence somewhere private.

### For the reporter's side (Joel, or Muse)

```sh
node tools/review.cjs queue      # what waits for a recheck, and how to retest each
node tools/review.cjs recheck --finding VIR-M-007 --part a \
  --revision <the revision the queue names> \
  --result fixed|still_broken|regressed|unproven \
  --by "Muse" --note "one public-safe line" [--latency-ms 420]
node tools/review.cjs sql        # the rechecks as INSERTs for the rechecks table
```

`queue` prints, per waiting item: the reporter's own status (unchanged), what
the ViRit side concluded, the revision and environment, the evidence line, how
to retest it, who claimed it — and the exact `recheck` command to run.

### For the ViRit side

```sh
node tools/review.cjs review --finding VIR-M-007 --part a --by "Codex" \
  --disposition reproduced --evidence "one public-safe line" \
  --change checked-locally --revision <rev> --environment "local test installation" \
  --retest "how to check it again"
node tools/review.cjs review --from entries.json   # many at once, all or none
node tools/review.cjs check                        # validate the whole ledger
node tools/review.cjs list [--finding VIR-M-007]   # reporter status + review + recheck
```

`--from` takes a JSON array, or an object with an `entries` array. Each entry is
a review entry; `kind` defaults to `review` and `at` to now:

```json
{
  "entries": [
    {
      "finding": "VIR-M-007",
      "part": "a",
      "by": "Codex",
      "at": "2026-12-26T18:30:00Z",
      "disposition": "reproduced",
      "evidence": "reproduced on a test installation; same error word, one request",
      "change": {
        "state": "checked-locally",
        "revision": "9e40118",
        "environment": "local test installation"
      },
      "retest": "Send the same request and read details.reason."
    }
  ]
}
```

`part`, `change` and `retest` are optional — but a `change` requires
`revision`, `environment` and a `retest` line. If any entry in the file is
wrong, nothing is written.

`node --test test/*.test.cjs` checks all of it, with synthetic entries only.
The ledger holds the ViRit side's review of the 38 findings of
`package-20261226-v1`. Nothing in it is a recheck: where it says a change is
deployed, that is the ViRit side's own claim until `queue` is empty. A finding
with no entry is **unreviewed**, not passed. This is a repository handoff, not a
live service.

## Public demo collections

The programs section on the page is per contributor. **Joel's** is built from
this repository's own `findings.json` (`fromPrograms` in `collections.js`), so
it follows his latest audit instead of a copy that goes stale: 24 sets, 22 with
a published demo page, two probe sets with none. **Tony & Codex** and **Muse**
are in `public-collections.json`; Muse is empty until there is something to
share. Adding a collection needs no change to the page code.

The 13 Practice Area links are public frontend starters with sample data. They
are **not** connected to ViRit and do not call a ViRit stack; nothing here
claims otherwise.

A collection may carry its own findings (unique IDs, e.g. `CODEX-001`), which
use the same ledger and the same queue.

This repository and the page are public. The loader refuses non-HTTPS links,
credentials in a URL, query strings and fragments, local or numeric hosts, and
repository hosts — but it cannot tell whether a page is safe to publish. Whoever
adds a link decides that. No private repository URL, unpublished code,
credential, stack id, private evidence or customer data belongs in these files.

## Import the SQL

```bash
psql -d <your_database> -f virit-findings.sql
```

Creates seven tables — `programs`, `findings`, `occurrences`, `rechecks`,
`categories`, `allocation`, `planned_stacks` — and loads 24 programs,
38 findings, 266 occurrence rows, 25 built category rows, the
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
- All 38 findings are open. Two are explicitly **unproven**, not confirmed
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
