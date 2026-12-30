import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  MessageSquare,
  Send,
  Plus,
  Search,
  RotateCw,
  Trash2,
  X,
  ArrowLeft,
  Check,
  AlertCircle,
} from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import { useSession } from "../../lib/useSession";
import { hasPermission } from "../../components/auth/ProtectedRoute";
import { useNotifications } from "../../context/NotificationContext";
import {
  deleteChatMessage,
  fetchConversationMessages,
  fetchConversations,
  fetchMessagingOptions,
  markConversationRead,
  sendConversationMessage,
  startDirectConversation,
} from "../../lib/messages";
import {
  connectRealtimeSocket,
  getRealtimeSocket,
  isRealtimeConnected,
  subscribeSocketStatus,
} from "../../lib/socket";
import type {
  ConversationSummary,
  MessageItem,
  MessageUser,
  MessagingOptionsResponse,
} from "../../types/message";

function getEmployeeMatchRank(user: MessageUser | null | undefined, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q || !user) return 99;
  const name = user.name.toLowerCase();
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.split(/\s+/).some((part) => part.startsWith(q))) return 2;
  if (name.includes(q)) return 3;
  const code = (user.employeeCode || "").toLowerCase();
  const email = user.email.toLowerCase();
  if (code === q || code.startsWith(q) || email.startsWith(q)) return 4;
  if (code.includes(q) || email.includes(q)) return 5;
  if (
    (user.designation || "").toLowerCase().includes(q) ||
    (user.department || "").toLowerCase().includes(q) ||
    (user.role || "").toLowerCase().includes(q)
  ) {
    return 6;
  }
  return 99;
}

function matchesEmployeeQuery(user: MessageUser, query: string): boolean {
  if (!query.trim()) return true;
  return getEmployeeMatchRank(user, query) < 99;
}

function formatMsgTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
}

export default function Messages() {
  const session = useSession();
  const currentUser = session?.user;
  const isAdmin = currentUser?.role?.toUpperCase() === "ADMIN";
  const canSend = hasPermission("messages.send");
  const { refreshUnreadMessagesCount } = useNotifications();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [settledSearch, setSettledSearch] = useState("");

  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [selectedPeer, setSelectedPeer] = useState<MessageUser | null>(null);
  const [activeConversation, setActiveConversation] =
    useState<Omit<ConversationSummary, "lastMessage" | "unreadCount"> | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);

  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [typingByConvId, setTypingByConvId] = useState<Record<number, boolean>>({});
  const socketConnected = useSyncExternalStore(
    subscribeSocketStatus,
    isRealtimeConnected,
    () => false
  );

  // Employee directory & New Direct Chat modal
  const [options, setOptions] = useState<MessagingOptionsResponse | null>(null);
  const [showDirectModal, setShowDirectModal] = useState(false);
  const [directSearch, setDirectSearch] = useState("");
  const [directRecipientId, setDirectRecipientId] = useState<number | null>(null);
  const [directFirstMessage, setDirectFirstMessage] = useState("");
  const [creatingDirect, setCreatingDirect] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const selectedConvIdRef = useRef<number | null>(null);
  const selectedPeerRef = useRef<MessageUser | null>(null);
  const currentUserIdRef = useRef<number | undefined>(undefined);
  const listRequestSeqRef = useRef(0);
  const typingStopTimerRef = useRef<number | null>(null);
  const peerTypingTimeoutRef = useRef<Record<number, number>>({});

  useEffect(() => {
    selectedConvIdRef.current = selectedConvId;
    selectedPeerRef.current = selectedPeer;
    currentUserIdRef.current = currentUser?.id;
  }, [selectedConvId, selectedPeer, currentUser?.id]);

  const scrollToBottom = useCallback(() => {
    window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 40);
  }, []);

  const loadConversations = useCallback(
    async (silent = false, queryOverride?: string) => {
      const reqSeq = ++listRequestSeqRef.current;
      const activeQuery = (queryOverride ?? search).trim();
      if (!silent) setListLoading(true);
      try {
        const [res, dirRes] = await Promise.all([
          fetchConversations({
            search: activeQuery || undefined,
          }),
          fetchMessagingOptions().catch(() => null),
        ]);
        if (reqSeq !== listRequestSeqRef.current) return;
        const nextConvs = res.conversations || [];
        setConversations(nextConvs);
        setTotalUnread(res.totalUnread || 0);
        setSettledSearch(activeQuery);
        if (dirRes) setOptions(dirRes);

        // If viewing an unstarted peer who just sent/received a message, attach the new thread
        if (!selectedConvIdRef.current && selectedPeerRef.current) {
          const match = nextConvs.find((c) => c.peer?.id === selectedPeerRef.current?.id);
          if (match) {
            setSelectedConvId(match.id);
          }
        }

        void refreshUnreadMessagesCount();
      } catch (err: any) {
        if (reqSeq !== listRequestSeqRef.current) return;
        if (!silent) setErrorMsg(err?.message || "Failed to load conversations");
      } finally {
        if (!silent && reqSeq === listRequestSeqRef.current) setListLoading(false);
      }
    },
    [search, refreshUnreadMessagesCount]
  );

  const loadThread = useCallback(
    async (convId: number, silent = false) => {
      if (!silent) setThreadLoading(true);
      try {
        const res = await fetchConversationMessages(convId);
        setActiveConversation(res.conversation);
        setMessages(res.messages || []);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
        );
        void refreshUnreadMessagesCount();
        if (!silent) scrollToBottom();
      } catch (err: any) {
        if (!silent) setErrorMsg(err?.message || "Failed to load conversation");
      } finally {
        if (!silent) setThreadLoading(false);
      }
    },
    [refreshUnreadMessagesCount, scrollToBottom]
  );

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      void loadConversations(false, "");
      return;
    }
    const timer = window.setTimeout(() => {
      void loadConversations(true, trimmed);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [search, loadConversations]);

  useEffect(() => {
    if (!selectedConvId) {
      setActiveConversation(null);
      setMessages([]);
      return;
    }
    void loadThread(selectedConvId, false);
  }, [selectedConvId, loadThread]);

  // Real-time Socket.IO subscription (instant delivery, deletions, read sync, typing)
  useEffect(() => {
    const token = session?.token;
    if (!token) return;

    const socket = connectRealtimeSocket(token);

    const handleConnect = () => {
      void loadConversations(true);
      if (selectedConvIdRef.current) {
        void loadThread(selectedConvIdRef.current, true);
      }
    };

    const handleNewMessage = (payload: {
      conversationId: number;
      message: MessageItem;
    }) => {
      const { conversationId, message } = payload;
      setTypingByConvId((prev) =>
        prev[conversationId] ? { ...prev, [conversationId]: false } : prev
      );

      const isCurrentThread = selectedConvIdRef.current === conversationId;
      const isPendingPeer =
        !selectedConvIdRef.current &&
        selectedPeerRef.current?.id === message.senderId;

      if (isCurrentThread || isPendingPeer) {
        if (isPendingPeer) {
          setSelectedConvId(conversationId);
        }
        setMessages((prev) =>
          prev.some((m) => m.id === message.id) ? prev : [...prev, message]
        );
        scrollToBottom();
        if (
          isCurrentThread &&
          message.senderId !== currentUserIdRef.current
        ) {
          void markConversationRead(conversationId).catch(() => {});
        }
      }

      void loadConversations(true);
    };

    const handleDeletedMessage = (payload: {
      conversationId: number;
      messageId: number;
    }) => {
      if (selectedConvIdRef.current === payload.conversationId) {
        setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
      }
      void loadConversations(true);
    };

    const handleConversationRead = (payload: { conversationId: number }) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === payload.conversationId ? { ...c, unreadCount: 0 } : c
        )
      );
      void refreshUnreadMessagesCount();
    };

    const handleTypingUpdate = (payload: {
      conversationId: number;
      userId: number;
      isTyping: boolean;
    }) => {
      if (payload.userId === currentUserIdRef.current) return;
      const existingTimer = peerTypingTimeoutRef.current[payload.conversationId];
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        delete peerTypingTimeoutRef.current[payload.conversationId];
      }

      setTypingByConvId((prev) => ({
        ...prev,
        [payload.conversationId]: payload.isTyping,
      }));

      if (payload.isTyping) {
        peerTypingTimeoutRef.current[payload.conversationId] = window.setTimeout(
          () => {
            setTypingByConvId((prev) => ({
              ...prev,
              [payload.conversationId]: false,
            }));
            delete peerTypingTimeoutRef.current[payload.conversationId];
          },
          4000
        );
      }
    };

    socket.on("connect", handleConnect);
    socket.on("message:new", handleNewMessage);
    socket.on("message:deleted", handleDeletedMessage);
    socket.on("conversation:read", handleConversationRead);
    socket.on("typing:update", handleTypingUpdate);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("message:new", handleNewMessage);
      socket.off("message:deleted", handleDeletedMessage);
      socket.off("conversation:read", handleConversationRead);
      socket.off("typing:update", handleTypingUpdate);
      Object.values(peerTypingTimeoutRef.current).forEach((t) =>
        window.clearTimeout(t)
      );
      peerTypingTimeoutRef.current = {};
    };
  }, [session?.token, loadConversations, loadThread, refreshUnreadMessagesCount, scrollToBottom]);

  // Fallback polling only when Socket.IO is disconnected (e.g. serverless deployment)
  useEffect(() => {
    if (socketConnected) return;
    const id = window.setInterval(() => {
      void loadConversations(true);
      if (selectedConvId) {
        void loadThread(selectedConvId, true);
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [socketConnected, loadConversations, loadThread, selectedConvId]);

  const openDirectModal = async () => {
    setErrorMsg(null);
    setDirectSearch("");
    setDirectRecipientId(null);
    setDirectFirstMessage("");
    setShowDirectModal(true);
    try {
      const res = await fetchMessagingOptions();
      setOptions(res);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load employees");
    }
  };

  const handleStartDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directRecipientId) return;
    setCreatingDirect(true);
    setErrorMsg(null);
    try {
      const res = await startDirectConversation({
        recipientId: directRecipientId,
        body: directFirstMessage.trim() || undefined,
      });
      setShowDirectModal(false);
      setSelectedConvId(res.conversation.id);
      setSelectedPeer(res.conversation.peer);
      setActiveConversation(res.conversation);
      setMessages(res.messages || []);
      await loadConversations(true);
      scrollToBottom();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not start direct chat");
    } finally {
      setCreatingDirect(false);
    }
  };

  const emitTyping = useCallback((convId: number | null, isTyping: boolean) => {
    if (!convId) return;
    const socket = getRealtimeSocket();
    if (!socket?.connected) return;
    socket.emit(isTyping ? "typing:start" : "typing:stop", {
      conversationId: convId,
    });
  }, []);

  const handleComposerChange = (value: string) => {
    setComposerText(value);
    if (!selectedConvId) return;

    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }

    if (!value.trim()) {
      emitTyping(selectedConvId, false);
      return;
    }

    emitTyping(selectedConvId, true);
    typingStopTimerRef.current = window.setTimeout(() => {
      emitTyping(selectedConvId, false);
      typingStopTimerRef.current = null;
    }, 1600);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = composerText.trim();
    if (!trimmed || (!selectedConvId && !selectedPeer) || sending) return;
    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    emitTyping(selectedConvId, false);
    setSending(true);
    setErrorMsg(null);
    try {
      if (selectedConvId) {
        const msg = await sendConversationMessage(selectedConvId, trimmed);
        setComposerText("");
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
        );
        scrollToBottom();
        void loadConversations(true);
      } else if (selectedPeer) {
        const res = await startDirectConversation({
          recipientId: selectedPeer.id,
          body: trimmed,
        });
        setComposerText("");
        setSelectedConvId(res.conversation.id);
        setSelectedPeer(res.conversation.peer);
        setActiveConversation(res.conversation);
        setMessages(res.messages || []);
        scrollToBottom();
        void loadConversations(true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMsg = async (msgId: number) => {
    if (!window.confirm("Delete this message?")) return;
    try {
      await deleteChatMessage(msgId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      void loadConversations(true);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to delete message");
    }
  };

  const filteredDirectUsers = useMemo(() => {
    const list = options?.users || [];
    const q = directSearch.trim();
    if (!q) return list;
    return list
      .filter((u) => matchesEmployeeQuery(u, q))
      .sort((a, b) => {
        const diff = getEmployeeMatchRank(a, q) - getEmployeeMatchRank(b, q);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      });
  }, [options, directSearch]);

  const unstartedEmployees = useMemo(() => {
    const list = options?.users || [];
    const existingPeerIds = new Set(
      conversations.map((c) => c.peer?.id).filter((id): id is number => Boolean(id))
    );
    return list.filter(
      (u) => !existingPeerIds.has(u.id) && matchesEmployeeQuery(u, search)
    );
  }, [options, conversations, search]);

  const trimmedSearch = search.trim();
  const isSearching = trimmedSearch.length > 0;

  const rankedSearchResults = useMemo(() => {
    if (!trimmedSearch) return [];

    type SearchEntry =
      | { kind: "conv"; conv: ConversationSummary; rank: number; name: string; sortTime: number }
      | { kind: "emp"; user: MessageUser; rank: number; name: string; sortTime: number };

    const entries: SearchEntry[] = [];
    const includeMessageOnlyMatches = settledSearch === trimmedSearch;

    for (const conv of conversations) {
      const rank = getEmployeeMatchRank(conv.peer, trimmedSearch);
      if (rank < 99 || includeMessageOnlyMatches) {
        entries.push({
          kind: "conv",
          conv,
          rank,
          name: (conv.peer?.name || conv.title).toLowerCase(),
          sortTime: Date.parse(conv.lastMessageAt) || 0,
        });
      }
    }

    for (const user of unstartedEmployees) {
      entries.push({
        kind: "emp",
        user,
        rank: getEmployeeMatchRank(user, trimmedSearch),
        name: user.name.toLowerCase(),
        sortTime: 0,
      });
    }

    entries.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.rank === 99) return b.sortTime - a.sortTime;
      return a.name.localeCompare(b.name);
    });

    return entries;
  }, [trimmedSearch, settledSearch, conversations, unstartedEmployees]);

  const hasSelectedThread = selectedConvId !== null || selectedPeer !== null;
  const headerPeer = activeConversation?.peer ?? selectedPeer;
  const headerTitle = activeConversation?.title || selectedPeer?.name || "Loading...";

  const renderConversationRow = (conv: ConversationSummary) => {
    const isSelected = conv.id === selectedConvId;

    return (
      <button
        key={`conv-${conv.id}`}
        type="button"
        onClick={() => {
          setSelectedConvId(conv.id);
          setSelectedPeer(conv.peer);
        }}
        className={`w-full text-left p-3.5 flex items-start gap-3 transition cursor-pointer ${
          isSelected
            ? "bg-blue-50/80 border-l-3 border-l-[#1d61e7]"
            : "hover:bg-slate-50/70"
        }`}
      >
        <Avatar
          name={conv.peer?.name || conv.title}
          seed={conv.peer?.id ?? conv.id}
          src={conv.peer?.avatarPath}
          size={40}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-bold text-slate-900">
              {conv.title}
            </span>
            <span className="shrink-0 text-[10px] text-slate-400">
              {formatMsgTime(conv.lastMessageAt)}
            </span>
          </div>

          {conv.peer?.designation && (
            <p className="truncate text-[10px] text-slate-400 mt-0.5">
              {conv.peer.designation}
            </p>
          )}

          <div className="mt-1 flex items-center justify-between gap-2">
            {typingByConvId[conv.id] ? (
              <p className="truncate text-[11px] font-semibold text-emerald-600">
                typing...
              </p>
            ) : (
              <p
                className={`truncate text-[11px] ${
                  conv.unreadCount > 0
                    ? "font-semibold text-slate-900"
                    : "text-slate-500"
                }`}
              >
                {conv.lastMessage
                  ? `${
                      conv.lastMessage.senderId === currentUser?.id ? "You: " : ""
                    }${conv.lastMessage.body}`
                  : "No messages yet"}
              </p>
            )}

            {conv.unreadCount > 0 && (
              <span className="shrink-0 rounded-full bg-[#1d61e7] px-1.5 py-0.2 text-[10px] font-bold text-white">
                {conv.unreadCount}
              </span>
            )}
          </div>
        </div>
      </button>
    );
  };

  const renderEmployeeRow = (u: MessageUser) => {
    const isSelected = selectedConvId === null && selectedPeer?.id === u.id;
    const metaText = [u.designation, u.department, u.role]
      .filter(Boolean)
      .join(" • ");

    return (
      <button
        key={`emp-${u.id}`}
        type="button"
        onClick={() => {
          setErrorMsg(null);
          setSelectedConvId(null);
          setSelectedPeer(u);
          setActiveConversation(null);
          setMessages([]);
        }}
        className={`w-full text-left p-3.5 flex items-start gap-3 transition cursor-pointer ${
          isSelected
            ? "bg-blue-50/80 border-l-3 border-l-[#1d61e7]"
            : "hover:bg-slate-50/70"
        }`}
      >
        <Avatar
          name={u.name}
          seed={u.id}
          src={u.avatarPath}
          size={40}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-bold text-slate-900">
              {u.name}
            </span>
            {u.employeeCode && (
              <span className="shrink-0 text-[10px] font-medium text-slate-400">
                {u.employeeCode}
              </span>
            )}
          </div>

          {metaText && (
            <p className="truncate text-[10px] text-slate-400 mt-0.5">
              {metaText}
            </p>
          )}

          <p className="mt-1 truncate text-[11px] text-slate-400">
            Click to start chatting
          </p>
        </div>
      </button>
    );
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] min-h-[540px] space-y-3">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1d61e7] border border-blue-100">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Messages
              </h1>
              {socketConnected && (
                <span
                  title="Real-time Socket.IO connected"
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              )}
              {totalUnread > 0 && (
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 border border-rose-200">
                  {totalUnread} unread
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Direct messaging between team members
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadConversations(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            <RotateCw size={14} className={listLoading ? "animate-spin text-blue-600" : ""} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {canSend && (
            <button
              type="button"
              onClick={() => void openDirectModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1d61e7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition cursor-pointer shadow-xs"
            >
              <Plus size={14} />
              <span>New Chat</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-rose-600">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Split Pane Chat Area */}
      <div className="flex-1 min-h-0 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden flex">
        {/* Left Sidebar: Conversations & All Employees */}
        <div
          className={`w-full md:w-80 lg:w-96 border-r border-slate-200 flex flex-col bg-white ${
            hasSelectedThread ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="p-3 border-b border-slate-200 bg-white">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employees or messages..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8.5 pr-8 py-1.5 text-xs text-slate-800 focus:border-[#1d61e7] focus:bg-white focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {listLoading && conversations.length === 0 && unstartedEmployees.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                <RotateCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#1d61e7]" />
                Loading employees & conversations...
              </div>
            ) : isSearching ? (
              rankedSearchResults.length === 0 ? (
                <div className="py-16 px-4 text-center">
                  <MessageSquare className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                  <p className="text-xs font-semibold text-slate-700">
                    No matching employees or messages
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Try a different name, department, or keyword.
                  </p>
                </div>
              ) : (
                <>
                  <div className="bg-slate-50/90 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Search Results ({rankedSearchResults.length})
                  </div>
                  {rankedSearchResults.map((entry) =>
                    entry.kind === "conv"
                      ? renderConversationRow(entry.conv)
                      : renderEmployeeRow(entry.user)
                  )}
                </>
              )
            ) : conversations.length === 0 && unstartedEmployees.length === 0 ? (
              <div className="py-16 px-4 text-center">
                <MessageSquare className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="text-xs font-semibold text-slate-700">
                  No employees available
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Active employees will appear here automatically.
                </p>
              </div>
            ) : (
              <>
                {conversations.length > 0 && unstartedEmployees.length > 0 && (
                  <div className="bg-slate-50/90 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Chats ({conversations.length})
                  </div>
                )}

                {conversations.map(renderConversationRow)}

                {unstartedEmployees.length > 0 && (
                  <div className="bg-slate-50/90 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    All Employees ({unstartedEmployees.length})
                  </div>
                )}

                {unstartedEmployees.map(renderEmployeeRow)}
              </>
            )}
          </div>
        </div>

        {/* Right Pane: Active Thread */}
        <div
          className={`flex-1 flex flex-col min-w-0 bg-[#eef3fb] ${
            hasSelectedThread ? "flex" : "hidden md:flex"
          }`}
        >
          {!hasSelectedThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#eef3fb]">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-[#1d61e7] border border-blue-100 mb-4">
                <MessageSquare size={28} />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Select an employee to message
              </h3>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Choose any teammate from the left list to view your conversation or start a direct chat.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-3 bg-white shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedConvId(null);
                    setSelectedPeer(null);
                  }}
                  className="md:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft size={18} />
                </button>

                <Avatar
                  name={headerPeer?.name || headerTitle || "User"}
                  seed={headerPeer?.id ?? selectedConvId ?? 0}
                  src={headerPeer?.avatarPath}
                  size={38}
                />

                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-slate-900">
                    {headerTitle}
                  </h2>
                  {selectedConvId && typingByConvId[selectedConvId] ? (
                    <p className="truncate text-[11px] font-semibold text-emerald-600">
                      typing...
                    </p>
                  ) : (
                    <p className="truncate text-[11px] text-slate-500">
                      {[
                        headerPeer?.designation,
                        headerPeer?.department,
                        headerPeer?.role,
                      ]
                        .filter(Boolean)
                        .join(" • ") || headerPeer?.email}
                    </p>
                  )}
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#eef3fb]">
                {threadLoading && messages.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-400">
                    <RotateCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#1d61e7]" />
                    Loading messages...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-16 text-center text-xs text-slate-400">
                    No messages yet. Say hello below!
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMe = m.senderId === currentUser?.id;
                    const canDelete = isMe || isAdmin;

                    return (
                      <div
                        key={m.id}
                        className={`group flex items-end gap-2 ${
                          isMe ? "justify-end" : "justify-start"
                        }`}
                      >
                        {!isMe && (
                          <Avatar
                            name={m.sender?.name || "U"}
                            seed={m.senderId}
                            src={m.sender?.avatarPath}
                            size={28}
                          />
                        )}

                        <div
                          className={`max-w-[78%] sm:max-w-[68%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs ${
                            isMe
                              ? "bg-[#1d61e7] text-white rounded-br-sm"
                              : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {m.body}
                          </p>

                          <div
                            className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                              isMe ? "text-blue-100" : "text-slate-400"
                            }`}
                          >
                            <span>{formatMsgTime(m.createdAt)}</span>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteMsg(m.id)}
                                className={`opacity-0 group-hover:opacity-100 transition cursor-pointer ${
                                  isMe
                                    ? "text-blue-100 hover:text-white"
                                    : "text-slate-400 hover:text-rose-600"
                                }`}
                                title="Delete message"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer */}
              {canSend ? (
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t border-slate-200 bg-white flex items-end gap-2 shrink-0"
                >
                  <textarea
                    rows={1}
                    value={composerText}
                    onChange={(e) => handleComposerChange(e.target.value)}
                    onBlur={() => emitTyping(selectedConvId, false)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendMessage();
                      }
                    }}
                    placeholder="Type a message... (Enter to send, Shift+Enter for new line)"
                    className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1d61e7] focus:bg-white focus:outline-none max-h-28"
                  />
                  <button
                    type="submit"
                    disabled={sending || !composerText.trim()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1d61e7] px-4 text-xs font-semibold text-white hover:bg-blue-700 transition disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Send size={14} />
                    <span>Send</span>
                  </button>
                </form>
              ) : (
                <div className="p-3 border-t border-slate-200 bg-slate-50 text-center text-xs text-slate-500 shrink-0">
                  Read-only access (you do not have permission to send replies).
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* New Direct Chat Modal */}
      {showDirectModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          onClick={() => setShowDirectModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="New Direct Chat"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 bg-slate-50/70">
              <h3 className="text-sm font-bold text-slate-900">Start Direct Chat</h3>
              <button
                type="button"
                onClick={() => setShowDirectModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleStartDirect} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Select Employee <span className="text-rose-500">*</span>
                </label>
                <div className="relative mb-2">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={directSearch}
                    onChange={(e) => setDirectSearch(e.target.value)}
                    placeholder="Filter by name, department, code..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:border-[#1d61e7] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {filteredDirectUsers.map((u) => {
                    const selected = directRecipientId === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setDirectRecipientId(u.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition cursor-pointer ${
                          selected ? "bg-blue-50" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar name={u.name} seed={u.id} src={u.avatarPath} size={28} />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{u.name}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {[u.designation, u.department, u.role].filter(Boolean).join(" • ")}
                            </p>
                          </div>
                        </div>
                        {selected && <Check size={14} className="text-[#1d61e7] shrink-0" />}
                      </button>
                    );
                  })}
                  {filteredDirectUsers.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-400">
                      No matching employees found
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Opening Message (Optional)
                </label>
                <textarea
                  rows={2}
                  value={directFirstMessage}
                  onChange={(e) => setDirectFirstMessage(e.target.value)}
                  placeholder="Write an opening message..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#1d61e7] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDirectModal(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!directRecipientId || creatingDirect}
                  className="rounded-xl bg-[#1d61e7] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  {creatingDirect ? "Opening..." : "Start Chat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
