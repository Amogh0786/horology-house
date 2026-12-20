# Production Operations, Backups, Migrations & Rollback Runbook

## 1. Recovery Objectives

| Metric                                              | Target                                                    |
| --------------------------------------------------- | --------------------------------------------------------- |
| **RPO** (Recovery Point Objective)                  | <= 5 minutes (continuous PostgreSQL WAL archiving / PITR) |
| **RTO** (Recovery Time Objective — full DB restore) | <= 30 minutes                                             |
| **Rollback Time Objective** (application release)   | < 60 seconds                                              |

## 2. PostgreSQL PITR Backup Schedule

Use managed PostgreSQL with continuous WAL archiving (e.g., AWS RDS Multi-AZ, Neon Scale, or Supabase Pro/Enterprise) **or** self-managed `pgBackRest` / `WAL-G` pushing encrypted segments to S3-compatible object storage with Object Lock enabled.

| Backup Type                            | Frequency                                       | Retention                | Encryption & Region                      |
| -------------------------------------- | ----------------------------------------------- | ------------------------ | ---------------------------------------- |
| Continuous WAL Archive (PITR)          | Shipped continuously (<= 60s `archive_timeout`) | 14 days hot PITR window  | AES-256 / KMS + cross-region replication |
| Daily Logical Snapshot (`pg_dump -Fc`) | Daily at `02:00 IST` (`20:30 UTC`)              | 30 daily, 12 monthly     | AES-256 / KMS + separate backup account  |
| Automated Staging Restore Drill        | Weekly in CI / Quarterly audited drill          | Retain drill logs 1 year | Isolated ephemeral staging DB            |

### Staging Restore Drill

Run the automated restore verification script against Docker PostgreSQL (`horology-postgres`) or a staging connection string:

```bash
# Drill against local Docker PostgreSQL (creates dump, restores to temp DB, verifies rows, cleans up)
bash scripts/verify-backup-restore.sh

# Drill using an existing custom-format backup file against a target staging server
SOURCE_DATABASE_URL="postgresql://..." BACKUP_FILE="/path/to/horology.dump" \
  bash scripts/verify-backup-restore.sh
```

The script verifies:

1. Restore succeeds cleanly with `pg_restore --exit-on-error`.
2. `_prisma_migrations` has expected applied migrations (none rolled back or failed).
3. All core tables exist (`users`, `watches`, `orders`, `order_items`, `payment_events`, `otp_verifications`).
4. Row counts match expectations and `orders` monetary integrity invariants (`total_paise = subtotal_paise + shipping_paise + tax_paise`) pass with zero violations.
5. Restored database completes within the RTO threshold and is dropped automatically on exit.

## 3. Zero-Downtime Expand-and-Contract Migration Rule

Every production schema change MUST follow **expand-and-contract** so old and new application builds run safely side-by-side and rollbacks never require destructive down-migrations.

### Rules

- Run **only** versioned migrations via `prisma migrate deploy` (never `db push` in staging/production).
- Always set lock guards on DDL migrations:
  ```sql
  SET lock_timeout = '2s';
  SET statement_timeout = '30s';
  ```
- Create indexes on large tables using `CREATE INDEX CONCURRENTLY` outside transactions.
- Never rename/drop a column or tighten a `NOT NULL` constraint in the same deploy that stops reading/writing the old column.

### 4-Step Example (Renaming `courier_name` -> `carrier_code`)

1. **Expand (Release N):** Add nullable `carrier_code TEXT` column. App still reads `courier_name` and writes both.
2. **Backfill (Out-of-band job):** Backfill `carrier_code` in small batches (`LIMIT 1000`) with sleeps between batches to avoid replication lag.
3. **Switch (Release N+1):** App reads `carrier_code` (falling back to `courier_name` if null) and writes both.
4. **Contract (Release N+2, after rollback window closes):** Stop writing `courier_name`; deploy a final migration dropping `courier_name`.

## 4. Operational Feature-Flag Kill Switches

All kill switches are validated at boot by [`src/lib/env.ts`](../src/lib/env.ts) and fail safely without requiring a code change:

| Env Var             | Default   | Effect When Set to `false`                                                                                                                     | When to Trigger                                                                  |
| ------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `ENABLE_CHECKOUT`   | `true`    | Immediately pauses `/checkout` UI and rejects `POST /api/checkout/*` with `503 Service Unavailable` while keeping browsing/cart/orders online. | Payment gateway outage, pricing anomaly, severe stock drift, active fraud spike. |
| `ENABLE_COD`        | `true`    | Disables Cash on Delivery option on `/checkout` and rejects `POST /api/checkout/cod/*` with `503`. Online payments remain live.                | SMS OTP provider outage, COD abuse wave, courier cash-handling pause.            |
| `ADMIN_REQUIRE_MFA` | `true`    | **Keep `true` in production.** Disabling requires explicit incident-commander approval.                                                        | Never disable in prod; emergency break-glass only in isolated staging recovery.  |
| `COD_MAX_PAISE`     | `2500000` | Lowers/raises max COD order value (`₹25,000` default) immediately after env reload.                                                            | Tightening risk exposure during high-RTO periods.                                |

## 5. Sub-60-Second Rollback Runbook

Because migrations obey expand-and-contract, rolling back the application never requires reverting database schemas.

| Elapsed   | Action                                                                                                                                                                     | Verification / Command                                                     |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `T + 0s`  | **Detect & Declare:** Triggered by Sentry spike, `5xx > 1%`, or failed `/api/health`. Post incident channel with `x-request-id` sample.                                    | Check Sentry + Pino logs filtered by `requestId` / `route`.                |
| `T + 10s` | **Roll Back App Release:** Promote previous immutable release/image tag (Vercel **Instant Rollback** / ECS task def revision / `docker compose up -d` previous image tag). | Confirm zero build step — promote pre-built artifact only.                 |
| `T + 25s` | **Apply Kill Switch (if transactional):** If the defect impacts payments, pricing, or OTP, set `ENABLE_CHECKOUT=false` or `ENABLE_COD=false` and reload env.               | Verify `POST /api/checkout/razorpay/order` returns `503`.                  |
| `T + 40s` | **Verify Health & Critical Paths:** Check DB connectivity, security headers, catalog read, and checkout guard.                                                             | `curl -fsS https://<domain>/api/health` returns `200` with `status: "ok"`. |
| `T + 60s` | **Confirm Recovery:** Verify `5xx` rate returns to baseline and Sentry stops ingesting new events for the bad release tag.                                                 | Document root cause, keep kill switch notes, open post-mortem.             |

### Post-Rollback Checklist

- Verify any Razorpay `payment.captured` webhooks received during the incident are reconciled via `PaymentEvent` (`SELECT event_type, count(*) FROM payment_events WHERE created_at > now() - interval '1 hour' GROUP BY 1;`).
- Check for stock shortages flagged during concurrent capture races (`ORDER BY created_at DESC` on `payment_events` where `event_type LIKE '%shortage%'`).
- Do **not** re-enable `ENABLE_CHECKOUT` until a fix passes `npm run typecheck && npm run lint && npm test && npm run build`.

## 6. Secret Scanning & Pre-Commit Enforcement

Secrets are blocked before reaching Git history using [`.gitleaks.toml`](../.gitleaks.toml):

- **Native Git Hook (recommended for all devs):**
  ```bash
  git config core.hooksPath .githooks
  ```
- **Or via `pre-commit` framework:**
  ```bash
  pre-commit install
  ```
- **Manual repo scan (also run in CI):**
  ```bash
  gitleaks detect --config .gitleaks.toml --redact
  ```
- If a real secret is ever committed: **rotate it immediately** (Razorpay, Auth secret, DB password, Upstash, Sentry), purge history if needed, and verify audit logs in the provider console.
