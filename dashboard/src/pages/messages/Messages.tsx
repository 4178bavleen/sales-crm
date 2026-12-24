import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  sendConversationMessage,
  startDirectConversation,
} from "../../lib/messages";
import type {
  ConversationSummary,
  MessageItem,
  MessagingOptionsResponse,
} from "../../types/message";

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

  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [activeConversation, setActiveConversation] =
    useState<Omit<ConversationSummary, "lastMessage" | "unreadCount"> | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);

  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // New Direct Chat modal
  const [options, setOptions] = useState<MessagingOptionsResponse | null>(null);
  const [showDirectModal, setShowDirectModal] = useState(false);
  const [directSearch, setDirectSearch] = useState("");
  const [directRecipientId, setDirectRecipientId] = useState<number | null>(null);
  const [directFirstMessage, setDirectFirstMessage] = useState("");
  const [creatingDirect, setCreatingDirect] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 40);
  }, []);

  const loadConversations = useCallback(
    async (silent = false) => {
      if (!silent) setListLoading(true);
      try {
        const res = await fetchConversations({
          search: search.trim() || undefined,
        });
        setConversations(res.conversations || []);
        setTotalUnread(res.totalUnread || 0);
        void refreshUnreadMessagesCount();
      } catch (err: any) {
        if (!silent) setErrorMsg(err?.message || "Failed to load conversations");
      } finally {
        if (!silent) setListLoading(false);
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
    void loadConversations(false);
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedConvId) {
      setActiveConversation(null);
      setMessages([]);
      return;
    }
    void loadThread(selectedConvId, false);
  }, [selectedConvId, loadThread]);

  // Poll active conversations & thread every 8 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      void loadConversations(true);
      if (selectedConvId) {
        void loadThread(selectedConvId, true);
      }
    }, 8000);
    return () => window.clearInterval(id);
  }, [loadConversations, loadThread, selectedConvId]);

  const openDirectModal = async () => {
    setErrorMsg(null);
    setDirectSearch("");
    setDirectRecipientId(null);
    setDirectFirstMessage("");
    setShowDirectModal(true);
    try {
      if (!options) {
        const res = await fetchMessagingOptions();
        setOptions(res);
      }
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

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = composerText.trim();
    if (!trimmed || !selectedConvId || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const msg = await sendConversationMessage(selectedConvId, trimmed);
      setComposerText("");
      setMessages((prev) => [...prev, msg]);
      scrollToBottom();
      void loadConversations(true);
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
    const q = directSearch.trim().toLowerCase();
    const list = options?.users || [];
    if (!q) return list;
    return list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.department || "").toLowerCase().includes(q) ||
        (u.designation || "").toLowerCase().includes(q) ||
        (u.employeeCode || "").toLowerCase().includes(q)
    );
  }, [options, directSearch]);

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
        {/* Left Sidebar: Conversations */}
        <div
          className={`w-full md:w-80 lg:w-96 border-r border-slate-200 flex flex-col bg-white ${
            selectedConvId ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="p-3 border-b border-slate-200 bg-white">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search people or messages..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8.5 pr-3 py-1.5 text-xs text-slate-800 focus:border-[#1d61e7] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {listLoading && conversations.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs">
                <RotateCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#1d61e7]" />
                Loading conversations...
              </div>
            ) : conversations.length === 0 ? (
              <div className="py-16 px-4 text-center">
                <MessageSquare className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="text-xs font-semibold text-slate-700">No conversations yet</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Click New Chat to start messaging an employee.
                </p>
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === selectedConvId;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedConvId(conv.id)}
                    className={`w-full text-left p-3.5 flex items-start gap-3 transition cursor-pointer ${
                      isSelected
                        ? "bg-blue-50/80 border-l-3 border-l-[#1d61e7]"
                        : "hover:bg-white"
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

                        {conv.unreadCount > 0 && (
                          <span className="shrink-0 rounded-full bg-[#1d61e7] px-1.5 py-0.2 text-[10px] font-bold text-white">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Active Thread */}
        <div
          className={`flex-1 flex flex-col min-w-0 bg-[#eef3fb] ${
            selectedConvId ? "flex" : "hidden md:flex"
          }`}
        >
          {!selectedConvId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#eef3fb]">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-[#1d61e7] border border-blue-100 mb-4">
                <MessageSquare size={28} />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Select a conversation
              </h3>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Choose an existing chat from the left or click New Chat to message an employee directly.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-3 bg-white shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedConvId(null)}
                  className="md:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft size={18} />
                </button>

                <Avatar
                  name={activeConversation?.peer?.name || activeConversation?.title || "User"}
                  seed={activeConversation?.peer?.id ?? selectedConvId}
                  src={activeConversation?.peer?.avatarPath}
                  size={38}
                />

                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-slate-900">
                    {activeConversation?.title || "Loading..."}
                  </h2>
                  <p className="truncate text-[11px] text-slate-500">
                    {[
                      activeConversation?.peer?.designation,
                      activeConversation?.peer?.department,
                      activeConversation?.peer?.role,
                    ]
                      .filter(Boolean)
                      .join(" • ") || activeConversation?.peer?.email}
                  </p>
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
                    onChange={(e) => setComposerText(e.target.value)}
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
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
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
