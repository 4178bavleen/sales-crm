import { z } from 'zod'

export const createDirectSchema = z.object({
  recipientId: z.number().int().positive('Recipient is required'),
  body: z.string().trim().min(1).max(4000).optional(),
})

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(4000),
})

export const listConversationsSchema = z.object({
  search: z.string().trim().max(100).optional(),
})

export const listMessagesSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(80),
})

export const idParamSchema = z.coerce.number().int().positive()

export type CreateDirectInput = z.infer<typeof createDirectSchema>
export type SendMessageInput = z.infer<typeof sendMessageSchema>
export type ListConversationsInput = z.infer<typeof listConversationsSchema>
export type ListMessagesInput = z.infer<typeof listMessagesSchema>
