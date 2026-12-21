import type { UserRole } from "@/lib/types";

/** What each role may change. Reading is governed separately by lib/access.ts. */
export const permissions = {
  manageSuppliers: ["trademaster", "trade_officer_compliance"],
  manageBatches: ["trademaster", "trade_officer_compliance"],
  addPlots: ["trademaster", "trade_officer_compliance", "supplier"],
  checkPlots: ["trade_officer_compliance"],
  uploadEvidence: ["trademaster", "trade_officer_compliance", "trade_officer_inspection", "supplier"],
  reviewEvidence: ["trade_officer_compliance"],
  assessRisk: ["trade_officer_compliance"],
  manageStatements: ["trade_officer_compliance"],
  approveBatch: ["trade_officer_compliance"],
  manageShipments: ["trademaster"],
  updateShipmentStatus: ["trademaster", "trade_officer_inspection"],
  manageBillsOfLading: ["trademaster", "trade_officer_compliance"],
  releaseShipment: ["trademaster"],
  viewAuditLog: ["trademaster", "trade_officer_compliance"],
} satisfies Record<string, UserRole[]>;

export type Permission = keyof typeof permissions;

export function can(role: UserRole, permission: Permission): boolean {
  return (permissions[permission] as UserRole[]).includes(role);
}
