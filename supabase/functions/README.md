# Edge Functions

`news-assist` offers editorial suggestions using either OpenAI Responses or Gemini Generate Content. It verifies the staff user's session and role, caps requests and returns draft text. It has no publication or editing permission.

Configure `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` and the exact `NEWSROOM_ORIGIN` as Supabase Function secrets. Leave them unset to keep the manual newsroom available without a provider. Use `.env.example` for local setup. Deploy the function and the database migrations before enabling provider access for staff.

`send-push` delivers notifications that editors marked for push, through the Expo push service. Editors trigger it from the newsroom; a scheduler can call it with the `x-cron-secret` header for notifications scheduled for later. Each notification is claimed before sending, so it is pushed at most once. Devices that Expo reports as unregistered are removed. See [Deployment](../../docs/DEPLOYMENT.md) for setup.
