# ISET Space backend setup

## Requirements

- Node.js 20.9 or later
- A Neon PostgreSQL database
- The project dependencies installed with `npm install`

## Configure Neon

Copy `.env.example` to `.env.local` and fill in the two Neon connection strings:

- `DATABASE_URL`: use the Neon pooled connection string for application traffic.
- `DIRECT_URL`: use the direct (non-pooled) Neon connection string for Prisma migrations.
- `DEMO_PASSWORD`: optional password used to hash all demo accounts created by the seed.

Do not commit `.env.local` or share connection strings. Both database URLs are read only from the environment.

## Initialize the database

```powershell
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

`db:migrate` applies the checked-in initial migration and creates a local migration when the schema changes. For deployment, use `npm run db:deploy` before starting the application.

The repeatable seed includes the seven demo accounts plus interconnected academic years, semesters, specialties, classes, groups, courses, buildings, classrooms, weekly schedules, exams and grades, deliberations, attendance, requests, complaints, materials, offers, applications, events, calendar entries, conversations, library loans, and notifications. Dates for current activities are generated relative to the date the seed runs.

## Reset a development database

`npm run db:reset:dev` drops and recreates the entire configured database before applying migrations and rerunning the seed. It is intentionally guarded: set `NODE_ENV=development`, provide the exact same development URLs in `DEMO_RESET_DATABASE_URL` and `DEMO_RESET_DIRECT_URL` as `DATABASE_URL` and `DIRECT_URL`, and set `DEMO_RESET_CONFIRM=I_UNDERSTAND_THIS_DELETES_ALL_DATABASE_DATA`.

PowerShell example:

```powershell
$env:NODE_ENV = "development"
$env:DEMO_RESET_DATABASE_URL = $env:DATABASE_URL
$env:DEMO_RESET_DIRECT_URL = $env:DIRECT_URL
$env:DEMO_RESET_CONFIRM = "I_UNDERSTAND_THIS_DELETES_ALL_DATABASE_DATA"
npm run db:reset:dev
```

This permanently removes **all** data in the selected database, not just demo records. Use only a dedicated development database; never point the reset command at production.

## Demo accounts

The seed creates seven idempotent demo accounts (three students, two professors, one department head, and one director). All accounts use the shared development password `ahmed123` by default. Set `DEMO_PASSWORD` before seeding to override it for every demo account.

| Role | Email | Default password |
| --- | --- | --- |
| Student | `student1@isetspace.test` | `ahmed123` |
| Student | `student2@isetspace.test` | `ahmed123` |
| Student | `student3@isetspace.test` | `ahmed123` |
| Professor | `professor1@isetspace.test` | `ahmed123` |
| Professor | `professor2@isetspace.test` | `ahmed123` |
| Chef de département | `chef@isetspace.test` | `ahmed123` |
| Directeur | `directeur@isetspace.test` | `ahmed123` |

These are local demonstration credentials, not production credentials. Do not seed demo users into a production database.

## Authentication and authorization

Passwords are hashed with bcrypt. Login creates a random opaque token; only its SHA-256 hash is stored in PostgreSQL. The browser receives an HttpOnly, SameSite=Lax cookie, marked Secure in production. Sessions expire after seven days and logout revokes the database session.

All portal APIs require a valid session. The server loads each user's role and department from PostgreSQL; client-provided role or department values are never used to authorize access. Student records are scoped to that student, professor records to assigned courses, department management to the user's department, and director operations to the institution.

## Validation

```powershell
npx prisma validate
npx tsc --noEmit
npm run lint
npm test
```

Database-backed migration and seed commands require the Neon environment variables. There is no live database URL in this checkout, so integration behavior should be verified after configuring `.env.local`.
