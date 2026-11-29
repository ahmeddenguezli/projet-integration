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
