import { ApiError, request } from './api';
import { ENDPOINTS } from './endpoints';
import { getSession } from './auth';
import type {
  ConversationDetailResponse,
  ConversationListResponse,
  MessageItem,
  MessagingOptionsResponse,
} from '../types/message';

function authToken(): string {
  const token = getSession()?.token;
  if (!token) throw new ApiError('Not signed in', 401);
  return token;
}

export async function fetchMessagingOptions(): Promise<MessagingOptionsResponse> {
  return request<MessagingOptionsResponse>(ENDPOINTS.messages.options, {
    token: authToken(),
  });
}

export async function fetchUnreadMessagesCount(): Promise<number> {
  const session = getSession();
  if (!session?.token) return 0;
  try {
    const res = await request<{ unreadCount: number }>(
      ENDPOINTS.messages.unreadCount,
      { token: session.token }
    );
    return res?.unreadCount ?? 0;
  } catch {
    return 0;
  }
}

export async function fetchConversations(params?: {
  search?: string;
}): Promise<ConversationListResponse> {
  const query = new URLSearchParams();
  if (params?.search?.trim()) query.set('search', params.search.trim());
  const qs = query.toString();
  const path = `${ENDPOINTS.messages.conversations}${qs ? `?${qs}` : ''}`;
  return request<ConversationListResponse>(path, { token: authToken() });
}

export async function startDirectConversation(payload: {
  recipientId: number;
  body?: string;
}): Promise<ConversationDetailResponse> {
  return request<ConversationDetailResponse>(ENDPOINTS.messages.direct, {
    method: 'POST',
    body: payload,
    token: authToken(),
  });
}

export async function fetchConversationMessages(
  conversationId: number,
  params?: { page?: number; limit?: number }
): Promise<ConversationDetailResponse> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  const path = `${ENDPOINTS.messages.conversationById(conversationId)}${qs ? `?${qs}` : ''}`;
  return request<ConversationDetailResponse>(path, { token: authToken() });
}

export async function sendConversationMessage(
  conversationId: number,
  body: string
): Promise<MessageItem> {
  return request<MessageItem>(ENDPOINTS.messages.send(conversationId), {
    method: 'POST',
    body: { body },
    token: authToken(),
  });
}

export async function markConversationRead(conversationId: number): Promise<void> {
  await request<{ success: boolean }>(ENDPOINTS.messages.markRead(conversationId), {
    method: 'PATCH',
    token: authToken(),
  });
}

export async function deleteChatMessage(messageId: number): Promise<void> {
  await request<{ success: boolean }>(ENDPOINTS.messages.deleteMessage(messageId), {
    method: 'DELETE',
    token: authToken(),
  });
}
