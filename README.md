# Smart Roster Management System (Rosterly)

A browser-based tool that helps an operations manager plan, generate, validate and manage monthly rosters for 30+ employees across multiple brands, processes and pods.

- **Live app:** `https://smart-roster-management-lyart.vercel.app/`
- **Login:** none required (single "Team admin" workspace)
- **Sample month to explore:** January 2027 (the roster is already generated and saved)

## Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, server actions), TypeScript, Tailwind CSS |
| Database | PostgreSQL on Neon, accessed with Prisma 7 |
| Scheduling logic | Pure TypeScript functions in `lib/roster/` (no database calls inside) |
| Tests | Vitest (27 tests covering rules, generator, validator, views, change impact) |
| Hosting | Vercel |
| AI-assisted development | Codex for code generation; the data model, rules and algorithm design were planned first |

## What the app does

| Page | Purpose |
|---|---|
| `/` | Summary counts and links |
| `/employees` | Add, edit and delete employees and pods, set pod leads and weekly-off preferences |
| `/brands` | Add, edit and delete brands and processes (operating rule, minimum staff, per-day overrides) |
| `/assignments` | Choose which employees cover which process, with understaffing warnings |
| `/calendar` | Public holidays, planned leaves and comp-offs |
| `/rules` | Preview a process's operating calendar and required staff for any month |
| `/roster` | Generate the monthly roster; company, pod, brand, process and employee views; "Who's working?" lookup; click any cell to edit it with an impact preview |
| `/validation` | Inspector: mandatory issues, warnings and preference misses, with plain-language explanations and backup candidates |
| `/changes` | Preview the impact of a new leave or comp-off, then approve and apply it |

Everything is configured through the UI and stored in the database. Adding a brand, process, employee or rule needs no code change.

## Run locally

```bash
git clone https://github.com/VaishnaviKumar0704/smart-roster-management.git
cd smart-roster-management
npm install
cp .env.example .env        # Windows: copy .env.example .env
# put your PostgreSQL connection string in DATABASE_URL (a free Neon database works)
npm run db:migrate          # creates the tables
npm run db:seed             # loads the sample data (wipes and recreates seeded tables)
npm run dev                 # http://localhost:3000
npm test                    # runs the test suite
```

Then open `/roster`, choose January 2027 and click **Generate roster**.

## Sample data (documented in `docs/ASSUMPTIONS.md`)

- 32 employees in 4 pods (8 each), each pod with a lead
- 24 brands: 19 single-resource brands (about 80%) and 5 multi-employee brands (three with 3 people, two with 2)
- 61 processes (CS, ACC, NDR, Retention) with a mix of all three operating rules
- Overlapping responsibilities: some employees cover a second brand, and some brands have two people sharing a process (one process needs 2 staff per day)
- Public holidays for January to March 2027 (assumed company-observed list), 13 January leaves and comp-offs, plus pending leaves

## Key assumptions

- One working shift per day. An employee is in exactly one status per day: working, weekly off, holiday, leave or comp-off.
- One weekly off per Monday-to-Sunday week. Partial weeks of fewer than 5 days inside the month do not require one.
- If none of an employee's processes operate on a day (for example a Sunday for a Mon-Sat process), that day counts as their weekly off or holiday, and no extra weekly off is needed that week.
- Only approved leaves and comp-offs block an employee. Pending ones only produce warnings.
- An employee assigned to a process counts toward its coverage when working. Coverage is counted per process per day.
- Dates are plain `YYYY-MM-DD` strings and weekdays are computed in UTC, so time zones cannot shift a day.

---

# Tell us how you think

### 1. How did you model employees, brands, processes, pods and their relationships?

Eight tables: `Pod`, `Employee`, `Brand`, `Process`, `Assignment`, `Holiday`, `Leave` and `RosterEntry`.

- A **Brand** has many **Processes**. Each process owns its operating rule (`ALL_365`, `DAILY_EXCEPT_HOLIDAYS` or `MON_SAT_EXCEPT_HOLIDAYS`), a base minimum staff number and optional overrides by weekday or exact date.
- **Assignment** is a many-to-many link between employee and process. That is how one employee can cover several processes or brands, and how one process can have several people.
- Employees belong to a **Pod**, and a pod has a lead who is one of its employees.
- `Leave` stores approved or pending leaves and comp-offs. `RosterEntry` stores one status per employee per day, with a `locked` flag for manual decisions.

The key design choice is that **the operating calendar lives on the process, not on the employee**. A brand's customer support can run 365 days while its abandoned-cart process is closed on Sundays, and an employee's own schedule is derived from the processes they cover, as the brief asks.

### 2. How does the system generate a roster and decide whether it satisfies the constraints?

Generation is deterministic (no randomness), implemented as pure functions in `lib/roster/generator.ts` on top of the rules in `lib/roster/rules.ts`:

1. Locked manual entries are kept.
2. Approved leaves and comp-offs are applied.
3. Days where none of an employee's processes operate become holiday or weekly off.
4. Each employee then gets one weekly off per week, placed on the day with the lowest score: coverage shortfall created (weighted heavily), plus a penalty if it is not their preferred day, plus a small penalty for teammates on the same process already being off. The most constrained employees are scheduled first.
5. Everything else is working.

Validation is a **separate** inspector (`lib/roster/validator.ts`) that works on any saved roster, whether generated or hand-edited. It checks required vs. working staff for every operating process-day and reports issues by severity. Keeping the generator and the validator separate means the validator is an independent check, and the two can be compared (the gap counts match on `/roster` and `/validation`).

### 3. How did you handle single-resource brands vs. brands with multiple employees?

Both are the same model: a process with one assignment or several. The difference shows up in the results:

- **Single-resource brand:** every weekly off and leave of that person is a coverage gap on a 365-day process. The system flags each day and explains it ("sole assignee is on weekly off").
- **Multi-employee brand:** the generator spreads weekly offs across teammates so the process stays covered, and the change preview says whether the remaining people can cope ("the remaining 2 of 3 assigned employees keep the required coverage").

The demo brand **Aamrit Pantry** has both: its CS and NDR processes are single-person and 365-day, while ACC has two people and closes on Sundays and holidays.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?

The gap is never hidden. The generator records it as unresolved, the roster grid shows a red `0/1` coverage cell, and the validator raises a mandatory `COVERAGE_GAP` with a plain-language reason, for example: "Aamrit Pantry CS needs 1 person on 12 Jan 2027 but 0 are working: Aarav Mehta is on approved leave."

It also lists up to five backup candidates ranked by closeness (same brand, then same pod, then anyone else), each marked as working or as needing a weekly-off swap. The `/changes` page shows this live before a leave is approved.

### 5. How does your system handle conflicting requirements or insufficient staffing?

Requirements are split into three tiers:

- **Mandatory:** required coverage, approved leaves, missing entries, a weekly off per week, processes with nobody assigned. These block "ready to publish".
- **Warnings:** one person as the sole cover in two brands on the same day, a pending leave that would create a gap, more than six working days in a row.
- **Preferences:** a weekly off not on the preferred day. Coverage always beats a preference.

When requirements cannot all be met, the system does not produce a silently invalid roster. It produces the best roster it can, lists every unmet requirement, and leaves the decision to the manager. The sample data intentionally contains many unavoidable gaps (159 mandatory issues in January 2027), because most brands have a single person on a 365-day process.

### 6. Which parts did you automate and which are under human control, and why?

**Automated:** operating calendars, weekly-off placement, applying approved leaves, coverage counting, conflict detection, impact previews and backup ranking.

**Human-controlled:** approving leave, accepting any roster change, and resolving gaps. Manual edits show a before/after impact preview, then are saved as **locked** so regenerating never overwrites them. Saving a change that creates a mandatory issue is allowed ("Save anyway") but clearly warned.

The reason: scheduling affects people and client commitments. The software does the tedious checking and ranking, but the trade-offs (who gives up a day off, which client takes the risk) are human decisions.

### 7. If the company doubled its team and brand count, what would you change?

- Replace the greedy weekly-off placement with a constraint solver (for example OR-Tools CP-SAT) for globally optimal rosters.
- Move generation to a background job with progress feedback and per-pod generation.
- Paginate and virtualize the grids, add database indexes on `(employeeId, date)` and `(processId)`, and cache month data.
- Add authentication and roles (operations manager, pod lead, employee) and scope each view to its role.
- Move the sample-data approach to bulk import (CSV) for employees and assignments.

### 8. If you had one more week, what would you improve first?

A **cover (backup) model**: today the system suggests backups but cannot record them. I would add temporary cover assignments so a gap can be resolved in one click and counted in coverage. After that, in order:

1. Automatic regeneration of only the affected week after an approved leave.
2. Approval workflow for pod leads and the operations manager, with notifications when a published roster changes.
3. CSV and Excel export, and a comparison of alternative roster plans.
4. Authentication and an audit log of who changed what.

## Project structure

```
app/            pages and server actions (employees, brands, assignments, calendar, rules, roster, validation, changes)
components/     shared UI
lib/roster/     rules.ts, generator.ts, validator.ts, views.ts, change-impact.ts, issue-diff.ts (+ tests)
prisma/         schema.prisma, migrations, seed.ts
docs/           ASSUMPTIONS.md
```
