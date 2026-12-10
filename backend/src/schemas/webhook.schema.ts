import { z } from 'zod';

export const incomingMessageSchema = z.object({
  message_id: z.string().trim().min(1).max(100),
  sender_phone: z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, 'Format nomor telepon tidak valid'),
  customer_name: z.string().trim().min(1).max(100),
  message_text: z.string().trim().min(1).max(5000),
  timestamp: z.iso.datetime({ offset: true }),
});

export type IncomingMessage = z.infer<typeof incomingMessageSchema>;
