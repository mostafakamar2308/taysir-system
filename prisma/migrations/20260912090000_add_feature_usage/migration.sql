-- CreateTable
CREATE TABLE "FeatureUsage" (
    "id" SERIAL NOT NULL,
    "academyId" INTEGER NOT NULL,
    "feature" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "period" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FeatureUsage_academyId_feature_period_key" ON "FeatureUsage"("academyId", "feature", "period");

-- CreateIndex
CREATE INDEX "FeatureUsage_academyId_idx" ON "FeatureUsage"("academyId");

-- CreateIndex
CREATE INDEX "FeatureUsage_feature_period_idx" ON "FeatureUsage"("feature", "period");

-- AddForeignKey
ALTER TABLE "FeatureUsage" ADD CONSTRAINT "FeatureUsage_academyId_fkey" FOREIGN KEY ("academyId") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;