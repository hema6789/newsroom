# Rayalaseema Jagruthi · రాయలసీమ జాగృతి

Rayalaseema Jagruthi is a Telugu, English and Hindi news reader for Android and iOS. Jagruthi Newsroom is its staff web application. Both use the same Supabase database.

## Local development

Use Node 22.13+, 24 or 26, npm, the Supabase CLI and a running Docker daemon.

1. Run `npm ci` at the repository root.
2. Run `supabase start` against a fresh local project. Use the local project URL and publishable key in `apps/admin/.env` and `apps/mobile/.env`. The examples are in each app.
3. In local Supabase Studio, create a reporter and editor under Authentication. Grant each account its matching newsroom role in the SQL editor. Substitute the actual Auth user UUIDs.

   ```sql
   insert into public.staff (user_id, role) values
     ('<reporter-auth-uuid>', 'reporter'),
     ('<editor-auth-uuid>', 'editor');
   ```

4. Run `npm run dev -w @jagruthi/admin` and open Vite's URL. Run `npm run dev -w @jagruthi/mobile` in a second terminal.
5. For an iOS Simulator, use the host's local Supabase URL. Android emulators can use `http://10.0.2.2:54321`. For physical devices, configure a reachable development endpoint and keep administrator credentials out of the mobile environment.

## Verify the workflow

- As reporter, create a demonstration story with a source URL and at least one translation. Select a draft and submit it.
- As editor, verify and approve the submitted translation, then publish it. Repeat for each independent translation.
- In the mobile guest feed, choose the published language and refresh. Draft, review and approved translations stay private.
- Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.
- For a disposable local Supabase stack, fill `.env.test` from `.env.test.example` and run `npm run test:supabase`. This test leaves a labeled demonstration story. To provision disposable reporter and editor users automatically, run `node tests/run-local-supabase.mjs` with the Supabase CLI and `psql` on your PATH.
- Run `psql -v ON_ERROR_STOP=1 -f tests/editorial-workflow.sql` against a disposable instance with the migration applied. For vanilla PostgreSQL, apply `tests/postgres-bootstrap.sql` before the migration to emulate the Supabase database roles and Auth identity lookup.

See [Architecture](ARCHITECTURE.md), [Status](PROJECT_STATUS.md), [Tasks](TASKS.md), [Deployment](docs/DEPLOYMENT.md) and [Design](docs/design/README.md).
