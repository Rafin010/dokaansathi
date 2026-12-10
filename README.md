# DokaanSathi — From Comment to Courier

AI-native social-commerce operating system for Bangladeshi home-based sellers selling through Facebook pages, Live sessions, and WhatsApp.

## Architecture & Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Radix/shadcn-style frosted Glassmorphism UI (`Plus Jakarta Sans` + `Hind Siliguri`).
- **Backend:** Vercel Serverless Functions (`api/auth.ts`, `api/shop.ts`, `api/gateway.ts`, `api/orders.ts`, `api/admin.ts`, `api/health.ts`) and Neon PostgreSQL 17 with Row-Level Security (`FORCE ROW LEVEL SECURITY` via least-privilege `ds_rls_user`).
- **Single AI Gateway:** Logical orchestrator + 7 agent roles (`OrderIntakeAgent`, `ContentAgent`, `CareAgent`, `InventoryAgent`, `PaymentsAgent`, `DeliveryAgent`, `InsightsAgent`) inside `api/gateway.ts` with Zod schema validation, prompt-injection defense, and labelled deterministic fallback (`Rule-based fallback - not AI-generated`).
- **Sandbox Adapters:** Facebook/Meta, WhatsApp, bKash, Pathao, RedX, and Steadfast integrations operate exclusively in labelled **SANDBOX** simulation mode.

## Public Routes
`/` · `/app` · `/demo-user` · `/demo-admin` · `/admin` · `/data` · `/security` · `/architecture` · `/presentation` · `/pitchdeck` · `/audit` · `/prompt` · `/docs`

## Setup & Verification
```bash
npm install
npm run db:migrate
npm run test:acceptance
npm run build
```

*Synthetic data notice: All seeded shop data ("Ruma's Collection"), fictional `01XXXXXXXXX` mobile numbers, and Dhaka/outside-Dhaka addresses are synthetic for demonstration.*
