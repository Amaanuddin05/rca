# RCA

Root Cause Analysis for CAFM work orders, with Claude assisting at each step. A work order tells you
what failed and how it was fixed; an RCA finds out **why**, confirms it with evidence and ends with
corrective and preventive actions (CAPA) that are verified later.

The design, the methods and standards chosen and how AI output is controlled are described in
[docs/design-note.md](docs/design-note.md).

| Folder    | App                                                               |
| --------- | ----------------------------------------------------------------- |
| `client/` | Angular 21, PrimeNG 21 (Aura), Tailwind CSS 4                     |
| `server/` | NestJS 11, Prisma ORM 7 + PostgreSQL, Swagger/OpenAPI, Claude API |

## Features

- **Work orders**: seeded sample work orders with search and filters; *Start RCA* copies location,
  time, downtime and a first timeline from the work order.
- **RCA list**: status (Draft, In review, Approved, Closed), method, owner, open and overdue
  actions; filter and search.
- **RCA workspace**: problem description and timeline (with photos and PDFs stored in Cloudflare R2), analysis with **5 Whys**, **Fishbone (6M)**
  or **Fault Tree (AND/OR)**, confirmed root cause with 6M category and ISO 14224 failure codes,
  corrective and preventive actions, verification of effectiveness, manager summary and an AI audit
  trail. Submit is enabled once the readiness checks pass.
- **Review**: the reviewer sees the full RCA, runs an AI quality check (Opus) and approves or sends
  it back with comments. Owners cannot review their own RCA.
- **Report**: the whole RCA on one page in any status, with *AI verify*: the quality check
  places each finding in the section it concerns, and the last check is shown again without a new
  AI call. *Download PDF* (Gotenberg, A4) offers *Download report* or *Report with AI
  review*, which adds the last AI check as an appendix.
- **Per-field AI**: the Problem tab boxes (what happened, impact, problem statement) each have a
  small AI button that writes only that box from the other boxes, saved or not.
- **Insights**: recurring root causes, ISO 14224 failure causes, downtime by asset, overdue actions
  and AI acceptance rates.
- **AI assistant** (optional): every suggestion is editable and only saved when the user accepts it.
  Without an API key the app works fully and the AI buttons are disabled.
- **History lookups**: next why, fishbone causes, fault tree events, actions and similar cases can
  look up earlier work orders on an asset and earlier RCAs (read-only tools in the MCP shape, in
  `server/src/ai/tools`). The suggestion lists the records it relied on, and the AI log shows
  every lookup.

## Prerequisites

- Node.js 24 LTS
- PostgreSQL 18 (local service)
- Java 17+ (used by OpenAPI Generator)
- Docker (optional, runs Gotenberg for PDF reports)
- Global CLIs: `npm i -g @angular/cli@21 @nestjs/cli@11`

## First-time setup

1. Create a database, e.g. `rca_dev`, in your local PostgreSQL.
2. Copy `server/.env.example` to `server/.env` and fill in `DATABASE_URL`. Add `ANTHROPIC_API_KEY`
   (a Console API key on one line) to turn the AI assistant on.
3. Optional, for photos and PDFs on timeline events: in the Cloudflare dashboard create an R2
   bucket and an R2 API token with **Object Read & Write** on that bucket. Put the account ID,
   access key ID, secret access key and bucket name in the `R2_*` settings of `server/.env`.
   The bucket stays private and needs no CORS rules. Without these settings the app works and
   the attach button is hidden.
4. Optional, for PDF reports: start Gotenberg with Docker (`docker compose up -d gotenberg`, it
   listens on 127.0.0.1:3100 only) and set `GOTENBERG_URL="http://127.0.0.1:3100"` in
   `server/.env`. Without it the report page works and the PDF button is hidden.
5. Install dependencies (the server runs `prisma generate` on install):

   ```bash
   npm --prefix server install
   npm --prefix client install
   ```

6. Apply migrations and load the sample data (13 work orders, 24 assets, 5 earlier RCAs):

   ```bash
   npm --prefix server exec prisma migrate deploy
   npm --prefix server exec prisma db seed
   ```

   The seed clears the tables first, so run it again at any time to reset the demo. It does not
   empty the R2 bucket.

7. Generate the Angular API client:

   ```bash
   npm --prefix client run generate:api
   ```

## Run

```bash
npm --prefix server run start:dev   # http://localhost:3000/api, docs at /api/docs
npm --prefix client start           # http://localhost:4200
```

Pick a user in the top right. Technicians and planners own RCAs; reviewers and managers approve.

## Demo script

1. **Worked example**: on *Work orders* open **WO-1042** (AHU-03 tripped) → *Start RCA*. Draft the
   problem from the work order, ask for a method, build the 5 Whys, find similar cases (RCA-0001 had
   the same belt failure on AHU-07, fixed only on that unit), choose failure codes, suggest actions,
   set verification, submit. Switch to *Priya Nair* and review with the AI quality check.
2. **Second example**: **WO-1057**, chiller CH-02 high-pressure trip from fouled condenser tubes
   after the water treatment contract lapsed. A good fishbone case (Material, Method).
3. **Fault tree**: **RCA-0005**, generator failed to start on test (AND gate on battery and charger).

## Add your own work orders

The app has no screen for creating work orders; in production they come from the CAFM. For demos,
list them in a JSON file (see `server/prisma/work-orders.example.json`) and import it:

```bash
npm --prefix server run work-orders:import -- prisma/work-orders.example.json
```

- Fields: `number` (`WO-1234`), `title`, `description`, `assetTag`, `priority`
  (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), `status` (`OPEN`/`IN_PROGRESS`/`ON_HOLD`/`COMPLETED`/`CLOSED`),
  `reportedAt`; optional `technician` (user name), `technicianNotes`, `startedAt`, `completedAt`,
  `downtimeMinutes`. Times are ISO 8601 with offset, e.g. `2026-11-18T09:15:00+05:30`.
- Completed and closed work orders need `completedAt`; an RCA can only start once work has begun.
- The whole file is checked first and nothing is written if any row is wrong. Work orders are matched
  by number, so importing the same file again updates them.
- `prisma db seed` removes imported work orders; import the file again after a reset.

## API client (never hand-write API services)

After changing controllers or DTOs on the server (stop `start:dev` first, the export rebuilds `dist`):

```bash
npm --prefix server run openapi:export   # writes server/openapi.json
npm --prefix client run generate:api     # regenerates client/src/app/core/api
```

## Database changes

Edit `server/prisma/schema.prisma`, then run `npm --prefix server run prisma:migrate -- --name <change>`.
Commit the generated migration. Never use `prisma db push`.

## Quality checks

```bash
npm --prefix server run lint
npm --prefix server test
npm --prefix client run lint
npm --prefix client run build
```
