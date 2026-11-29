# Project status

Development is proceeding against the complete product brief and the five supplied mockups. The current deliverable is a local, testable newsroom-to-mobile MVP.

## Verified

- Git and npm workspaces initialized in the project root.
- Local Supabase Auth and PostgreSQL started. Automated tests verify reporter/editor login, a canonical article with three translations, independent approval, publication, scheduling, corrections, review notes, reader reports, taxonomy filters, and anonymous visibility.
- Cover upload policies protect drafts and expose images only after publication. Role boundaries cover reporters, editors, translators, advertisers, admins, and super admins.
- The newsroom workflow passed in headless Chrome, including draft creation, draft editing, submission, approval, publication, and public feed visibility.
- The admin web bundle and Android/iOS Expo exports pass. Lint, workspace TypeScript checks, and unit tests pass.

## In progress

- Device-specific QA, because this environment has no iOS Simulator or Android emulator.

## Still pending

Mobile onboarding and navigation polish, public accounts and synchronized bookmarks, AI provider deployment, push token delivery, analytics dashboards, and production release preparation remain open. The local implementation includes the supporting database contracts and manual paths for these areas where credentials or physical-device verification are required.

## Deployment

Local integration is available. Hosted staging, signed native builds and store submissions are pending. No external accounts or paid services have been created.
