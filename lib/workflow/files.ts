import { createHash } from "node:crypto";
import type { AppSessionUser as Actor } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Tx } from "@/lib/workflow/context";
import { WorkflowError } from "@/lib/workflow/errors";
import { can } from "@/lib/workflow/permissions";
import { CHUNK_BYTES, MAX_FILE_BYTES } from "@/lib/workflow/upload-limits";

/*
 * Files are stored in Postgres in chunks, so uploads need no separate storage account and stay under the
 * hosting platform's request size limit. To move to R2 or S3 later, replace the chunk reads and writes in
 * this file. Everything else works with StoredFile ids.
 */

const TYPES: Record<string, { contentType: string; signature?: string }> = {
  pdf: { contentType: "application/pdf", signature: "25504446" },
  png: { contentType: "image/png", signature: "89504e47" },
  jpg: { contentType: "image/jpeg", signature: "ffd8ff" },
  jpeg: { contentType: "image/jpeg", signature: "ffd8ff" },
  docx: { contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", signature: "504b0304" },
  xlsx: { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", signature: "504b0304" },
  zip: { contentType: "application/zip", signature: "504b0304" },
  csv: { contentType: "text/csv" },
  geojson: { contentType: "application/geo+json" },
  json: { contentType: "application/json" },
  kml: { contentType: "application/vnd.google-earth.kml+xml" },
};

function typeOf(fileName: string) {
  const type = TYPES[fileName.split(".").pop()?.toLowerCase() ?? ""];
  if (!type) {
    throw new WorkflowError(`That file type is not accepted. Use one of: ${Object.keys(TYPES).join(", ")}.`);
  }
  return type;
}

function assertMayUpload(actor: Actor) {
  if (!can(actor.role, "uploadEvidence") && !can(actor.role, "manageBillsOfLading")) {
    throw new WorkflowError("Your role does not allow uploads.");
  }
}

export async function startUpload(actor: Actor, input: { fileName: unknown; sizeBytes: unknown }) {
  assertMayUpload(actor);
  const fileName = typeof input.fileName === "string" ? input.fileName.replace(/[\u0000-\u001f\u007f/\\]/g, "_").trim() : "";
  const sizeBytes = input.sizeBytes;
  if (!fileName || fileName.length > 200) {
    throw new WorkflowError("The file name is missing or longer than 200 characters.");
  }
  if (typeof sizeBytes !== "number" || !Number.isInteger(sizeBytes) || sizeBytes <= 0) {
    throw new WorkflowError("The file is empty.");
  }
  if (sizeBytes > MAX_FILE_BYTES) {
    throw new WorkflowError(`Files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MB.`);
  }
  const { contentType } = typeOf(fileName);

  // Clear this person's abandoned uploads, which were never attached to a record.
  await prisma.storedFile.deleteMany({
    where: {
      uploadedById: actor.id,
      evidenceId: null,
      ebdlRecordId: null,
      createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    },
  });

  const file = await prisma.storedFile.create({
    data: { fileName, contentType, sizeBytes, uploadedBy: actor.name, uploadedById: actor.id, organizationId: actor.operatorOrganizationId },
  });
  return { id: file.id, chunkBytes: CHUNK_BYTES, chunks: Math.ceil(sizeBytes / CHUNK_BYTES) };
}

async function ownUpload(actor: Actor, fileId: string) {
  const file = await prisma.storedFile.findFirst({
    where: { id: fileId, uploadedById: actor.id, organizationId: actor.operatorOrganizationId, status: "UPLOADING" },
  });
  if (!file) {
    throw new WorkflowError("That upload was not found or is already finished.");
  }
  return file;
}

export async function storeChunk(actor: Actor, fileId: string, index: number, data: Uint8Array) {
  const file = await ownUpload(actor, fileId);
  const chunks = Math.ceil(file.sizeBytes / CHUNK_BYTES);
  const expected = index === chunks - 1 ? file.sizeBytes - index * CHUNK_BYTES : CHUNK_BYTES;
  if (!Number.isInteger(index) || index < 0 || index >= chunks || data.byteLength !== expected) {
    throw new WorkflowError("Part of the file arrived incomplete. Please try again.");
  }
  const bytes = new Uint8Array(data);
  await prisma.storedFileChunk.upsert({
    where: { fileId_index: { fileId, index } },
    create: { fileId, index, data: bytes },
    update: { data: bytes },
  });
}

export async function finishUpload(actor: Actor, fileId: string) {
  const file = await ownUpload(actor, fileId);
  const hash = createHash("sha256");
  let size = 0;
  let head = "";
  for await (const chunk of readChunks(fileId)) {
    if (size === 0) {
      head = Buffer.from(chunk.subarray(0, 8)).toString("hex");
    }
    size += chunk.byteLength;
    hash.update(chunk);
  }
  if (size !== file.sizeBytes) {
    throw new WorkflowError("Part of the file is missing. Please upload it again.");
  }
  const { signature } = typeOf(file.fileName);
  if (signature && !head.startsWith(signature)) {
    throw new WorkflowError(`${file.fileName} does not look like a real ${file.fileName.split(".").pop()?.toUpperCase()} file.`);
  }
  const sha256 = hash.digest("hex");
  await prisma.storedFile.update({ where: { id: fileId, status: "UPLOADING" }, data: { status: "STORED", sha256 } });
  return { id: fileId, fileName: file.fileName, sha256 };
}

export async function* readChunks(fileId: string): AsyncGenerator<Uint8Array> {
  for (let index = 0; ; index += 1) {
    const chunk = await prisma.storedFileChunk.findUnique({ where: { fileId_index: { fileId, index } } });
    if (!chunk) {
      return;
    }
    yield chunk.data;
  }
}

/** Ties finished uploads to a record. Only the uploader can attach a file, and only once. */
export async function attachFiles(tx: Tx, actor: Actor, fileIds: string[], target: { evidenceId: string } | { ebdlRecordId: string }) {
  if (fileIds.length === 0) {
    return [];
  }
  const where = {
    id: { in: fileIds },
    organizationId: actor.operatorOrganizationId,
    uploadedById: actor.id,
    status: "STORED" as const,
    evidenceId: null,
    ebdlRecordId: null,
  };
  const { count } = await tx.storedFile.updateMany({ where, data: target });
  if (count !== fileIds.length) {
    throw new WorkflowError("One of the files did not finish uploading. Please add it again.");
  }
  const files = await tx.storedFile.findMany({ where: { id: { in: fileIds } }, orderBy: { createdAt: "asc" } });
  return files.map(({ id, fileName, sizeBytes, sha256 }) => ({ id, fileName, sizeBytes, sha256 }));
}
