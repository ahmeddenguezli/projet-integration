# ISET Space

Portail universitaire développé avec Next.js, TypeScript, Prisma et PostgreSQL.

## Démarrage

Configurez les variables Neon `DATABASE_URL` et `DIRECT_URL` dans `.env.local`, puis exécutez :

```powershell
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Le détail de la configuration et des services est dans [BACKEND_SETUP.md](./BACKEND_SETUP.md).

## Demo Accounts

Le seed crée automatiquement ces sept comptes et peut être relancé sans créer de doublons. Le mot de passe partagé par défaut est `ahmed123`.

| Email | Password | Role |
| --- | --- | --- |
| `student1@isetspace.test` | `ahmed123` | Student |
| `student2@isetspace.test` | `ahmed123` | Student |
| `student3@isetspace.test` | `ahmed123` | Student |
| `professor1@isetspace.test` | `ahmed123` | Professor |
| `professor2@isetspace.test` | `ahmed123` | Professor |
| `chef@isetspace.test` | `ahmed123` | Chef de département |
| `directeur@isetspace.test` | `ahmed123` | Directeur |

These credentials are for local development and demonstration only. Never use them in production. The seed stores only bcrypt password hashes; set `DEMO_PASSWORD` to override the shared local password before seeding.

## Account Management

The Director manages institution-wide users and departments at `/directeur/utilisateurs` and `/directeur/departements`. Department heads manage users within their own department at `/chef-departement/utilisateurs`. Role and department checks are enforced by the API; account creation, edits, password resets, activation, deactivation, and department-head assignment are recorded in `AuditLog`. Existing account roles cannot be changed through the user-management form.

New accounts receive a cryptographically generated temporary password, stored only as a bcrypt hash, and must change it at first login. Without an SMTP configuration, the temporary password is shown once to the authenticated administrator. For secure email delivery, configure these variables in the server environment:

```env
INSTITUTIONAL_EMAIL_DOMAIN=iset.rnu.tn
SMTP_URL=smtps://user:password@mail.example.tn:465
SMTP_FROM="ISET Space <noreply@example.tn>"
APP_URL=https://isetspace.example.tn
```

Bulk import accepts `.csv`, `.xlsx`, and `.xls` files (up to 500 records). Student files can use columns `nom,email,matricule,specialite,classe,groupe,telephone`; teacher files can use `nom,email,matricule professionnel,codes cours,telephone`. E-mail, matricule, class, specialty, group, and course identifiers are checked for duplicates and department scope. A missing e-mail is generated using `INSTITUTIONAL_EMAIL_DOMAIN`.

Apply database changes before deployment with `npm run db:deploy`. Do not use the demo credentials or development SMTP settings in production.
