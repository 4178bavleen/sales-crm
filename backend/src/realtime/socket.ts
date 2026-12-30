import type { Server as HttpServer } from 'node:http'
import jwt from 'jsonwebtoken'
import { Server, type Socket } from 'socket.io'
import { env } from '../config/env.js'
import { isAllowedCorsOrigin } from '../config/cors.js'
import { prisma } from '../config/database.js'
import { getUserProfile } from '../modules/auth/auth.service.js'
import type { JwtPayload } from '../modules/auth/auth.types.js'

let io: Server | null = null

export function userRoom(userId: number): string {
  return `user:${userId}`
}

function extractSocketToken(socket: Socket): string | undefined {
  const authToken = socket.handshake.auth?.token
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, '').trim()
  }
  const header = socket.handshake.headers.authorization
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim()
  }
  return undefined
}

async function handleTypingRelay(
  socket: Socket,
  conversationId: unknown,
  isTyping: boolean,
): Promise<void> {
  const userId = socket.data.userId as number | undefined
  const convId = Number(conversationId)
  if (!userId || !Number.isSafeInteger(convId) || convId <= 0) return

  const participants = await prisma.conversationParticipant.findMany({
    where: {
      conversationId: convId,
      conversation: { type: 'DIRECT' },
    },
    select: { userId: true },
  })

  if (!participants.some((p) => p.userId === userId)) return
  const peerIds = participants.filter((p) => p.userId !== userId).map((p) => p.userId)
  emitToUsers(peerIds, 'typing:update', {
    conversationId: convId,
    userId,
    isTyping,
  })
}

export function initSocketServer(httpServer: HttpServer): Server {
  if (io) return io

  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isAllowedCorsOrigin(origin)) {
          callback(null, true)
          return
        }
        callback(new Error('Not allowed by CORS'))
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  })

  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket)
      if (!token) {
        next(new Error('Authentication required'))
        return
      }

      const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload
      const userId = Number(decoded.sub)
      if (!Number.isSafeInteger(userId) || userId <= 0) {
        next(new Error('Invalid authentication token'))
        return
      }

      const user = await getUserProfile(userId)
      socket.data.userId = user.id
      socket.data.role = user.role
      socket.data.permissions = user.permissions
      next()
    } catch {
      next(new Error('Authentication failed'))
    }
  })

  io.on('connection', (socket) => {
    const userId = socket.data.userId as number | undefined
    if (userId) {
      void socket.join(userRoom(userId))
    }

    socket.on('typing:start', (payload?: { conversationId?: number }) => {
      void handleTypingRelay(socket, payload?.conversationId, true).catch(() => {})
    })

    socket.on('typing:stop', (payload?: { conversationId?: number }) => {
      void handleTypingRelay(socket, payload?.conversationId, false).catch(() => {})
    })
  })

  return io
}

export function emitToUser(userId: number, event: string, payload: unknown): void {
  if (!io) return
  io.to(userRoom(userId)).emit(event, payload)
}

export function emitToUsers(userIds: number[], event: string, payload: unknown): void {
  if (!io || userIds.length === 0) return
  const uniqueIds = Array.from(new Set(userIds))
  let broadcaster = io.to(userRoom(uniqueIds[0]))
  for (let i = 1; i < uniqueIds.length; i += 1) {
    broadcaster = broadcaster.to(userRoom(uniqueIds[i]))
  }
  broadcaster.emit(event, payload)
}
