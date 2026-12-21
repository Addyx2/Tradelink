import type { Prisma } from "@prisma/client";
import type { Actor } from "@/lib/actor";
import { prisma } from "@/lib/prisma";

/** Which attached files a person may download, following the records they can see. */
function readableFiles(actor: Actor): Prisma.StoredFileWhereInput {
  const inOrganization = { organizationId: actor.organizationId, status: "STORED" as const };
  switch (actor.role) {
    case "trademaster":
    case "trade_officer_compliance":
      return { ...inOrganization, OR: [{ evidenceId: { not: null } }, { ebdlRecordId: { not: null } }] };
    case "trade_officer_inspection":
      return { ...inOrganization, evidenceId: { not: null } };
    case "supplier":
      return { ...inOrganization, evidence: { supplierId: actor.supplierId ?? "" } };
    case "client":
      // Clients get the bill of lading for their own shipment, and only once it has been released.
      return {
        ...inOrganization,
        ebdlRecord: { shipments: { some: { clientOrganizationId: actor.loginOrganizationId, releasedAt: { not: null } } } },
      };
  }
}

export function findReadableFile(actor: Actor, id: string) {
  return prisma.storedFile.findFirst({ where: { AND: [readableFiles(actor), { id }] } });
}
