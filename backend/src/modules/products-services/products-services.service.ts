import { Prisma } from '../../generated/prisma/client.js'
import { prisma } from '../../config/database.js'
import { logAudit } from '../audit/audit.service.js'
import type {
  CreateProductServiceInput,
  UpdateProductServiceInput,
  ListProductServicesInput,
} from './products-services.validation.js'

export class ProductServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message)
    this.name = 'ProductServiceError'
  }
}

function serializeProductService<
  T extends { unitPrice: Prisma.Decimal | number | null },
>(item: T) {
  return {
    ...item,
    unitPrice:
      item.unitPrice !== null && item.unitPrice !== undefined
        ? Number(item.unitPrice)
        : null,
  }
}

async function ensureUniqueName(name: string, excludeId?: number) {
  const existing = await prisma.productService.findFirst({
    where: {
      name: {
        equals: name.trim(),
        mode: 'insensitive',
      },
      ...(excludeId !== undefined ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  })

  if (existing) {
    throw new ProductServiceError(
      'A product or service with this name already exists.',
      409,
    )
  }
}

export async function createProductService(
  input: CreateProductServiceInput,
  actorId?: number,
) {
  const name = input.name.trim()

  await ensureUniqueName(name)

  try {
    const item = await prisma.productService.create({
      data: {
        name,
        description: input.description ?? null,
        hsnCode: input.hsnCode?.trim() ?? null,
        unitPrice:
          input.unitPrice !== undefined && input.unitPrice !== null
            ? new Prisma.Decimal(input.unitPrice)
            : null,
        currency: input.currency || 'INR',
        type: input.type,
        isActive: input.isActive,
      },
    })

    const serialized = serializeProductService(item)

    void logAudit({
      actorId: actorId ?? null,
      action: 'CREATE',
      entityType: 'PRODUCT_SERVICE',
      entityId: item.id,
      after: {
        name: item.name,
        type: item.type,
        hsnCode: item.hsnCode,
        unitPrice: serialized.unitPrice,
        currency: item.currency,
        isActive: item.isActive,
        description: item.description,
      },
    })

    return serialized
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ProductServiceError(
        'A product or service with this name already exists.',
        409,
      )
    }

    throw error
  }
}

export async function getProductServices(
  input: ListProductServicesInput,
) {
  const { page, limit, search, isActive, type } = input

  const where: Prisma.ProductServiceWhereInput = {
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { hsnCode: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(isActive !== undefined
      ? { isActive: isActive === 'true' }
      : {}),
    ...(type !== undefined ? { type } : {}),
  }

  const [items, total] = await Promise.all([
    prisma.productService.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { id: 'desc' },
    }),
    prisma.productService.count({ where }),
  ])

  return {
    productServices: items.map(serializeProductService),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  }
}

export async function getProductServiceById(id: number) {
  const item = await prisma.productService.findUnique({
    where: { id },
  })

  if (!item) {
    throw new ProductServiceError('Product or service not found', 404)
  }

  return serializeProductService(item)
}

export async function updateProductService(
  id: number,
  input: UpdateProductServiceInput,
  actorId?: number,
) {
  const existing = await prisma.productService.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      type: true,
      hsnCode: true,
      unitPrice: true,
      currency: true,
      isActive: true,
      description: true,
    },
  })

  if (!existing) {
    throw new ProductServiceError('Product or service not found', 404)
  }

  if (input.name !== undefined) {
    await ensureUniqueName(input.name, id)
  }

  try {
    const item = await prisma.productService.update({
      where: { id },
      data: {
        ...(input.name !== undefined
          ? { name: input.name.trim() }
          : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.hsnCode !== undefined
          ? { hsnCode: input.hsnCode?.trim() || null }
          : {}),
        ...(input.unitPrice !== undefined
          ? {
              unitPrice:
                input.unitPrice !== null
                  ? new Prisma.Decimal(input.unitPrice)
                  : null,
            }
          : {}),
        ...(input.currency !== undefined
          ? { currency: input.currency }
          : {}),
        ...(input.type !== undefined
          ? { type: input.type }
          : {}),
        ...(input.isActive !== undefined
          ? { isActive: input.isActive }
          : {}),
      },
    })

    const serialized = serializeProductService(item)

    void logAudit({
      actorId: actorId ?? null,
      action: 'UPDATE',
      entityType: 'PRODUCT_SERVICE',
      entityId: id,
      before: {
        name: existing.name,
        type: existing.type,
        unitPrice: existing.unitPrice !== null ? Number(existing.unitPrice) : null,
        currency: existing.currency,
        isActive: existing.isActive,
        description: existing.description,
      },
      after: {
        name: item.name,
        type: item.type,
        unitPrice: serialized.unitPrice,
        currency: item.currency,
        isActive: item.isActive,
        description: item.description,
      },
    })

    return serialized
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ProductServiceError(
        'A product or service with this name already exists.',
        409,
      )
    }

    throw error
  }
}

export async function deleteProductService(id: number, actorId?: number) {
  const existing = await prisma.productService.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      type: true,
      _count: {
        select: {
          leads: true,
          deals: true,
        },
      },
    },
  })

  if (!existing) {
    throw new ProductServiceError('Product or service not found', 404)
  }

  if (existing._count.leads > 0 || existing._count.deals > 0) {
    throw new ProductServiceError(
      'This product or service is linked to leads or deals. Deactivate it instead.',
      409,
    )
  }

  await prisma.productService.delete({ where: { id } })

  void logAudit({
    actorId: actorId ?? null,
    action: 'DELETE',
    entityType: 'PRODUCT_SERVICE',
    entityId: id,
    before: {
      name: existing.name,
      type: existing.type,
    },
  })

  return { id, deleted: true }
}
