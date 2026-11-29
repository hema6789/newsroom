# Architecture

- `apps/admin` contains the Vite/React staff interface. Supabase Auth provides staff sessions. PostgreSQL grants and row-level policies enforce access independently of the interface.
- `apps/mobile` contains the Expo Router guest reader. It calls the Supabase REST feed with a publishable key and requests one language at a time.
- `packages/types`, `packages/shared` and `packages/locales` provide contracts, validation, branding and i18next resources.
- `supabase/migrations` owns the data model and security. The canonical story holds one row in `articles`. Its translations are unique per language and carry independent editorial state. Phase 1 stores headline and summary. Body, slug and translation assignments are pending.

Clients cannot write the editorial tables directly. Database RPCs check staff membership, restrict reporters to submitting their own work and require a separate editor for approval. The transition locks the translation row to serialize concurrent actions. A translation must be published before anonymous reads can see it. The mobile query uses explicit language matching and shows an empty state where a published translation is unavailable. The phase-one deployment runs with Supabase alone.
