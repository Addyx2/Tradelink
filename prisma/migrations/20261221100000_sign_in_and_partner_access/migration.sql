-- AlterTable
ALTER TABLE "public"."Organization" ADD COLUMN     "managedById" TEXT;

-- AlterTable
ALTER TABLE "public"."User" ADD COLUMN     "disabledAt" TIMESTAMP(3),
ADD COLUMN     "failedSignIns" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "public"."Supplier" ADD COLUMN     "accountOrganizationId" TEXT;

-- AlterTable
ALTER TABLE "public"."Shipment" ADD COLUMN     "clientOrganizationId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_accountOrganizationId_key" ON "public"."Supplier"("accountOrganizationId");

-- CreateIndex
CREATE INDEX "Shipment_clientOrganizationId_idx" ON "public"."Shipment"("clientOrganizationId");

-- AddForeignKey
ALTER TABLE "public"."Organization" ADD CONSTRAINT "Organization_managedById_fkey" FOREIGN KEY ("managedById") REFERENCES "public"."Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Supplier" ADD CONSTRAINT "Supplier_accountOrganizationId_fkey" FOREIGN KEY ("accountOrganizationId") REFERENCES "public"."Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Shipment" ADD CONSTRAINT "Shipment_clientOrganizationId_fkey" FOREIGN KEY ("clientOrganizationId") REFERENCES "public"."Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

