# VORTEX | Run Club Intelligence

VORTEX is a fictional Madrid run club CRM project for an individual academic assignment. It will unify synthetic runner, event and sponsor data under a CRM-minted contact identifier. The public demo is read-only.

## Current phase

Phase 0: project rationale and data model. The landing page is a public scaffold; CRM data, integrations and dashboards are not implemented yet.

## Local setup

Requires Node.js and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Data and security

- Use fictional data only. Do not add real contacts, phone numbers, contracts or credentials.
- Keep `.env.local` out of Git. `.env.example` contains placeholders only.
- Any future privileged writes must be protected on the server. No service-role key may be exposed to browser code.

## Planned phases

1. Approve the one-page model and identity rule.
2. Add SQL schema and migrations.
3. Generate and seed synthetic source data.
4. Implement normalization and idempotent identity resolution.
5. Add derived metrics, core screens, segments and data-quality views.
6. Publish and verify the completed public demo; finish the model page, activation plan, AI log and video script.
