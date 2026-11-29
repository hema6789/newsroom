# Deployment preparation

1. Use a staging Supabase project first. Apply the migration with the Supabase CLI after selecting the intended project. Leave demonstration seed data in development. Disable public staff sign-up in project Auth settings and provision roles through a trusted database administrator.
2. In Vercel, set the project root to `apps/admin` and enable inclusion of source outside that root for npm workspace dependencies. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Build with `npm run build` for the admin workspace and serve `dist`.
3. In `apps/mobile`, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the intended EAS environment. The app IDs are `com.rayalaseemajagruthi.news`. Use the internal preview profile for device QA, then the production profile for signed builds after signing and release approval.
4. Reader accounts in the hosted project:
   - Paste `supabase/templates/recovery.html` into Authentication > Emails > Reset Password. The app resets passwords with the emailed code, so the template must include `{{ .Token }}`.
   - Configure custom SMTP. Supabase's built-in email only reaches project team members, so readers would not receive confirmation or reset emails without it.
   - Apply `20261129000200_reader_account_deletion.sql` so readers can delete their accounts in the app.
5. Fill in the bracketed values in `apps/admin/public/privacy.html` and `terms.html`, have them reviewed, and deploy the newsroom site. Set `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL` and `EXPO_PUBLIC_CONTACT_EMAIL` for the EAS environment. Use `<site>/privacy.html#delete-account` as the Play Console account deletion URL.
6. Smoke-test sign-in, role enforcement, independent approval, publication and feed visibility in staging. Review store assets and the eventual privacy policy and terms before release.

Only publishable keys belong in web and mobile builds. Preview and production builds also require separately provisioned signing credentials.
