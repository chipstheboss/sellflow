import { createHash } from "node:crypto";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { csvOrder, parseCsv } from "@/lib/orders/csv";
import { OrderInputError } from "@/lib/orders/rules";
import { activeStore, insertOrder, isUniqueError, lockReference } from "./orders";

export function importReport(actor: Actor, companyId: string, batchId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const batch = await tx.importBatch.findFirst({
      where: { companyId, id: batchId },
      select: {
        id: true, storeId: true, fileName: true, status: true, createdAt: true, completedAt: true,
        rows: {
          orderBy: { rowNumber: "asc" },
          select: { rowNumber: true, status: true, externalReference: true, errorCode: true, order: { select: { id: true, reference: true } } },
        },
      },
    });
    if (!batch) throw new AccessError(404, "Lot d’import introuvable.");
    return batch;
  });
}

export function recentImports(actor: Actor, companyId: string) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx, context) => ({
    ...context,
    stores: await tx.store.findMany({ where: { companyId, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    batches: await tx.importBatch.findMany({
      where: { companyId },
      select: { id: true, fileName: true, status: true, createdAt: true, store: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 30,
    }),
  }));
}

export async function importOrders(actor: Actor, companyId: string, body: Record<string, unknown>) {
  const { storeId, csv, batchId } = body;
  if (typeof storeId !== "string" || typeof csv !== "string" || Buffer.byteLength(csv) > 512 * 1024 ||
    (batchId !== undefined && typeof batchId !== "string")) {
    throw new AccessError(400, "Choisissez une boutique et un fichier CSV de 512 Kio maximum.");
  }
  let rows: ReturnType<typeof parseCsv>;
  try { rows = parseCsv(csv); } catch (error) {
    if (error instanceof OrderInputError) throw new AccessError(400, error.message);
    throw error;
  }
  const hash = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  const identity = await tenantAccess(actor, companyId, ["MERCHANT"], async (tx, context) => {
    const byHash = { companyId_storeId_idempotencyKey: { companyId, storeId, idempotencyKey: hash } };
    let batch = batchId
      ? await tx.importBatch.findUnique({ where: { companyId_storeId_id: { companyId, storeId, id: batchId } } })
      : await tx.importBatch.findUnique({ where: byHash });
    if (batchId && !batch) throw new AccessError(404, "Lot d’import introuvable.");
    if (!batch) {
      await activeStore(tx, companyId, storeId);
      await tx.importBatch.createMany({
        data: {
          companyId, storeId, submittedByMembershipId: context.membership.id,
          fileName: typeof body.fileName === "string" ? body.fileName.slice(0, 200) || "commandes.csv" : "commandes.csv",
          idempotencyKey: hash, status: "PROCESSING",
        }, skipDuplicates: true,
      });
      batch = await tx.importBatch.findUniqueOrThrow({ where: byHash });
      const id = batch.id;
      await tx.importRow.createMany({
        data: rows.map(({ rowNumber, cells }) => ({ companyId, storeId, batchId: id, rowNumber, payload: cells })),
        skipDuplicates: true,
      });
    }
    const previous = await tx.importRow.findMany({ where: { companyId, storeId, batchId: batch.id }, orderBy: { rowNumber: "asc" } });
    if (previous.length !== rows.length || previous.some((prior, i) => prior.rowNumber !== rows[i].rowNumber ||
      (prior.status === "ACCEPTED" && prior.payload !== null && JSON.stringify(prior.payload) !== JSON.stringify(rows[i].cells)))) {
      throw new AccessError(409, "Conservez le nombre, l’ordre et le contenu des lignes déjà acceptées dans le lot.");
    }
    return batch.id;
  });

  for (const row of rows) {
    const processRow = (duplicateOnly = false) => tenantAccess(actor, companyId, ["MERCHANT"], async (tx, context) => {
      const [stored] = await tx.$queryRaw<{ status: string; payload: unknown }[]>`
        SELECT status, payload FROM public."ImportRow" WHERE "companyId" = ${companyId} AND "storeId" = ${storeId}
          AND "batchId" = ${identity} AND "rowNumber" = ${row.rowNumber} FOR UPDATE`;
      if (!stored) throw new AccessError(404, "Ligne d’import introuvable.");
      if (stored.status === "ACCEPTED") {
        if (stored.payload !== null && JSON.stringify(stored.payload) !== JSON.stringify(row.cells)) {
          throw new AccessError(409, "Une ligne acceptée a été modifiée.");
        }
        return;
      }
      const where = { companyId_storeId_batchId_rowNumber: { companyId, storeId, batchId: identity, rowNumber: row.rowNumber } };
      const externalReference = row.cells[0]?.trim().slice(0, 120) || null;
      const base = { externalReference, payload: row.cells };
      try {
        const input = csvOrder(row.cells);
        await activeStore(tx, companyId, storeId);
        await lockReference(tx, companyId, storeId, input.externalReference);
        if (duplicateOnly || (input.externalReference && await tx.order.findUnique({
          where: { companyId_storeId_externalReference: { companyId, storeId, externalReference: input.externalReference } },
          select: { id: true },
        }))) {
          await tx.importRow.update({ where, data: { ...base, status: "DUPLICATE", errorCode: "Référence externe déjà utilisée." } });
          return;
        }
        const order = await insertOrder(tx, context, storeId, input, "CSV");
        await tx.importRow.update({ where, data: { ...base, status: "ACCEPTED", orderId: order.id, errorCode: null } });
      } catch (error) {
        if (!(error instanceof OrderInputError)) throw error;
        await tx.importRow.update({ where, data: { ...base, status: "REJECTED", errorCode: error.message } });
      }
    });
    try { await processRow(); } catch (error) {
      if (!isUniqueError(error) || !row.cells[0]?.trim()) throw error;
      await processRow(true);
    }
  }

  await tenantAccess(actor, companyId, ["MERCHANT"], (tx) => tx.importBatch.update({
    where: { id: identity }, data: { status: "COMPLETED", completedAt: new Date() },
  }));
  return importReport(actor, companyId, identity);
}
