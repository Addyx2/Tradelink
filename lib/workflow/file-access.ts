import { documentScope, evidenceScope } from "@/lib/access";
import type { AppSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** A file is readable by whoever can see the evidence or bill of lading it is attached to. */
export function findReadableFile(user: AppSessionUser, id: string) {
  return prisma.storedFile.findFirst({
    where: { id, status: "STORED", OR: [{ evidence: evidenceScope(user) }, { ebdlRecord: documentScope(user) }] },
  });
}
