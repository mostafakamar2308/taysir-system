-- P0-B: persist 7-day assisted trial state and stable plan tier mapping.
ALTER TABLE "SaasPlan" ADD COLUMN "tier" TEXT;
CREATE INDEX "SaasPlan_tier_idx" ON "SaasPlan"("tier");

ALTER TABLE "Academy"
ADD COLUMN "isTrial" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "trialStartedAt" TIMESTAMP(3),
ADD COLUMN "trialEndsAt" TIMESTAMP(3),
ADD COLUMN "trialReminderDay" TEXT;
CREATE INDEX "Academy_isTrial_trialEndsAt_idx" ON "Academy"("isTrial", "trialEndsAt");

-- Best-effort tier backfill for existing public plan rows. Ambiguous duplicate
-- names are left for the operator report/backfill script rather than guessed.
UPDATE "SaasPlan" AS p
SET "tier" = lower(btrim(p."name"))
WHERE lower(btrim(p."name")) IN ('management', 'complete', 'enterprise')
  AND NOT EXISTS (
    SELECT 1
    FROM "SaasPlan" AS other
    WHERE other."id" <> p."id"
      AND lower(btrim(other."name")) = lower(btrim(p."name"))
  );
