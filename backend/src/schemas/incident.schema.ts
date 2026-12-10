import { z } from 'zod';

const categoryEnum = z.enum([
  'BUG_TECHNICAL',
  'BILLING',
  'FEATURE_REQUEST',
  'GENERAL_INQUIRY',
]);

const urgencyEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

const aiStatusEnum = z.enum([
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
]);

const syncStatusFilterEnum = z.enum([
  'failed',
  'success',
  'skipped',
  'pending',
]);

export const incidentIdSchema = z
  .string()
  .regex(/^\d+$/, 'ID incident tidak valid')
  .transform((value) => BigInt(value));

export const listIncidentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  urgency: urgencyEnum.optional(),
  category: categoryEnum.optional(),
  aiStatus: aiStatusEnum.optional(),
  syncStatus: syncStatusFilterEnum.optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

export const updateIncidentCategorySchema = z
  .object({
    category: categoryEnum.optional(),
    urgency: urgencyEnum.optional(),
  })
  .refine(
    (data) => data.category !== undefined || data.urgency !== undefined,
    { message: 'Minimal salah satu field category/urgency harus diisi' },
  );

export const retrySyncSchema = z.object({
  channels: z
    .array(z.enum(['NOTION', 'WHATSAPP']))
    .min(1)
    .optional(),
});

export type ListIncidentsQuery = z.infer<typeof listIncidentsQuerySchema>;
export type UpdateIncidentCategoryInput = z.infer<
  typeof updateIncidentCategorySchema
>;
