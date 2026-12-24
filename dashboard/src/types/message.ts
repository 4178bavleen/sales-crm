export type MessageUser = {
  id: number;
  name: string;
  email: string;
  role?: string | null;
  employeeCode?: string | null;
  avatarPath?: string | null;
  department?: string | null;
  designation?: string | null;
};

export type MessageItem = {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string;
  updatedAt: string;
  sender: MessageUser | null;
};

export type ConversationSummary = {
  id: number;
  type: 'DIRECT';
  title: string;
  lastMessageAt: string;
  createdAt: string;
  peer: MessageUser | null;
  lastMessage: MessageItem | null;
  unreadCount: number;
};

export type ConversationListResponse = {
  conversations: ConversationSummary[];
  totalUnread: number;
};

export type ConversationDetailResponse = {
  conversation: Omit<ConversationSummary, 'lastMessage' | 'unreadCount'>;
  messages: MessageItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  };
};

export type MessagingOptionsResponse = {
  users: MessageUser[];
};
