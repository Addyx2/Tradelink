export type TelemetryStatus = "healthy" | "warning" | "critical";
export type ComplianceStatus = "ready" | "review" | "blocked";
export type ShipmentStatus = "in_transit" | "at_port" | "customs_hold" | "delivered";
export type EbdlStatus = "issued" | "amended" | "awaiting_release";
export type ForestRisk = "low" | "medium" | "high";
export type UserRole = "trademaster" | "trade_officer_compliance" | "trade_officer_inspection" | "supplier" | "client";

export interface TelemetryEvent {
  id: string;
  timestamp: string;
  location: string;
  temperatureC: number;
  humidity: number;
  status: TelemetryStatus;
  note: string;
}

export interface Batch {
  id: string;
  commodity: string;
  volume: string;
  supplierId: string;
  originCountry: string;
  forestRisk: ForestRisk;
  complianceStatus: ComplianceStatus;
  evidenceComplete: number;
  coordinates: string;
}

export interface EbdlRecord {
  id: string;
  issueDate: string;
  version: string;
  shipper: string;
  consignee: string;
  carrier: string;
  cargo: string;
  status: EbdlStatus;
}

export interface Shipment {
  id: string;
  route: string;
  origin: string;
  destination: string;
  eta: string;
  status: ShipmentStatus;
  carrier: string;
  vehicle: string;
  telemetryHealth: number;
  riskScore: number;
  batchIds: string[];
  ebdlId: string;
  alerts: string[];
  telemetry: TelemetryEvent[];
}

export interface Supplier {
  id: string;
  name: string;
  country: string;
  trustScore: number;
  activeBatches: number;
  compliancePassRate: number;
  incidents: number;
}

export interface BatchWithSupplier extends Batch {
  supplier: Pick<Supplier, "id" | "name" | "country"> | null;
}

export interface ShipmentDetails extends Shipment {
  ebdl: EbdlRecord | null;
  batches: BatchWithSupplier[];
}

export interface DashboardMetrics {
  activeShipments: number;
  eudrReadyRate: number;
  telemetryHealthyRate: number;
  atRiskShipments: number;
  evidenceCompletionRate: number;
}

// ---------------------------------------------------------------------------
// EUDR (Regulation (EU) 2023/1115) compliance structures
// ---------------------------------------------------------------------------

export type EudrCommodity = "cattle" | "cocoa" | "coffee" | "oil_palm" | "rubber" | "soya" | "wood";
export type EudrOperatorRole = "operator" | "downstream_operator" | "trader" | "micro_small_primary_operator";
export type EudrActivityType = "import" | "export" | "domestic";
export type CountryRiskLevel = "low" | "standard" | "high";
export type PlotGeometryType = "point" | "polygon";
export type DdsStatus = "draft" | "submitted" | "available" | "amended" | "rejected" | "withdrawn";
export type RiskConclusion = "pending" | "negligible" | "non_negligible" | "mitigated";
export type MitigationStatus = "open" | "in_progress" | "completed" | "cancelled";
export type EvidenceCategory =
  | "geolocation"
  | "deforestation_free"
  | "legality"
  | "land_use_rights"
  | "supply_chain"
  | "third_party_audit"
  | "certification"
  | "other";
export type EvidenceStatus = "pending" | "verified" | "rejected" | "expired";

/** Plot of land where a commodity was produced (Article 9(1)(d)). */
export interface ProductionPlot {
  id: string;
  name: string | null;
  countryCode: string;
  region: string | null;
  geometryType: PlotGeometryType;
  /** GeoJSON geometry in WGS84. */
  geojson: unknown;
  areaHectares: number | null;
  commodity: EudrCommodity;
  /** Verified deforestation-free after the 31 December 2020 cut-off. null = not yet checked. */
  deforestationFree: boolean | null;
  legalityVerified: boolean | null;
  supplierId: string | null;
  batchIds: string[];
}

/** Due diligence statement (Article 4(2), Annex II). */
export interface DueDiligenceStatement {
  id: string;
  referenceNumber: string | null;
  verificationNumber: string | null;
  status: DdsStatus;
  operatorRole: EudrOperatorRole;
  activityType: EudrActivityType;
  commodity: EudrCommodity;
  hsCode: string;
  productDescription: string;
  netMassKg: number | null;
  countryOfProduction: string;
  upstreamReferences: string[];
  submittedAt: string | null;
  riskAssessmentId: string | null;
  batchIds: string[];
}

/** Risk mitigation measure (Article 11). */
export interface RiskMitigationMeasure {
  description: string;
  status: MitigationStatus;
  owner: string | null;
  dueDate: string | null;
}

/** Risk assessment (Article 10). */
export interface EudrRiskAssessment {
  id: string;
  batchId: string;
  countryRisk: CountryRiskLevel;
  criteria: Record<string, string>;
  conclusion: RiskConclusion;
  simplified: boolean;
  assessedBy: string | null;
  assessedAt: string | null;
  mitigations: RiskMitigationMeasure[];
}

export interface ComplianceEvidence {
  id: string;
  category: EvidenceCategory;
  title: string;
  status: EvidenceStatus;
  issuedBy: string | null;
  expiresAt: string | null;
  batchId: string | null;
  plotId: string | null;
  supplierId: string | null;
}

export interface EudrOverview {
  statements: DueDiligenceStatement[];
  plots: ProductionPlot[];
  riskAssessments: EudrRiskAssessment[];
  evidence: ComplianceEvidence[];
}
