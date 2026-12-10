import type {
  AiStatus,
  Category,
  Incident,
  Prisma,
  Urgency,
} from '../../generated/client.js';
import { prisma } from '../db/prisma.js';

export interface IncidentListFilters {
  page: number;
  limit: number;
  urgency?: Urgency;
  category?: Category;
  aiStatus?: AiStatus;
  syncStatus?: 'failed' | 'success' | 'skipped' | 'pending';
  search?: string;
}

export interface IncidentListResult {
  items: Incident[];
  total: number;
}

export const incidentRepository = {
  findByMessageId(messageId: string) {
    return prisma.incident.findUnique({ where: { messageId } });
  },

  findById(id: bigint) {
    return prisma.incident.findUnique({ where: { id } });
  },

  create(data: Prisma.IncidentCreateInput) {
    return prisma.incident.create({ data });
  },

  update(id: bigint, data: Prisma.IncidentUpdateInput) {
    return prisma.incident.update({ where: { id }, data });
  },

  async list(filters: IncidentListFilters): Promise<IncidentListResult> {
    const where: Prisma.IncidentWhereInput = {};

    if (filters.urgency) {
      where.urgency = filters.urgency;
    }
    if (filters.category) {
      where.category = filters.category;
    }
    if (filters.aiStatus) {
      where.aiStatus = filters.aiStatus;
    }

    const and: Prisma.IncidentWhereInput[] = [];

    if (filters.syncStatus === 'failed') {
      and.push({
        OR: [{ notionStatus: 'FAILED' }, { whatsappStatus: 'FAILED' }],
      });
    } else if (filters.syncStatus === 'success') {
      and.push({
        OR: [{ notionStatus: 'SUCCESS' }, { whatsappStatus: 'SUCCESS' }],
      });
    } else if (filters.syncStatus === 'skipped') {
      and.push({ notionStatus: 'SKIPPED', whatsappStatus: 'SKIPPED' });
    } else if (filters.syncStatus === 'pending') {
      and.push({
        OR: [{ notionStatus: 'PENDING' }, { whatsappStatus: 'PENDING' }],
      });
    }

    if (filters.search) {
      and.push({
        OR: [
          { customerName: { contains: filters.search } },
          { senderPhone: { contains: filters.search } },
          { messageText: { contains: filters.search } },
          { messageId: { contains: filters.search } },
        ],
      });
    }

    if (and.length > 0) {
      where.AND = and;
    }

    const [items, total] = await Promise.all([
      prisma.incident.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      prisma.incident.count({ where }),
    ]);

    return { items, total };
  },

  findOldestPending() {
    return prisma.incident.findFirst({
      where: { aiStatus: 'PENDING' },
      orderBy: { createdAt: 'asc' },
    });
  },

  markProcessing(id: bigint) {
    return prisma.incident.updateMany({
      where: { id, aiStatus: 'PENDING' },
      data: { aiStatus: 'PROCESSING' },
    });
  },

  markFailed(id: bigint, errorMessage: string) {
    return prisma.incident.update({
      where: { id },
      data: { aiStatus: 'FAILED', lastError: errorMessage },
    });
  },

  resetStuckProcessing(olderThan: Date) {
    return prisma.incident.updateMany({
      where: {
        aiStatus: 'PROCESSING',
        updatedAt: { lt: olderThan },
      },
      data: { aiStatus: 'PENDING' },
    });
  },
};
