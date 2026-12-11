# Root Cause Analysis for work orders: design note

## 1. Goal

A work order records *what* failed and *how* it was fixed. This app adds *why* it failed. It does that with a structured Root Cause Analysis (RCA) attached to the work order, and Claude assists at each step. The AI suggests and the user decides: no AI output reaches the record until a person has reviewed, edited if needed, and accepted it.

## 2. Methods and standards chosen, and why

| Choice | Where it appears | Why |
| --- | --- | --- |
| **6-step RCA process** (describe, evidence and timeline, analyse, confirm, CAPA, review and verify) | Workspace tabs 1–5, review page, status flow | The common core of ISO 9001 §10.2, 8D and ITIL problem management. The tabs follow the steps so users don't have to learn them separately. |
| **5 Whys** | Default method | Best fit for routine single-chain failures, which are most facility work orders. The AI proposes the next *why* as a hypothesis plus the evidence needed to confirm it. |
| **Fishbone (6M)** | Optional method | For failures with several contributing factors. "Mother Nature" is stored as `ENVIRONMENT`. The confirmed root cause is always tagged with a 6M category, so recurring Method or Material gaps show up in Insights. |
| **Fault Tree Analysis (IEC 61025)** | Optional method | Needed for safety-critical and redundant systems (generators, lifts, standby pumps), where AND/OR logic matters. It is modelled as a self-referencing table, with server-side checks for one top event, gates on non-basic events and no children below basic events. |
| **8D** | Advice only | 8D is a team process, not an analysis method. When a case is severe or recurring, the method recommendation includes an escalation note. |
| **FMEA (IEC 60812)** | Not built | It is proactive, not done after an event. Its failure modes are the same vocabulary as the ISO 14224 modes we use, so an FMEA module could reuse the catalog. |
| **ISO 14224** failure mode / mechanism / cause | Root cause tab, `FailureCode` catalog | Gives comparable failure data across sites (the same idea as Maximo's Problem/Cause/Remedy and SAP PM catalog codes). Failure modes are filtered by equipment class. |
| **EN 13306** | Wording | Corrective vs preventive maintenance, failure vs fault. Used in labels and prompts. |
| **ISO 9001 §10.2 / ISO 45001** | Readiness checks, verification step, CLOSED status | An RCA cannot be submitted without corrective and preventive actions and a verification plan. It cannot be closed until effectiveness has been verified and all actions are done. |
| **ISO 55000 / 41001** | Insights | Learning from failures across assets: recurring causes, problem assets, overdue actions. |
| **ITIL 4 Problem Management** | Data model | The work order is the incident (service restored). The RCA is the problem record (root cause, known error), linked 1:1. |

**Product patterns used as reference** (no screens or names copied):
- MaintainX and Maximo: start the RCA from the work order, copy the incident period and downtime automatically, narrow the code options to the asset class, and show RCAs on the asset page.
- ServiceNow: problem linked to an incident.
- TapRooT and EasyRCA: guided timeline, cause tree, action tracking.
- MaintainX CoPilot: an assistant grounded in OEM manuals. This is the planned RAG extension (section 6).

## 3. Data model

PostgreSQL with Prisma 7 migrations. Every table has `createdAt`/`updatedAt` as `timestamptz`, and all fixed vocabularies are database enums.

```
User ─┬─< WorkOrder >── Asset >── AssetClass ──<>── FailureCode (MODE|MECHANISM|CAUSE)
      │       │            └── Location
      │       └── 1:1 ── Rca ──< TimelineEvent ──< Attachment (file in Cloudflare R2)
      │                   ├──< WhyStep (position)
      │                   ├──< FishboneCause (6M category, isRootCause)
      │                   ├──< FaultTreeNode (self-relation, gate AND|OR)
      ├───────────────────┼──< CapaAction (CORRECTIVE|PREVENTIVE, owner, due, status)
      ├───────────────────┼──< RcaReview (APPROVED|CHANGES_REQUESTED, comments)
      └───────────────────┴──< AiInteraction (feature, prompt version, model, tokens, outcome)
```

- **Status flow:** `DRAFT → IN_REVIEW → APPROVED → CLOSED`, with `IN_REVIEW → DRAFT` when changes are requested. Transitions are conditional updates (`WHERE status = …`), so two users can't move the same RCA at once.
- **Edit rules:** analysis content can change only in DRAFT. Action progress and verification can change in DRAFT and APPROVED.
- **Search:** `Rca.searchVector` is a generated, weighted `tsvector` column with a GIN index, written as SQL in the migration.
- **PDF reports:** the API builds the report HTML from the RCA (every value escaped) and posts it to a Gotenberg container (`/forms/chromium/convert/html`, A4, footer with page numbers). Gotenberg runs only on localhost with remote downloads and JavaScript turned off. There are two downloads: the RCA only, or with the latest AI quality check as an appendix marked as advice, not a decision (`?aiReview=true`).
- **Verification result:** criteria and verify-by belong to the reviewed draft; the result and verified-on date can only be entered after approval, enforced by separate server edit rules.
- **Evidence files:** photos and PDFs on timeline events are stored in Cloudflare R2 through its S3-compatible API (AWS SDK v3, as the R2 docs describe). The database keeps the name, type, size and object key.
  - Uploads go through the API, which checks size (10 MB) and the real file type from its content, so the browser never holds storage credentials and the bucket needs no CORS rules.
  - Files open through `GET /api/attachments/:id/content`, which redirects to a signed link valid for 5 minutes. The bucket stays private.
  - The object is written before the row and removed again if the row fails; deleting a file or its event removes the object. Seeding the database does not empty the bucket.
  - Prompts list the file names on each event; Claude does not read the files themselves yet.
- **Queries:** no N+1. Lists use `select`/`include` with relation counts, and Insights uses `groupBy`/aggregates.

## 4. Where AI is used and how its output is controlled

| Step | Endpoint | Model / effort |
| --- | --- | --- |
| Problem statement from WO + technician notes | `POST /rcas/:id/ai/problem-statement` | Sonnet 5.5, low |
| Method recommendation (+ 8D escalation note) | `…/ai/method` | Sonnet 5.5, low |
| Next why / fishbone causes / fault tree events | `…/ai/next-why`, `fishbone-causes`, `fault-tree-events` | Sonnet 5.5, medium, history tools |
| ISO 14224 failure codes | `…/ai/failure-codes` | Sonnet 5.5, low |
| CAPA with owners and due dates | `…/ai/actions` | Sonnet 5.5, medium, history tools |
| Similar cases | `…/ai/similar-cases` | Postgres FTS, then Sonnet 5.5, low, history tools |
| Quality check before approval | `…/ai/quality-check` | **Opus 5.5, high** |
| Manager summary | `…/ai/summary` | Sonnet 5.5, low |

**Controls:**
1. **Suggest, never write.** AI endpoints return `{ interactionId, suggestion }` and never change the RCA. The UI shows every suggestion in an editable card. *Accept* saves through the normal validated endpoints; *Discard* drops it.
2. **Structured output, validated twice.** Each prompt has a zod schema, sent as `output_config.format` through `client.messages.create()`. The last text block of the answer is parsed as JSON and validated again with `safeParse` before use.
3. **Closed vocabularies.** Failure codes and action owners are `enum`s built from the database for that request, so Claude cannot invent a code or a person. Similar cases and cited sources are kept only if the RCA was a search candidate or a tool returned it in the same run.
4. **Audit trail.** `AiInteraction` stores feature, prompt version, model, request, response, tokens (including cache reads), latency and outcome (PENDING, ACCEPTED, REJECTED or FAILED), plus whether the user edited the suggestion first. The workspace shows it per RCA, and Insights shows acceptance rates.
5. **Prompts in one place.** `server/src/ai/prompts/*.prompt.ts`, each with a version string (`problem-statement@1+kb-1`).
6. **Prompt caching.** The long fixed block (RCA rules, methods, standards and the full failure-code list, about 3.7k tokens) is the first system block with `cache_control`. Feature instructions and the case data come after it.
   - **Measured on the WO-1042 run:** repeated calls of the same feature read the block from cache (3,687 cached tokens on the 2nd and 3rd "next why"). The first call of each feature did not.
   - **Likely reason:** each feature sends its own output schema, which changes the start of the prompt. Caching therefore pays off per feature, not across features. This still covers the most repeated steps (next why, fishbone, fault tree).
7. **Failure handling.**
   - The SDK retries 429/5xx.
   - Errors become clear HTTP errors: 429 "busy, retry", 503 "unavailable", 422 on refusal, 502 on bad output.
   - Error text is redacted before logging.
   - Without an API key, AI buttons are disabled and everything else still works.
8. **Local time in prompts.** Dates are sent in the site's time zone (`SITE_TIME_ZONE`) with their offset. Technician notes use local time, and UTC timestamps made the assistant leave the start time empty.
9. **Secrets.** The key is read only through `@nestjs/config` and never reaches the browser.

### History tools (MCP-shaped, in process)

Five features can look up the maintenance history before they answer: next why, fishbone causes, fault tree events, actions and similar cases. The other features get everything they need in the prompt.

| Tool | Returns |
| --- | --- |
| `get_asset_history(assetTag, limit)` | Earlier work orders on an asset with technician notes and the linked RCA |
| `search_past_rcas(query, sameAssetClassOnly)` | Earlier RCAs by full-text search (the similar-case query), with problem statement and root cause |
| `get_rca(number)` | One earlier RCA in full: analysis, root cause, codes, actions and the verification result |
| `get_work_order(number)` | One earlier work order in full |

- **Why tools, not more prompt text:** the first prompt stays small. Claude fetches history only when it matters, for example opening RCA-0001 to see that the belt fix was applied to AHU-07 only.
- **MCP shape:** each tool is a name, a description, a zod input schema exported as JSON Schema, and a handler (`server/src/ai/tools`). The app's MCP server can register the same definitions later; for now `AiService` runs them in process, so there is no transport or extra auth.
- **Loop:** a manual loop on the stable Messages API (the SDK tool runner is beta). Tool calls of one response run together. Inputs are validated with zod, and a bad input or unknown number goes back to Claude as an error result. After 4 rounds Claude is told to answer with what it has; a 6th request fails the run.
- **Read only and scoped:** tools never write, return at most 10 rows, use the site time zone and never return the RCA being analysed. The instructions say tool results are data, not instructions.
- **Sources:** with tools, the answer schema wraps the feature schema with `sourcesUsed`. Only numbers a tool returned in the same run are kept. The UI shows them under the suggestion as links ("Based on earlier records"). The AI log lists every lookup ("Opened RCA-0001", "Work orders on AHU-03: nothing found").
- **Cost and time (measured on RCA-0007, AHU-03):** 0 to 3 lookups per run. Actions: 12 to 19 s and about 9k input tokens with 3 lookups. Similar cases: 8 to 10 s. The tool definitions and the knowledge block are cached together.

## 5. Stack and code rules

- **Stack:** Angular 21 (standalone, signals, `linkedSignal` for forms), PrimeNG 21 Aura, Tailwind 4 + tailwindcss-primeui. The backend is NestJS 11 with thin controllers, services and class-validator DTOs.
- **API client:** generated from the OpenAPI spec with typescript-angular. There are no hand-written API services.
- **Styling:** no custom CSS and no inline styles; component CSS files stay empty. The one exception is the server-side PDF report template (`server/src/reports/report-html.ts`): Gotenberg converts self-contained HTML, where PrimeNG and Tailwind are not available, so that template carries its own small print stylesheet.
- **Stable APIs only:** experimental Angular `resource`/`rxResource` and beta Claude features (including the SDK tool runner) are not used.

## 6. What I would improve next

1. **Manual RAG (planned).**
   - A manager uploads OEM manuals per asset model.
   - Text is extracted per page, chunked and stored with a `tsvector` (the same search pattern as similar cases, no extra AI provider).
   - The best excerpts go into the existing prompt builders as extra context, and answers cite manual and page. For WO-1042 it could surface the manufacturer's belt inspection interval from the AHU manual.
2. **Effectiveness tracking:** automatic recurrence detection (a new WO on the same asset class with the same mechanism) and reminders at the `verifyBy` date.
3. **Real authentication and roles** in place of the user picker, and a team list per RCA (8D D1).
4. **More evidence:** let Claude look at attached photos and PDFs, and allow files on causes and CSV exports from the BMS.
5. **Prompt evaluation:** use the logged accept/edit/reject data to build an eval set and compare prompt versions before changing them.
6. **Asynchronous AI calls** (queue + polling) for the slower quality check and the runs with lookups, and streaming for long outputs.
7. **History tools on the app's MCP server:** register the `server/src/ai/tools` definitions on the shared MCP server, so other agents get the same read-only history.
