# Deployment preparation

1. Use a staging Supabase project first. Apply the migration with the Supabase CLI after selecting the intended project. Leave demonstration seed data in development. Disable public staff sign-up in project Auth settings and provision roles through a trusted database administrator.
2. In Vercel, set the project root to `apps/admin` and enable inclusion of source outside that root for npm workspace dependencies. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Build with `npm run build` for the admin workspace and serve `dist`.
3. In `apps/mobile`, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the intended EAS environment. The app IDs are `com.rayalaseemajagruthi.news`. Use the internal preview profile for device QA, then the production profile for signed builds after signing and release approval.
4. Smoke-test sign-in, role enforcement, independent approval, publication and feed visibility in staging. Review store assets and the eventual privacy policy and terms before release.

Only publishable keys belong in web and mobile builds. Preview and production builds also require separately provisioned signing credentials.
