# CareerTrack AI — setup

The first version is a private, authenticated application tracker. No real recruitment records, email integration or secret credentials are included.

1. Create a dedicated Supabase project at https://supabase.com/dashboard. Choose an EU region if available.
2. In SQL Editor, run supabase/schema.sql once in the new project.
3. Under Authentication settings, disable new user signups and anonymous sign-ins. Create your own user in the Authentication Users screen with a strong unique password. Do not share that password in chat.
4. Copy the project URL and browser publishable key (or legacy anon key) into config.js. These are public client settings, not service-role credentials. Never put a secret or service-role key into GitHub or client code.
5. Deploy the static files to a host that supports HTTPS and private repository deployment. Do not make the repository public solely to enable Pages. Serve index.html, app.js, style.css and config.js. Add a restrictive CSP and no-store headers where supported. The browser imports a pinned Supabase SDK from esm.sh; bundle and self-host it before production.
6. Verify logged-out requests cannot read or modify applications, user A cannot access user B's records, anonymous access is denied, and history cannot be altered by clients. Test create, edit, duplicate detection, export, sign-out and mobile layout using synthetic records first.
7. MFA is not implemented yet. Do not enter sensitive recruitment records until MFA enforcement and security tests are complete. The audit log retains deleted records and notes; a separate authorised retention/purge workflow is needed for permanent deletion.

## Current scope
Manual entry, edit, search, status filters, action deadlines, CSV export, review-only pasted email import, and server-triggered history. Pasted text stays in the browser until saved. No AI extraction or screenshot OCR yet. No Gmail access. Sessions intentionally are not persisted across reloads. No external update endpoint or ChatGPT-to-Supabase integration is active. A narrowly scoped authenticated integration must be configured separately before chat updates are possible.

The CareerAgent approval centre uses `supabase/careeragent_approval.sql` in the existing project. It displays private packages only after sign-in and records approve or reject decisions through a server function. Approval does not submit an application until a separate, controlled executor is connected. Keep CVs, drafts and any server credential outside this public repository.

## Deployment state
The connected Supabase project has an owner-restricted application tracker and CareerAgent approval tables. The current review screen is source-controlled here; private package processing and application execution are still pending. Do not treat this as a fully security-audited production system.

