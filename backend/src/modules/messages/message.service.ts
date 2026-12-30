import { prisma } from '../../config/database.js'
import { AppError } from '../../common/errors/AppErrors.js'
import { emitToUser, emitToUsers } from '../../realtime/socket.js'
import { syncModulePermissions } from '../permission/permission.service.js'
import type {
  CreateDirectInput,
  ListConversationsInput,
  ListMessagesInput,
} from './message.validation.js'

export class MessageServiceError extends AppError {
  constructor(message: string, statusCode = 400) {
    super(statusCode, message)
    this.name = 'MessageServiceError'
  }
}

const participantUserSelect = {
  id: true,
  name: true,
  email: true,
  role: { select: { id: true, name: true } },
  employeeProfile: {
    select: {
      employeeCode: true,
      avatarPath: true,
      department: { select: { id: true, name: true } },
      designation: { select: { id: true, name: true } },
    },
  },
} as const

/**
 * Ensures `messages.view` and `messages.send` exist in RBAC.
 * Non-ADMIN defaults are seeded only when newly created so manual Roles & Permissions edits persist.
 */
export async function ensureMessagePermissions(): Promise<void> {
  try {
    await prisma.permission.deleteMany({
      where: { code: 'messages.broadcast' },
    })

    const definitions = [
      ['messages.view', 'View direct messages'],
      ['messages.send', 'Send direct messages and replies to team members'],
    ] as const

    const { newlyCreatedPermissions } = await syncModulePermissions(definitions)
    if (newlyCreatedPermissions.length === 0) return

    const nonAdminRoles = await prisma.role.findMany({
      where: { name: { not: 'ADMIN' } },
      select: { id: true },
    })

    const grants: Array<{ roleId: number; permissionId: number }> = []
    for (const perm of newlyCreatedPermissions) {
      for (const role of nonAdminRoles) {
        grants.push({ roleId: role.id, permissionId: perm.id })
      }
    }

    if (grants.length > 0) {
      await prisma.rolePermission.createMany({
        data: grants,
        skipDuplicates: true,
      })
    }
  } catch (err) {
    console.warn('Could not auto-seed message permissions:', err)
  }
}

function serializeUser(u: any) {
  if (!u) return null
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role?.name || null,
    employeeCode: u.employeeProfile?.employeeCode || null,
    avatarPath: u.employeeProfile?.avatarPath || null,
    department: u.employeeProfile?.department?.name || null,
    designation: u.employeeProfile?.designation?.name || null,
  }
}

function serializeMessage(m: any) {
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    body: m.body,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
    sender: serializeUser(m.sender),
  }
}

async function computeUnreadForParticipant(
  conversationId: number,
  userId: number,
  lastReadAt: Date | null,
) {
  return prisma.message.count({
    where: {
      conversationId,
      deletedAt: null,
      senderId: { not: userId },
      ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
    },
  })
}

export async function getMessagingOptions(currentUserId: number) {
  const users = await prisma.user.findMany({
    where: { deletedAt: null, isActive: true, id: { not: currentUserId } },
    select: participantUserSelect,
    orderBy: { name: 'asc' },
  })

  return {
    users: users.map(serializeUser),
  }
}

export async function getUnreadMessagesCount(userId: number) {
  const memberships = await prisma.conversationParticipant.findMany({
    where: {
      userId,
      conversation: { type: 'DIRECT' },
    },
    select: { conversationId: true, lastReadAt: true },
  })

  if (memberships.length === 0) return 0

  const counts = await Promise.all(
    memberships.map((m) =>
      computeUnreadForParticipant(m.conversationId, userId, m.lastReadAt),
    ),
  )

  return counts.reduce((acc, c) => acc + c, 0)
}

export async function listConversations(
  userId: number,
  input: ListConversationsInput,
) {
  const where: any = {
    type: 'DIRECT',
    participants: { some: { userId } },
  }

  if (input.search?.trim()) {
    const q = input.search.trim()
    where.OR = [
      {
        participants: {
          some: {
            userId: { not: userId },
            user: {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
                { role: { name: { contains: q, mode: 'insensitive' } } },
                {
                  employeeProfile: {
                    OR: [
                      { employeeCode: { contains: q, mode: 'insensitive' } },
                      { department: { name: { contains: q, mode: 'insensitive' } } },
                      { designation: { name: { contains: q, mode: 'insensitive' } } },
                    ],
                  },
                },
              ],
            },
          },
        },
      },
      {
        messages: {
          some: {
            deletedAt: null,
            body: { contains: q, mode: 'insensitive' },
          },
        },
      },
    ]
  }

  const conversations = await prisma.conversation.findMany({
    where,
    orderBy: { lastMessageAt: 'desc' },
    include: {
      participants: {
        include: { user: { select: participantUserSelect } },
      },
      messages: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { sender: { select: participantUserSelect } },
      },
    },
  })

  const serialized = await Promise.all(
    conversations.map(async (conv) => {
      const selfPart = conv.participants.find((p) => p.userId === userId)
      const unreadCount = await computeUnreadForParticipant(
        conv.id,
        userId,
        selfPart?.lastReadAt ?? null,
      )
      const otherParticipants = conv.participants
        .filter((p) => p.userId !== userId)
        .map((p) => serializeUser(p.user))
      const peer = otherParticipants[0] ?? null
      const lastMsg = conv.messages[0] ? serializeMessage(conv.messages[0]) : null

      return {
        id: conv.id,
        type: conv.type,
        title: peer?.name || 'Direct Message',
        lastMessageAt: conv.lastMessageAt.toISOString(),
        createdAt: conv.createdAt.toISOString(),
        peer,
        lastMessage: lastMsg,
        unreadCount,
      }
    }),
  )

  const totalUnread = serialized.reduce((acc, c) => acc + c.unreadCount, 0)
  return { conversations: serialized, totalUnread }
}

export async function getOrCreateDirectConversation(
  currentUserId: number,
  input: CreateDirectInput,
) {
  if (input.recipientId === currentUserId) {
    throw new MessageServiceError('Cannot start a direct chat with yourself', 400)
  }

  const recipient = await prisma.user.findFirst({
    where: { id: input.recipientId, deletedAt: null, isActive: true },
    select: { id: true, name: true },
  })
  if (!recipient) {
    throw new MessageServiceError('Recipient employee not found or inactive', 404)
  }

  const existing = await prisma.conversation.findFirst({
    where: {
      type: 'DIRECT',
      AND: [
        { participants: { some: { userId: currentUserId } } },
        { participants: { some: { userId: input.recipientId } } },
      ],
    },
    select: { id: true },
  })

  const now = new Date()
  let conversationId = existing?.id

  if (!conversationId) {
    const created = await prisma.conversation.create({
      data: {
        type: 'DIRECT',
        createdById: currentUserId,
        lastMessageAt: now,
        participants: {
          create: [
            { userId: currentUserId, lastReadAt: now },
            { userId: input.recipientId },
          ],
        },
      },
      select: { id: true },
    })
    conversationId = created.id
  }

  if (input.body?.trim()) {
    await sendMessageToConversation(currentUserId, conversationId, input.body.trim())
  }

  return getConversationMessages(currentUserId, conversationId, { page: 1, limit: 80 })
}

async function assertParticipant(conversationId: number, userId: number) {
  const participant = await prisma.conversationParticipant.findFirst({
    where: {
      conversationId,
      userId,
      conversation: { type: 'DIRECT' },
    },
  })
  if (!participant) {
    throw new MessageServiceError('Conversation not found or access denied', 404)
  }
  return participant
}

export async function getConversationMessages(
  userId: number,
  conversationId: number,
  query: ListMessagesInput,
) {
  await assertParticipant(conversationId, userId)

  const now = new Date()
  await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: now },
  })
  emitToUser(userId, 'conversation:read', {
    conversationId,
    userId,
    readAt: now.toISOString(),
  })

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      participants: {
        include: { user: { select: participantUserSelect } },
      },
    },
  })

  if (!conversation) {
    throw new MessageServiceError('Conversation not found', 404)
  }

  const total = await prisma.message.count({
    where: { conversationId, deletedAt: null },
  })
  const skip = Math.max(0, total - query.page * query.limit)
  const take = Math.min(query.limit, total - skip)

  const messages =
    take > 0
      ? await prisma.message.findMany({
          where: { conversationId, deletedAt: null },
          orderBy: { createdAt: 'asc' },
          skip,
          take,
          include: { sender: { select: participantUserSelect } },
        })
      : []

  const otherParticipants = conversation.participants
    .filter((p) => p.userId !== userId)
    .map((p) => serializeUser(p.user))
  const peer = otherParticipants[0] ?? null

  return {
    conversation: {
      id: conversation.id,
      type: conversation.type,
      title: peer?.name || 'Direct Message',
      lastMessageAt: conversation.lastMessageAt.toISOString(),
      createdAt: conversation.createdAt.toISOString(),
      peer,
    },
    messages: messages.map(serializeMessage),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      hasMore: skip > 0,
    },
  }
}

export async function sendMessageToConversation(
  userId: number,
  conversationId: number,
  body: string,
) {
  await assertParticipant(conversationId, userId)
  const now = new Date()

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: {
        conversationId,
        senderId: userId,
        body: body.trim(),
      },
      include: { sender: { select: participantUserSelect } },
    })

    await tx.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: now },
    })

    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadAt: now },
    })

    return created
  })

  const serialized = serializeMessage(message)
  const participants = await prisma.conversationParticipant.findMany({
    where: { conversationId },
    select: { userId: true },
  })
  emitToUsers(
    participants.map((p) => p.userId),
    'message:new',
    { conversationId, message: serialized },
  )

  return serialized
}

export async function markConversationRead(userId: number, conversationId: number) {
  await assertParticipant(conversationId, userId)
  const now = new Date()
  await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: now },
  })
  emitToUser(userId, 'conversation:read', {
    conversationId,
    userId,
    readAt: now.toISOString(),
  })
  return { success: true }
}

export async function deleteMessage(
  userId: number,
  isAdmin: boolean,
  messageId: number,
) {
  const msg = await prisma.message.findFirst({
    where: { id: messageId, deletedAt: null },
    select: { id: true, senderId: true, conversationId: true },
  })

  if (!msg) {
    throw new MessageServiceError('Message not found', 404)
  }

  if (msg.senderId !== userId && !isAdmin) {
    throw new MessageServiceError('You can only delete your own messages', 403)
  }

  await prisma.message.update({
    where: { id: messageId },
    data: { deletedAt: new Date() },
  })

  const participants = await prisma.conversationParticipant.findMany({
    where: { conversationId: msg.conversationId },
    select: { userId: true },
  })
  emitToUsers(
    participants.map((p) => p.userId),
    'message:deleted',
    { conversationId: msg.conversationId, messageId },
  )

  return { success: true, id: messageId, conversationId: msg.conversationId }
}
