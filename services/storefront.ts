import { Prisma } from "@prisma/client";
import { AccessError, tenantAccess, type Actor } from "@/lib/auth/access";
import { digest } from "@/lib/confirmation/security";
import { decodeImageDataUrl } from "@/lib/image-data";
import { storeLogoLimit } from "@/lib/management/config";
import { money, normalizedPhone, OrderInputError } from "@/lib/orders/rules";
import { productPhotoLimit, productPhotoTypes } from "@/lib/product-photo";
import { prisma, withCompany } from "@/repositories/database";
import { queueConfirmation } from "./automation-intents";
import { insertOrder, lockReference, parseOrder } from "./orders";

const storeFields = { id: true, name: true, city: true } as const;
const productFields = { id: true, name: true, description: true, imageUrl: true, photoType: true, price: true, active: true } as const;
const photoFields = { photoType: true, photoBytes: true } as const;
const catalogueOrder = [{ name: "asc" }, { id: "asc" }] as const;
const validId = /^[A-Za-z0-9_-]{1,120}$/;

type StorePage = Prisma.StoreGetPayload<{ select: typeof storeFields }>;
type Product = Prisma.StoreProductGetPayload<{ select: typeof productFields }>;
export type CatalogueProduct = Omit<Product, "price" | "photoType"> & { price: string; hasPhoto: boolean };

function displayProduct({ photoType, price, ...product }: Product): CatalogueProduct {
  return { ...product, price: price.toFixed(2), hasPhoto: photoType !== null };
}

function imageResponse(image: { type: string; data: Uint8Array } | null) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (!image) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(image.data), {
    headers: { ...headers, "Content-Type": image.type },
  });
}

function photoResponse(photo: { photoType: string | null; photoBytes: Uint8Array | null } | null) {
  return imageResponse(photo?.photoType && photo.photoBytes ? { type: photo.photoType, data: photo.photoBytes } : null);
}

export function listStorefronts(after: unknown) {
  const cursor = typeof after === "string" && validId.test(after) ? after : "";
  return prisma.$queryRaw<StorePage[]>`SELECT * FROM public.sellflow_list_storefronts(${cursor})`;
}

async function publishedCompany(storeId: string) {
  if (!validId.test(storeId)) return null;
  const [store] = await prisma.$queryRaw<{ companyId: string }[]>`SELECT * FROM public.sellflow_storefront_scope(${storeId})`;
  return store?.companyId ?? null;
}

export async function storefront(storeId: string) {
  const companyId = await publishedCompany(storeId);
  if (!companyId) return null;
  return withCompany(companyId, async (tx) => {
    const store = await tx.store.findFirst({
      where: { id: storeId, companyId, active: true, storefrontPublished: true },
      select: { ...storeFields, logoUrl: true },
    });
    if (!store) return null;
    const products = await tx.storeProduct.findMany({
      where: { companyId, storeId, active: true }, select: productFields, orderBy: [...catalogueOrder],
    });
    const { logoUrl, ...profile } = store;
    const logoSrc = logoUrl?.startsWith("data:") ? `/api/boutiques/${encodeURIComponent(store.id)}/logo` : logoUrl;
    return { ...profile, logoSrc, products: products.map(displayProduct) };
  });
}

export async function publicStoreLogo(storeId: string) {
  const companyId = await publishedCompany(storeId);
  if (!companyId) return imageResponse(null);
  return withCompany(companyId, async (tx) => {
    const store = await tx.store.findFirst({
      where: { id: storeId, companyId, active: true, storefrontPublished: true },
      select: { logoUrl: true },
    });
    return imageResponse(decodeImageDataUrl(store?.logoUrl, storeLogoLimit));
  });
}

export async function publicProductPhoto(storeId: string, productId: string) {
  const companyId = validId.test(productId) ? await publishedCompany(storeId) : null;
  if (!companyId) return photoResponse(null);
  return withCompany(companyId, async (tx) => photoResponse(await tx.storeProduct.findFirst({
    where: {
      id: productId, companyId, storeId, active: true,
      store: { active: true, storefrontPublished: true },
    },
    select: photoFields,
  })));
}

function catalogAccess<T>(actor: Actor, companyId: string, storeId: string,
  work: (tx: Prisma.TransactionClient, store: { storefrontPublished: boolean; active: boolean }) => Promise<T>) {
  return tenantAccess(actor, companyId, ["MERCHANT"], async (tx) => {
    const store = await tx.store.findUnique({
      where: { companyId_id: { companyId, id: storeId } }, select: { active: true, storefrontPublished: true },
    });
    if (!store) throw new AccessError(404, "Boutique introuvable.");
    return work(tx, store);
  });
}

export function manageCatalogue(actor: Actor, companyId: string, storeId: string) {
  return catalogAccess(actor, companyId, storeId, async (tx, store) => {
    const { storefrontApproval } = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { storefrontApproval: true } });
    const products = await tx.storeProduct.findMany({
      where: { companyId, storeId }, select: productFields, orderBy: [...catalogueOrder],
    });
    return { published: store.storefrontPublished, active: store.active, approval: storefrontApproval, products: products.map(displayProduct) };
  });
}

export function privateProductPhoto(actor: Actor, companyId: string, storeId: string, productId: string) {
  return catalogAccess(actor, companyId, storeId, async (tx) => photoResponse(await tx.storeProduct.findFirst({
    where: { id: productId, companyId, storeId }, select: photoFields,
  })));
}

export function setPublication(actor: Actor, companyId: string, storeId: string, published: unknown) {
  if (typeof published !== "boolean") throw new AccessError(400, "État de publication invalide.");
  return catalogAccess(actor, companyId, storeId, async (tx) => {
    if (published) {
      const { storefrontApproval } = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { storefrontApproval: true } });
      if (storefrontApproval !== "APPROVED") throw new AccessError(409, "La publication nécessite l’approbation de l’administrateur.");
    }
    const change = await tx.store.updateMany({
      where: { id: storeId, companyId, ...(published ? { active: true } : {}) },
      data: { storefrontPublished: published },
    });
    if (!change.count) throw new AccessError(409, "Activez la boutique avant de publier sa vitrine.");
    return { published };
  });
}

function productPrice(value: unknown) {
  try {
    return money(value, "Prix unitaire", true);
  } catch (error) {
    if (error instanceof OrderInputError) throw new AccessError(400, error.message);
    throw error;
  }
}

function productImageUrl(value: unknown) {
  if (value === undefined) return undefined;
  if (value === null || (typeof value === "string" && !value.trim())) return null;
  if (typeof value === "string" && value.length <= 2048) {
    const src = value.trim();
    if (/^\/catalogue\/[a-z0-9-]+\.(?:webp|png|jpe?g|avif)$/.test(src)) return src;
    if (URL.canParse(src)) {
      const url = new URL(src);
      if (url.protocol === "https:" && !url.username && !url.password && url.href.length <= 2048) return url.href;
    }
  }
  throw new AccessError(400, "Saisissez un lien HTTPS valide pour la photo.");
}

function productPhotoInput(body: Record<string, unknown>) {
  if (body.photoFile !== undefined && body.photoFile !== null) {
    const photo = decodeImageDataUrl(body.photoFile, productPhotoLimit);
    if (!photo || !productPhotoTypes.includes(photo.type)) {
      throw new AccessError(400, "Choisissez une photo JPEG, PNG ou WebP de 2 Mio maximum.");
    }
    return { imageUrl: null, photoType: photo.type, photoBytes: photo.data };
  }
  const imageUrl = productImageUrl(body.imageUrl);
  const replace = body.photoFile === null || imageUrl !== undefined;
  return { imageUrl, photoType: replace ? null : undefined, photoBytes: replace ? null : undefined };
}

export function saveProduct(actor: Actor, companyId: string, storeId: string, body: Record<string, unknown>, productId?: string) {
  return catalogAccess(actor, companyId, storeId, async (tx) => {
    const { name, description, active } = body;
    if (typeof name !== "string" || !name.trim() || name.trim().length > 160 || name.includes("\u0000") ||
        typeof description !== "string" || description.trim().length > 1000 || description.includes("\u0000") ||
        typeof active !== "boolean") {
      throw new AccessError(400, "Vérifiez le nom, la description et la disponibilité du produit.");
    }
    const data = {
      name: name.trim(), description: description.trim() || null, price: productPrice(body.price),
      ...productPhotoInput(body), active,
    };
    if (!productId) return displayProduct(await tx.storeProduct.create({
      data: { ...data, companyId, storeId }, select: productFields,
    }));
    const where = { companyId, storeId, id: productId };
    const saved = await tx.storeProduct.updateMany({ where, data });
    if (!saved.count) throw new AccessError(404, "Produit introuvable.");
    return displayProduct(await tx.storeProduct.findFirstOrThrow({ where, select: productFields }));
  });
}

function checkoutLines(value: unknown) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) {
    throw new AccessError(400, "Ajoutez entre 1 et 50 produits.");
  }
  const items = new Map<string, { quantity: number; price: string }>();
  for (const row of value) {
    if (!row || typeof row.productId !== "string" || !validId.test(row.productId) || items.has(row.productId) ||
        !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 99) {
      throw new AccessError(400, "Vérifiez les produits et les quantités.");
    }
    items.set(row.productId, { quantity: row.quantity, price: productPrice(row.price) });
  }
  return items;
}

export async function checkout(actor: Actor, storeId: string, body: Record<string, unknown>) {
  if (actor.isPlatformAdmin) throw new AccessError(403, "Utilisez un compte client pour passer commande.");
  if (!actor.emailVerified || !actor.email) throw new AccessError(403, "Un compte avec une adresse e-mail vérifiée est requis.");
  const email = actor.email;
  const { checkoutId } = body;
  if (typeof checkoutId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(checkoutId)) {
    throw new AccessError(400, "Identifiant de commande invalide.");
  }
  const companyId = await publishedCompany(storeId);
  if (!companyId) throw new AccessError(404, "Boutique indisponible.");

  const clientUserId = actor.id;
  const key = { companyId, storeId, clientUserId, checkoutId: checkoutId.toLowerCase() };
  return withCompany(companyId, async (tx) => {
    const open = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM public."Store" WHERE id = ${storeId} AND "companyId" = ${companyId}
        AND active AND "storefrontPublished" FOR SHARE`;
    if (!open.length) throw new AccessError(404, "Boutique indisponible.");
    const items = checkoutLines(body.items);
    const lockKey = JSON.stringify([clientUserId, key.checkoutId]);
    const text = (value: unknown) => typeof value === "string" ? value.trim() : null;
    const checkoutFingerprint = digest(JSON.stringify([
      lockKey, email, text(body.name), normalizedPhone(text(body.phone) ?? ""), text(body.address), text(body.city),
      [...items].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0),
    ]));
    await lockReference(tx, companyId, storeId, lockKey);
    const existing = await tx.order.findUnique({
      where: { companyId_storeId_clientUserId_checkoutId: key }, select: { reference: true, checkoutFingerprint: true },
    });
    if (existing) {
      if (existing.checkoutFingerprint !== checkoutFingerprint) {
        throw new AccessError(409, "Une commande est déjà enregistrée pour cet envoi. Vérifiez-la dans Mes commandes avant d’en passer une autre.");
      }
      return { reference: existing.reference };
    }
    const products = await tx.$queryRaw<{ id: string; name: string; price: Prisma.Decimal }[]>`
      SELECT id, name, price FROM public."StoreProduct" WHERE "companyId" = ${companyId} AND "storeId" = ${storeId}
        AND active AND id IN (${Prisma.join([...items.keys()])}) ORDER BY id FOR SHARE`;
    if (products.length !== items.size) throw new AccessError(409, "Un produit est indisponible. Actualisez la vitrine.");

    let total = new Prisma.Decimal(0);
    const lines = products.map(({ id, name, price }) => {
      const item = items.get(id)!;
      const unitPrice = price.toFixed(2);
      if (item.price !== unitPrice) throw new AccessError(409, "Un prix a changé. Actualisez la vitrine.");
      total = total.plus(price.times(item.quantity));
      return { label: name, quantity: item.quantity, unitPrice };
    });
    const input = parseOrder({
      name: body.name, phone: body.phone, address: body.address, city: body.city,
      email, items: lines, codAmount: total.toFixed(2),
    });
    const bucket = "checkout:" + digest(clientUserId);
    const [{ allowed }] = await tx.$queryRaw<{ allowed: boolean }[]>`
      SELECT public.sellflow_confirmation_limit(${bucket}, 12) AS allowed`;
    if (!allowed) throw new AccessError(429, "Trop de commandes récentes. Réessayez dans une minute.");

    const order = await insertOrder(tx, { company: { id: companyId }, membership: null }, storeId, input, "STOREFRONT", {
      clientUserId, checkoutId: key.checkoutId, checkoutFingerprint,
    });
    await queueConfirmation(tx, { companyId, storeId, orderId: order.id }, "EMAIL");
    return { reference: order.reference };
  });
}
