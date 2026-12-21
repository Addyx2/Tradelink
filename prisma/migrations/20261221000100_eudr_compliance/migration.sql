-- CreateEnum
CREATE TYPE "public"."EudrCommodity" AS ENUM ('CATTLE', 'COCOA', 'COFFEE', 'OIL_PALM', 'RUBBER', 'SOYA', 'WOOD');

-- CreateEnum
CREATE TYPE "public"."EudrOperatorRole" AS ENUM ('OPERATOR', 'DOWNSTREAM_OPERATOR', 'TRADER', 'MICRO_SMALL_PRIMARY_OPERATOR');

-- CreateEnum
CREATE TYPE "public"."EudrActivityType" AS ENUM ('IMPORT', 'EXPORT', 'DOMESTIC');

-- CreateEnum
CREATE TYPE "public"."CountryRiskLevel" AS ENUM ('LOW', 'STANDARD', 'HIGH');

-- CreateEnum
CREATE TYPE "public"."PlotGeometryType" AS ENUM ('POINT', 'POLYGON');

-- CreateEnum
CREATE TYPE "public"."DdsStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'AVAILABLE', 'AMENDED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "public"."RiskConclusion" AS ENUM ('PENDING', 'NEGLIGIBLE', 'NON_NEGLIGIBLE', 'MITIGATED');

-- CreateEnum
CREATE TYPE "public"."MitigationStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."EvidenceCategory" AS ENUM ('GEOLOCATION', 'DEFORESTATION_FREE', 'LEGALITY', 'LAND_USE_RIGHTS', 'SUPPLY_CHAIN', 'THIRD_PARTY_AUDIT', 'CERTIFICATION', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."EvidenceStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');

-- AlterTable
ALTER TABLE "public"."Batch" ADD COLUMN     "eudrCommodity" "public"."EudrCommodity",
ADD COLUMN     "harvestEndDate" TIMESTAMP(3),
ADD COLUMN     "harvestStartDate" TIMESTAMP(3),
ADD COLUMN     "hsCode" TEXT,
ADD COLUMN     "netMassKg" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "public"."EudrOperatorProfile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "defaultRole" "public"."EudrOperatorRole" NOT NULL DEFAULT 'OPERATOR',
    "eoriNumber" TEXT,
    "informationSystemId" TEXT,
    "isSme" BOOLEAN NOT NULL DEFAULT false,
    "applicationDate" TIMESTAMP(3),
    "complianceContact" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EudrOperatorProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CountryRiskBenchmark" (
    "id" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "countryName" TEXT NOT NULL,
    "region" TEXT,
    "riskLevel" "public"."CountryRiskLevel" NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "source" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CountryRiskBenchmark_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ProductionPlot" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT,
    "countryCode" TEXT NOT NULL,
    "region" TEXT,
    "geometryType" "public"."PlotGeometryType" NOT NULL,
    "geojson" JSONB NOT NULL,
    "areaHectares" DOUBLE PRECISION,
    "commodity" "public"."EudrCommodity" NOT NULL,
    "deforestationFree" BOOLEAN,
    "deforestationCheckedAt" TIMESTAMP(3),
    "deforestationSource" TEXT,
    "legalityVerified" BOOLEAN,
    "supplierId" TEXT,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionPlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."BatchPlot" (
    "batchId" TEXT NOT NULL,
    "plotId" TEXT NOT NULL,
    "sharePercent" DOUBLE PRECISION,

    CONSTRAINT "BatchPlot_pkey" PRIMARY KEY ("batchId","plotId")
);

-- CreateTable
CREATE TABLE "public"."DueDiligenceStatement" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "referenceNumber" TEXT,
    "verificationNumber" TEXT,
    "status" "public"."DdsStatus" NOT NULL DEFAULT 'DRAFT',
    "operatorRole" "public"."EudrOperatorRole" NOT NULL,
    "activityType" "public"."EudrActivityType" NOT NULL,
    "commodity" "public"."EudrCommodity" NOT NULL,
    "hsCode" TEXT NOT NULL,
    "productDescription" TEXT NOT NULL,
    "netMassKg" DOUBLE PRECISION,
    "supplementaryUnit" TEXT,
    "supplementaryQty" DOUBLE PRECISION,
    "countryOfProduction" TEXT NOT NULL,
    "upstreamReferences" TEXT[],
    "submittedAt" TIMESTAMP(3),
    "submittedBy" TEXT,
    "amendedFromId" TEXT,
    "riskAssessmentId" TEXT,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DueDiligenceStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DdsBatch" (
    "statementId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,

    CONSTRAINT "DdsBatch_pkey" PRIMARY KEY ("statementId","batchId")
);

-- CreateTable
CREATE TABLE "public"."EudrRiskAssessment" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "countryRisk" "public"."CountryRiskLevel" NOT NULL,
    "criteria" JSONB NOT NULL,
    "conclusion" "public"."RiskConclusion" NOT NULL DEFAULT 'PENDING',
    "simplified" BOOLEAN NOT NULL DEFAULT false,
    "assessedBy" TEXT,
    "assessedAt" TIMESTAMP(3),
    "reviewDueAt" TIMESTAMP(3),
    "notes" TEXT,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EudrRiskAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RiskMitigationMeasure" (
    "id" TEXT NOT NULL,
    "riskAssessmentId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "public"."MitigationStatus" NOT NULL DEFAULT 'OPEN',
    "owner" TEXT,
    "dueDate" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "outcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RiskMitigationMeasure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ComplianceEvidence" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "category" "public"."EvidenceCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "status" "public"."EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "storageUrl" TEXT,
    "issuedBy" TEXT,
    "issuedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "batchId" TEXT,
    "plotId" TEXT,
    "supplierId" TEXT,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComplianceEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EudrOperatorProfile_organizationId_key" ON "public"."EudrOperatorProfile"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CountryRiskBenchmark_countryCode_region_effectiveFrom_key" ON "public"."CountryRiskBenchmark"("countryCode", "region", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionPlot_organizationId_externalId_key" ON "public"."ProductionPlot"("organizationId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "DueDiligenceStatement_organizationId_externalId_key" ON "public"."DueDiligenceStatement"("organizationId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "EudrRiskAssessment_organizationId_externalId_key" ON "public"."EudrRiskAssessment"("organizationId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "ComplianceEvidence_organizationId_externalId_key" ON "public"."ComplianceEvidence"("organizationId", "externalId");

-- AddForeignKey
ALTER TABLE "public"."EudrOperatorProfile" ADD CONSTRAINT "EudrOperatorProfile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProductionPlot" ADD CONSTRAINT "ProductionPlot_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ProductionPlot" ADD CONSTRAINT "ProductionPlot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BatchPlot" ADD CONSTRAINT "BatchPlot_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."Batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."BatchPlot" ADD CONSTRAINT "BatchPlot_plotId_fkey" FOREIGN KEY ("plotId") REFERENCES "public"."ProductionPlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DueDiligenceStatement" ADD CONSTRAINT "DueDiligenceStatement_amendedFromId_fkey" FOREIGN KEY ("amendedFromId") REFERENCES "public"."DueDiligenceStatement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DueDiligenceStatement" ADD CONSTRAINT "DueDiligenceStatement_riskAssessmentId_fkey" FOREIGN KEY ("riskAssessmentId") REFERENCES "public"."EudrRiskAssessment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DueDiligenceStatement" ADD CONSTRAINT "DueDiligenceStatement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DdsBatch" ADD CONSTRAINT "DdsBatch_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "public"."DueDiligenceStatement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DdsBatch" ADD CONSTRAINT "DdsBatch_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."Batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EudrRiskAssessment" ADD CONSTRAINT "EudrRiskAssessment_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."Batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EudrRiskAssessment" ADD CONSTRAINT "EudrRiskAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."RiskMitigationMeasure" ADD CONSTRAINT "RiskMitigationMeasure_riskAssessmentId_fkey" FOREIGN KEY ("riskAssessmentId") REFERENCES "public"."EudrRiskAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ComplianceEvidence" ADD CONSTRAINT "ComplianceEvidence_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."Batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ComplianceEvidence" ADD CONSTRAINT "ComplianceEvidence_plotId_fkey" FOREIGN KEY ("plotId") REFERENCES "public"."ProductionPlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ComplianceEvidence" ADD CONSTRAINT "ComplianceEvidence_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "public"."Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ComplianceEvidence" ADD CONSTRAINT "ComplianceEvidence_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "public"."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

