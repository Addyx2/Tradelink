import {
  PrismaClient,
  ComplianceStatus,
  CountryRiskLevel,
  DdsStatus,
  EbdlStatus,
  EudrActivityType,
  EudrCommodity,
  EudrOperatorRole,
  EvidenceCategory,
  EvidenceStatus,
  ForestRisk,
  MitigationStatus,
  PlotGeometryType,
  Prisma,
  RiskConclusion,
  ShipmentStatus,
  TelemetryStatus,
  UserRole,
} from "@prisma/client";
import {
  batches,
  complianceEvidence,
  dueDiligenceStatements,
  ebdlRecords,
  productionPlots,
  riskAssessments,
  shipments,
  suppliers,
} from "@/lib/data";
import { hashPassword } from "@/lib/password";

// HS headings for the in-scope demo commodities (Annex I).
const batchEudrScope: Record<string, { commodity: EudrCommodity; hsCode: string; netMassKg: number }> = {
  "BAT-2401": { commodity: EudrCommodity.COCOA, hsCode: "1801", netMassKg: 18400 },
  "BAT-2403": { commodity: EudrCommodity.RUBBER, hsCode: "4001", netMassKg: 24700 },
};

const toEnum = <T extends string>(value: string) => value.toUpperCase() as T;
const toDate = (value: string | null) => (value ? new Date(value) : null);

const prisma = new PrismaClient();

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

// The seed deletes every record before inserting demo data, so by default it
// only runs against a database on this machine.
function assertSafeToSeed() {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  if (!LOCAL_HOSTS.includes(host) && process.env.SEED_ERASE_DATABASE_HOST !== host) {
    throw new Error(
      `Refusing to seed ${host}: this erases all data. To do it anyway, set SEED_ERASE_DATABASE_HOST=${host}.`,
    );
  }
}

async function main() {
  assertSafeToSeed();
  // Rows in the audit log cannot be deleted one by one, by design.
  await prisma.$executeRaw`TRUNCATE "AuditLog"`;
  await prisma.storedFile.deleteMany();
  await prisma.batchApproval.deleteMany();
  await prisma.complianceEvidence.deleteMany();
  await prisma.dueDiligenceStatement.deleteMany();
  await prisma.eudrRiskAssessment.deleteMany();
  await prisma.productionPlot.deleteMany();
  await prisma.eudrOperatorProfile.deleteMany();
  await prisma.telemetryEvent.deleteMany();
  await prisma.shipmentAlert.deleteMany();
  await prisma.shipmentBatch.deleteMany();
  await prisma.incident.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.batch.deleteMany();
  await prisma.ebdlRecord.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.user.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.organization.deleteMany({ where: { managedById: { not: null } } });
  await prisma.organization.deleteMany();

  const organization = await prisma.organization.create({
    data: {
      name: "Giants.earth",
      slug: "giants-earth",
    },
  });

  const supplierOrganization = await prisma.organization.create({
    data: { name: "Atlas Agro Forestry", slug: "atlas-agro-forestry", managedById: organization.id },
  });
  const clientOrganization = await prisma.organization.create({
    data: { name: "North Atlantic Foods GmbH", slug: "north-atlantic-foods", managedById: organization.id },
  });

  // Without SEED_DEMO_PASSWORD, nobody can sign in to the demo accounts.
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  const password = demoPassword ? await hashPassword(demoPassword) : null;

  await prisma.user.createMany({
    data: [
      {
        name: "Ama Mensah",
        email: "ama@giants.earth",
        password,
        role: UserRole.TRADEMASTER,
        organizationId: organization.id,
      },
      {
        name: "Jonas Ritter",
        email: "jonas@giants.earth",
        password,
        role: UserRole.TRADE_OFFICER_COMPLIANCE,
        organizationId: organization.id,
      },
      {
        name: "Nadia Okoro",
        email: "nadia@giants.earth",
        password,
        role: UserRole.TRADE_OFFICER_INSPECTION,
        organizationId: organization.id,
      },
      {
        name: "Kojo Supplier",
        email: "kojo@atlasagro.example",
        password,
        role: UserRole.SUPPLIER,
        organizationId: supplierOrganization.id,
      },
      {
        name: "Elena Fischer",
        email: "elena@northatlanticfoods.example",
        password,
        role: UserRole.CLIENT,
        organizationId: clientOrganization.id,
      },
    ],
  });

  const supplierMap = new Map<string, string>();
  for (const supplier of suppliers) {
    const created = await prisma.supplier.create({
      data: {
        externalId: supplier.id,
        name: supplier.name,
        country: supplier.country,
        trustScore: supplier.trustScore,
        activeBatches: supplier.activeBatches,
        compliancePassRate: supplier.compliancePassRate,
        incidents: supplier.incidents,
        organizationId: organization.id,
        accountOrganizationId: supplier.id === "SUP-01" ? supplierOrganization.id : null,
      },
    });

    supplierMap.set(supplier.id, created.id);
  }

  const batchMap = new Map<string, string>();
  for (const batch of batches) {
    const created = await prisma.batch.create({
      data: {
        externalId: batch.id,
        commodity: batch.commodity,
        volume: batch.volume,
        originCountry: batch.originCountry,
        forestRisk: batch.forestRisk.toUpperCase() as ForestRisk,
        coordinates: batch.coordinates,
        evidenceComplete: batch.evidenceComplete,
        complianceStatus: batch.complianceStatus.toUpperCase() as ComplianceStatus,
        organizationId: organization.id,
        supplierId: supplierMap.get(batch.supplierId)!,
        eudrCommodity: batchEudrScope[batch.id]?.commodity,
        hsCode: batchEudrScope[batch.id]?.hsCode,
        netMassKg: batchEudrScope[batch.id]?.netMassKg,
      },
    });

    batchMap.set(batch.id, created.id);
  }

  await seedEudr(organization.id, supplierMap, batchMap);

  const documentMap = new Map<string, string>();
  for (const record of ebdlRecords) {
    const created = await prisma.ebdlRecord.create({
      data: {
        externalId: record.id,
        issueDate: new Date(record.issueDate),
        version: record.version,
        shipper: record.shipper,
        consignee: record.consignee,
        carrier: record.carrier,
        cargo: record.cargo,
        status: record.status.toUpperCase() as EbdlStatus,
        organizationId: organization.id,
      },
    });

    documentMap.set(record.id, created.id);
  }

  for (const shipment of shipments) {
    const createdShipment = await prisma.shipment.create({
      data: {
        externalId: shipment.id,
        route: shipment.route,
        origin: shipment.origin,
        destination: shipment.destination,
        eta: new Date(shipment.eta.replace(" UTC", "Z").replace(" ", "T")),
        status: shipment.status.toUpperCase() as ShipmentStatus,
        carrier: shipment.carrier,
        vehicle: shipment.vehicle,
        telemetryHealth: shipment.telemetryHealth,
        riskScore: shipment.riskScore,
        organizationId: organization.id,
        ebdlRecordId: documentMap.get(shipment.ebdlId),
        clientOrganizationId: shipment.id === "SHP-1001" ? clientOrganization.id : null,
      },
    });

    await prisma.shipmentAlert.createMany({
      data: shipment.alerts.map((message) => ({
        shipmentId: createdShipment.id,
        message,
      })),
    });

    await prisma.telemetryEvent.createMany({
      data: shipment.telemetry.map((event) => ({
        externalId: event.id,
        shipmentId: createdShipment.id,
        timestamp: new Date(event.timestamp.replace(" UTC", "Z").replace(" ", "T")),
        location: event.location,
        temperatureC: event.temperatureC,
        humidity: event.humidity,
        status: event.status.toUpperCase() as TelemetryStatus,
        note: event.note,
      })),
    });

    await prisma.shipmentBatch.createMany({
      data: shipment.batchIds.map((batchId) => ({
        shipmentId: createdShipment.id,
        batchId: batchMap.get(batchId)!,
      })),
    });
  }

  await prisma.incident.createMany({
    data: [
      {
        title: "Humidity anomaly review",
        severity: "medium",
        status: "open",
        organizationId: organization.id,
      },
      {
        title: "Blocked batch due diligence",
        severity: "high",
        status: "in_review",
        organizationId: organization.id,
      },
    ],
  });
}

async function seedEudr(organizationId: string, supplierMap: Map<string, string>, batchMap: Map<string, string>) {
  await prisma.eudrOperatorProfile.create({
    data: {
      organizationId,
      defaultRole: EudrOperatorRole.OPERATOR,
      isSme: false,
      applicationDate: new Date("2026-12-30"),
      complianceContact: "jonas@giants.earth",
    },
  });

  const plotMap = new Map<string, string>();
  for (const plot of productionPlots) {
    const created = await prisma.productionPlot.create({
      data: {
        externalId: plot.id,
        name: plot.name,
        countryCode: plot.countryCode,
        region: plot.region,
        geometryType: toEnum<PlotGeometryType>(plot.geometryType),
        geojson: plot.geojson as Prisma.InputJsonValue,
        areaHectares: plot.areaHectares,
        commodity: toEnum<EudrCommodity>(plot.commodity),
        deforestationFree: plot.deforestationFree,
        legalityVerified: plot.legalityVerified,
        supplierId: plot.supplierId ? supplierMap.get(plot.supplierId) : undefined,
        organizationId,
        batches: {
          create: plot.batchIds.map((batchId) => ({ batchId: batchMap.get(batchId)! })),
        },
      },
    });

    plotMap.set(plot.id, created.id);
  }

  const assessmentMap = new Map<string, string>();
  for (const assessment of riskAssessments) {
    const created = await prisma.eudrRiskAssessment.create({
      data: {
        externalId: assessment.id,
        batchId: batchMap.get(assessment.batchId)!,
        countryRisk: toEnum<CountryRiskLevel>(assessment.countryRisk),
        criteria: assessment.criteria,
        conclusion: toEnum<RiskConclusion>(assessment.conclusion),
        simplified: assessment.simplified,
        assessedBy: assessment.assessedBy,
        assessedAt: toDate(assessment.assessedAt),
        organizationId,
        mitigations: {
          create: assessment.mitigations.map((measure) => ({
            description: measure.description,
            status: toEnum<MitigationStatus>(measure.status),
            owner: measure.owner,
            dueDate: toDate(measure.dueDate),
          })),
        },
      },
    });

    assessmentMap.set(assessment.id, created.id);
  }

  for (const statement of dueDiligenceStatements) {
    await prisma.dueDiligenceStatement.create({
      data: {
        externalId: statement.id,
        referenceNumber: statement.referenceNumber,
        verificationNumber: statement.verificationNumber,
        status: toEnum<DdsStatus>(statement.status),
        operatorRole: toEnum<EudrOperatorRole>(statement.operatorRole),
        activityType: toEnum<EudrActivityType>(statement.activityType),
        commodity: toEnum<EudrCommodity>(statement.commodity),
        hsCode: statement.hsCode,
        productDescription: statement.productDescription,
        netMassKg: statement.netMassKg,
        countryOfProduction: statement.countryOfProduction,
        upstreamReferences: statement.upstreamReferences,
        submittedAt: toDate(statement.submittedAt),
        riskAssessmentId: statement.riskAssessmentId ? assessmentMap.get(statement.riskAssessmentId) : undefined,
        organizationId,
        batches: {
          create: statement.batchIds.map((batchId) => ({ batchId: batchMap.get(batchId)! })),
        },
      },
    });
  }

  for (const item of complianceEvidence) {
    await prisma.complianceEvidence.create({
      data: {
        externalId: item.id,
        category: toEnum<EvidenceCategory>(item.category),
        title: item.title,
        status: toEnum<EvidenceStatus>(item.status),
        issuedBy: item.issuedBy,
        expiresAt: toDate(item.expiresAt),
        batchId: item.batchId ? batchMap.get(item.batchId) : undefined,
        plotId: item.plotId ? plotMap.get(item.plotId) : undefined,
        supplierId: item.supplierId ? supplierMap.get(item.supplierId) : undefined,
        organizationId,
      },
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
