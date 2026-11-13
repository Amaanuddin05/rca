# RCA

Work orders and root cause analysis with AI assistance.

| Folder    | App                                                                |
| --------- | ------------------------------------------------------------------ |
| `client/` | Angular 21, PrimeNG 21 (Aura), Tailwind CSS 4                      |
| `server/` | NestJS 11, Prisma ORM 7 + PostgreSQL, Swagger/OpenAPI, Claude API  |

Project rules and the full tech stack are in [CLAUDE.md](CLAUDE.md).

## Prerequisites

- Node.js 24 LTS
- PostgreSQL 18 (local service)
- Java 17+ (used by OpenAPI Generator)
- Global CLIs: `npm i -g @angular/cli@21 @nestjs/cli@11`

## First-time setup

1. Create a database, e.g. `rca_dev`, in your local PostgreSQL.
2. Copy `server/.env.example` to `server/.env` and fill in `DATABASE_URL` and `ANTHROPIC_API_KEY`.
3. Install dependencies (the server runs `prisma generate` on install):

   ```bash
   npm --prefix server install
   npm --prefix client install
   ```

4. Apply migrations: `npm --prefix server run prisma:migrate`.

## Run

```bash
npm --prefix server run start:dev   # http://localhost:3000/api, docs at /api/docs
npm --prefix client start           # http://localhost:4200
```

## API client (never hand-write API services)

After changing controllers or DTOs on the server:

```bash
npm --prefix server run openapi:export   # writes server/openapi.json
npm --prefix client run generate:api     # regenerates client/src/app/core/api
```

## Database changes

Edit `server/prisma/schema.prisma`, then run `npm --prefix server run prisma:migrate -- --name <change>`.
Commit the generated migration. Never use `prisma db push`.
