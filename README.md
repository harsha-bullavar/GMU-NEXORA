# GMU NEXORA

**Centralized Document Access System for Academic Institutions**  
GM University, Davanagere · Fourth-semester Project-Based Learning · 2025–26

When a faculty member changes departments or leaves a university, course materials can become difficult to find. The team built NEXORA to explore how a faculty directory, a shared document platform and an email attachment viewer could support academic handovers.

> **Academic prototype for local evaluation.** Use fictional records and dedicated test accounts. Access controls, document retention and dependency updates need further work before use with institutional data.

## What the prototype includes

| Area | Implementation |
| --- | --- |
| Faculty portal | Registration, sign-in, profile editing and faculty directory views |
| Documents | Upload local files, save external links, list personal documents and delete records |
| Query Assistant | Search PostgreSQL titles and available text with case-insensitive keyword matching and display up to ten matches |
| Nexora Mails | Google OAuth flow, Gmail message viewer and attachment retrieval |
| Attachment processing | Code for PDF text extraction, spreadsheet parsing and image OCR |

The current upload flow saves file metadata without populating the document search text. Try searching by title first. Semantic search and live dashboard statistics are future work.

## Architecture

- **Client** — React, TypeScript, Vite, Tailwind CSS, Radix UI and Motion. Routes are defined in `src/app/routes.tsx`.
- **API** — Node.js and Express in `server/src/index.js`. The Vite development server forwards `/api` requests to port 4000.
- **Identity** — Supabase Auth handles application sign-in. Gmail access requires separate Google OAuth authorization.
- **Data** — The API connects directly to PostgreSQL through `pg`. Application records live in PostgreSQL and uploaded files are stored locally under `server/uploads/`.
- **Mail** — `server/src/gmailRoutes.js` handles Gmail integration and attachment processing.

## Local setup

Use Node.js with npm, PostgreSQL and a dedicated Supabase test project. Run the following PowerShell commands from the project root.

### 1. Install dependencies and create local configuration

Skip each copy command if the destination already exists.

```powershell
npm ci
npm ci --prefix server
if (!(Test-Path .env)) { Copy-Item .env.example .env }
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
```

### 2. Configure the services

Create an empty local PostgreSQL database such as `nexora_db`. Give the configured database user permission to create tables in it. The backend initializes its schema through `server/src/initDb.js` on startup. The separate `supabase-schema.sql` uses a different document schema. Skip that script for this setup.

| Local file | Configuration |
| --- | --- |
| `.env` | Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Leave `VITE_API_URL` empty to use the Vite proxy. |
| `server/.env` | Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the same test project. Configure `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD`. Use `PORT=4000`. |
| Optional Gmail setup | Enable the Gmail API for a test project. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_OAUTH_REDIRECT` on the server. Register the exact callback URL, typically `http://localhost:4000/api/gmail/callback`. Set `FRONTEND_BASE_URL` to the actual Vite origin. |

Keep service-role keys, passwords and OAuth secrets on the server. Commit only templates containing placeholders.

### 3. Start the application

Run each command in a separate terminal at the project root.

```powershell
npm run backend:dev
```

```powershell
npm run dev
```

Open the local URL printed by Vite. Check [API status](http://localhost:4000/api/status) to confirm the server responds. The status endpoint checks for configuration values without validating a live Supabase session.

### 4. Check the frontend build

```powershell
npm run build
```

The build checks frontend bundling. Authentication, Gmail, OCR and document workflows need separate testing with test data.

## Priorities before deployment

1. Enforce permissions for document search, uploaded files and faculty information. Review role assignment and former-faculty access.
2. Define an explicit handover process. The current schema links documents to profiles using cascading deletion, so deleting a profile can remove its document records.
3. Review OAuth token handling, restrict allowed origins and address dependency audit findings.
4. Add automated tests for access boundaries and document retention, then improve text indexing and dashboard statistics.

## Academic team

Veerbhadra Gouda Patil · Ananta R H · Chethan G · Harsha B R · Joel Joyson N

**Harsha B R** contributed to frontend development and prepared the project presentation.

See [third-party attributions](ATTRIBUTIONS.md) for design and component credits.
