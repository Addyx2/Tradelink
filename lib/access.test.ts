import { describe, expect, it } from "vitest";
import {
  batchScope,
  documentScope,
  evidenceScope,
  plotScope,
  riskAssessmentScope,
  roleAccess,
  shipmentScope,
  statementScope,
  supplierScope,
} from "./access";
import type { AppSessionUser } from "./auth";
import type { UserRole } from "./types";

const scopes = { batchScope, documentScope, evidenceScope, plotScope, riskAssessmentScope, shipmentScope, statementScope, supplierScope };
const nothing = { id: { in: [] } };

function userWith(role: UserRole): AppSessionUser {
  const isPartner = role === "supplier" || role === "client";
  return {
    id: "user",
    name: "User",
    email: "user@example.com",
    role,
    organizationId: isPartner ? "partner-org" : "operator-org",
    organizationName: "Org",
    operatorOrganizationId: "operator-org",
    supplierId: null,
  };
}

describe("record filters", () => {
  const cases = roleAccess.dashboard.flatMap((role) => Object.entries(scopes).map(([name, scope]) => ({ role, name, scope })));

  it.each(cases)("$name limits a $role to their own organization", ({ role, scope }) => {
    const user = userWith(role);
    const filter = scope(user);

    if (JSON.stringify(filter) !== JSON.stringify(nothing)) {
      expect(JSON.stringify(filter)).toContain(user.organizationId);
    }
  });

  it("never gives partners the trading organization's full records", () => {
    for (const role of ["supplier", "client"] as const) {
      for (const scope of Object.values(scopes)) {
        expect(JSON.stringify(scope(userWith(role)))).not.toContain("operator-org");
      }
    }
  });

  it("hides shipments and documents from suppliers, and suppliers and EUDR records from clients", () => {
    expect([shipmentScope, documentScope].map((scope) => scope(userWith("supplier")))).toEqual([nothing, nothing]);
    expect([supplierScope, statementScope, plotScope, evidenceScope].map((scope) => scope(userWith("client")))).toEqual(Array(4).fill(nothing));
  });

  it("hides unreleased documents from clients", () => {
    expect(documentScope(userWith("client"))).toMatchObject({ status: { not: "AWAITING_RELEASE" } });
  });
});
