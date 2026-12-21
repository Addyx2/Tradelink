import type {
  Batch,
  BatchWithSupplier,
  ComplianceEvidence,
  ComplianceStatus,
  CountryRiskLevel,
  DashboardMetrics,
  DdsStatus,
  DueDiligenceStatement,
  EudrActivityType,
  EudrCommodity,
  EudrOperatorRole,
  EudrRiskAssessment,
  EvidenceCategory,
  EvidenceStatus,
  MitigationStatus,
  PlotGeometryType,
  ProductionPlot,
  RiskConclusion,
  EbdlRecord,
  EbdlStatus,
  ForestRisk,
  Shipment,
  ShipmentDetails,
  ShipmentStatus,
  Supplier,
  TelemetryEvent,
  TelemetryStatus,
} from "@/lib/types";

type PrismaBatch = {
  externalId: string;
  commodity: string;
  volume: string;
  originCountry: string;
  coordinates: string;
  evidenceComplete: number;
  forestRisk: string;
  complianceStatus: string;
  supplier: { externalId: string; name: string; country: string } | null;
};

type PrismaTelemetryEvent = {
  externalId: string;
  timestamp: Date;
  location: string;
  temperatureC: number;
  humidity: number;
  status: string;
  note: string;
};

type PrismaShipment = {
  externalId: string;
  route: string;
  origin: string;
  destination: string;
  eta: Date;
  status: string;
  carrier: string;
  vehicle: string;
  telemetryHealth: number;
  riskScore: number;
  alerts: Array<{ message: string }>;
  shipmentBatches: Array<{ batch: PrismaBatch }>;
  ebdlRecord: {
    externalId: string;
    issueDate: Date;
    version: string;
    shipper: string;
    consignee: string;
    carrier: string;
    cargo: string;
    status: string;
  } | null;
  telemetryEvents: PrismaTelemetryEvent[];
};

type PrismaSupplier = {
  externalId: string;
  name: string;
  country: string;
  trustScore: number;
  activeBatches: number;
  compliancePassRate: number;
  incidents: number;
};

type PrismaDocument = {
  externalId: string;
  issueDate: Date;
  version: string;
  shipper: string;
  consignee: string;
  carrier: string;
  cargo: string;
  status: string;
};

function normalizeEnum<T extends string>(value: string): T {
  return value.toLowerCase() as T;
}

function formatDateTime(value: Date): string {
  return value.toISOString().replace("T", " ").replace(".000Z", " UTC");
}

function formatDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function mapSupplierRecord(record: PrismaSupplier): Supplier {
  return {
    id: record.externalId,
    name: record.name,
    country: record.country,
    trustScore: record.trustScore,
    activeBatches: record.activeBatches,
    compliancePassRate: record.compliancePassRate,
    incidents: record.incidents,
  };
}

export function mapBatchRecord(record: PrismaBatch): BatchWithSupplier {
  return {
    id: record.externalId,
    commodity: record.commodity,
    volume: record.volume,
    supplierId: record.supplier?.externalId ?? "",
    originCountry: record.originCountry,
    forestRisk: normalizeEnum<ForestRisk>(record.forestRisk),
    complianceStatus: normalizeEnum<ComplianceStatus>(record.complianceStatus),
    evidenceComplete: record.evidenceComplete,
    coordinates: record.coordinates,
    // Trust scores and incidents stay on the suppliers page, which partners cannot open.
    supplier: record.supplier
      ? { id: record.supplier.externalId, name: record.supplier.name, country: record.supplier.country }
      : null,
  };
}

export function mapTelemetryRecord(record: PrismaTelemetryEvent): TelemetryEvent {
  return {
    id: record.externalId,
    timestamp: formatDateTime(record.timestamp),
    location: record.location,
    temperatureC: record.temperatureC,
    humidity: record.humidity,
    status: normalizeEnum<TelemetryStatus>(record.status),
    note: record.note,
  };
}

export function mapDocumentRecord(record: PrismaDocument): EbdlRecord {
  return {
    id: record.externalId,
    issueDate: formatDate(record.issueDate),
    version: record.version,
    shipper: record.shipper,
    consignee: record.consignee,
    carrier: record.carrier,
    cargo: record.cargo,
    status: normalizeEnum<EbdlStatus>(record.status),
  };
}

export function mapShipmentRecord(record: PrismaShipment): Shipment {
  return {
    id: record.externalId,
    route: record.route,
    origin: record.origin,
    destination: record.destination,
    eta: formatDateTime(record.eta),
    status: normalizeEnum<ShipmentStatus>(record.status),
    carrier: record.carrier,
    vehicle: record.vehicle,
    telemetryHealth: record.telemetryHealth,
    riskScore: record.riskScore,
    batchIds: record.shipmentBatches.map(({ batch }) => batch.externalId),
    ebdlId: record.ebdlRecord?.externalId ?? "",
    alerts: record.alerts.map((alert) => alert.message),
    telemetry: record.telemetryEvents.map(mapTelemetryRecord),
  };
}

export function mapShipmentDetailsRecord(record: PrismaShipment): ShipmentDetails {
  return {
    ...mapShipmentRecord(record),
    ebdl: record.ebdlRecord ? mapDocumentRecord(record.ebdlRecord) : null,
    batches: record.shipmentBatches.map(({ batch }) => mapBatchRecord(batch)),
  };
}

export function calculateDashboardMetrics(shipmentRows: Shipment[], batchRows: Batch[]): DashboardMetrics {
  const activeShipments = shipmentRows.length;
  const eudrReadyRate = batchRows.length
    ? Math.round((batchRows.filter((batch) => batch.complianceStatus === "ready").length / batchRows.length) * 100)
    : 0;
  // Shipments with no telemetry yet say nothing about health, so they do not count as zero.
  const tracked = shipmentRows.filter((shipment) => shipment.telemetry.length > 0);
  const telemetryHealthyRate = tracked.length
    ? Math.round(tracked.reduce((total, shipment) => total + shipment.telemetryHealth, 0) / tracked.length)
    : 0;
  const atRiskShipments = shipmentRows.filter((shipment) => shipment.riskScore >= 40 || shipment.status === "customs_hold").length;
  const evidenceCompletionRate = batchRows.length
    ? Math.round(batchRows.reduce((total, batch) => total + batch.evidenceComplete, 0) / batchRows.length)
    : 0;

  return {
    activeShipments,
    eudrReadyRate,
    telemetryHealthyRate,
    atRiskShipments,
    evidenceCompletionRate,
  };
}

// ---------------------------------------------------------------------------
// EUDR mappers
// ---------------------------------------------------------------------------

type PrismaProductionPlot = {
  externalId: string;
  name: string | null;
  countryCode: string;
  region: string | null;
  geometryType: string;
  geojson: unknown;
  areaHectares: number | null;
  commodity: string;
  deforestationFree: boolean | null;
  legalityVerified: boolean | null;
  supplier: { externalId: string } | null;
  batches: Array<{ batch: { externalId: string } }>;
};

type PrismaDueDiligenceStatement = {
  externalId: string;
  referenceNumber: string | null;
  verificationNumber: string | null;
  status: string;
  operatorRole: string;
  activityType: string;
  commodity: string;
  hsCode: string;
  productDescription: string;
  netMassKg: number | null;
  countryOfProduction: string;
  upstreamReferences: string[];
  submittedAt: Date | null;
  riskAssessment: { externalId: string } | null;
  batches: Array<{ batch: { externalId: string } }>;
};

type PrismaRiskAssessment = {
  externalId: string;
  batch: { externalId: string };
  countryRisk: string;
  criteria: unknown;
  conclusion: string;
  simplified: boolean;
  assessedBy: string | null;
  assessedAt: Date | null;
  mitigations: Array<{ description: string; status: string; owner: string | null; dueDate: Date | null }>;
};

type PrismaComplianceEvidence = {
  externalId: string;
  category: string;
  title: string;
  status: string;
  issuedBy: string | null;
  expiresAt: Date | null;
  batch: { externalId: string } | null;
  plot: { externalId: string } | null;
  supplier: { externalId: string } | null;
};

function formatOptionalDate(value: Date | null): string | null {
  return value ? formatDate(value) : null;
}

function toStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, String(entry)]));
}

export function mapProductionPlotRecord(record: PrismaProductionPlot): ProductionPlot {
  return {
    id: record.externalId,
    name: record.name,
    countryCode: record.countryCode,
    region: record.region,
    geometryType: normalizeEnum<PlotGeometryType>(record.geometryType),
    geojson: record.geojson,
    areaHectares: record.areaHectares,
    commodity: normalizeEnum<EudrCommodity>(record.commodity),
    deforestationFree: record.deforestationFree,
    legalityVerified: record.legalityVerified,
    supplierId: record.supplier?.externalId ?? null,
    batchIds: record.batches.map(({ batch }) => batch.externalId),
  };
}

export function mapDueDiligenceStatementRecord(record: PrismaDueDiligenceStatement): DueDiligenceStatement {
  return {
    id: record.externalId,
    referenceNumber: record.referenceNumber,
    verificationNumber: record.verificationNumber,
    status: normalizeEnum<DdsStatus>(record.status),
    operatorRole: normalizeEnum<EudrOperatorRole>(record.operatorRole),
    activityType: normalizeEnum<EudrActivityType>(record.activityType),
    commodity: normalizeEnum<EudrCommodity>(record.commodity),
    hsCode: record.hsCode,
    productDescription: record.productDescription,
    netMassKg: record.netMassKg,
    countryOfProduction: record.countryOfProduction,
    upstreamReferences: record.upstreamReferences,
    submittedAt: formatOptionalDate(record.submittedAt),
    riskAssessmentId: record.riskAssessment?.externalId ?? null,
    batchIds: record.batches.map(({ batch }) => batch.externalId),
  };
}

export function mapRiskAssessmentRecord(record: PrismaRiskAssessment): EudrRiskAssessment {
  return {
    id: record.externalId,
    batchId: record.batch.externalId,
    countryRisk: normalizeEnum<CountryRiskLevel>(record.countryRisk),
    criteria: toStringRecord(record.criteria),
    conclusion: normalizeEnum<RiskConclusion>(record.conclusion),
    simplified: record.simplified,
    assessedBy: record.assessedBy,
    assessedAt: formatOptionalDate(record.assessedAt),
    mitigations: record.mitigations.map((measure) => ({
      description: measure.description,
      status: normalizeEnum<MitigationStatus>(measure.status),
      owner: measure.owner,
      dueDate: formatOptionalDate(measure.dueDate),
    })),
  };
}

export function mapComplianceEvidenceRecord(record: PrismaComplianceEvidence): ComplianceEvidence {
  return {
    id: record.externalId,
    category: normalizeEnum<EvidenceCategory>(record.category),
    title: record.title,
    status: normalizeEnum<EvidenceStatus>(record.status),
    issuedBy: record.issuedBy,
    expiresAt: formatOptionalDate(record.expiresAt),
    batchId: record.batch?.externalId ?? null,
    plotId: record.plot?.externalId ?? null,
    supplierId: record.supplier?.externalId ?? null,
  };
}
