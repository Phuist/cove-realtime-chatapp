import { useCallback, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { useOutletContext } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';
import { ChatHeader } from '../features/chat/components/ChatHeader';
import { ConversationSkeleton } from '../features/chat/components/ChatSkeletons';
import { MessageList } from '../features/chat/components/MessageList';
import { MessageInput } from '../features/chat/components/MessageInput';
import {
  getConversationsApi,
  getMessagesApi,
  markConversationAsReadApi,
  type MessageItem,
  type ConversationItem,
} from '../features/chat/api';
import { getSocket } from '../lib/socket';
import { getApiErrorMessage } from '../lib/apiError';
import { MessagesSquare } from 'lucide-react';
import { toast } from 'sonner';

const seenLabelDurationMs = 5_000;

export const ChatAppPage = () => {
  const { user, sessionVersion } = useAuthStore();
  const [recentlySeen, setRecentlySeen] = useState<ReadonlyMap<string, symbol>>(() => new Map());
  const {
    activeConversation: selectedConversation,
    messages,
    messageLoadErrors,
    setActiveConversation,
    setConversations,
    setConversationsLoadFailed,
    setMessages,
    setMessageLoadError,
    addMessage,
    updateConversation,
    updateSingleMessageInStore,
    markAsReadInStore,
    markMessageSeenInStore,
    removeConversationFromStore,
    setTypingUser,
  } = useChatStore();
  const userId = user?._id;
  const activeConversation = selectedConversation?.members?.some((member) => member?._id === userId)
    ? selectedConversation : null;
  const isCurrentSession = useCallback(() => useAuthStore.getState().sessionVersion === sessionVersion, [sessionVersion]);

  const { openFriends } = useOutletContext<{ openFriends: () => void }>();

  useEffect(() => {
    if (!userId) return;
    const socket = getSocket();
    let revision = 0;
    const loadConversations = () => {
      const requestedRevision = ++revision;
      const isCurrent = () => requestedRevision === revision && isCurrentSession();
      void getConversationsApi()
        .then(({ data }) => {
          if (!isCurrent()) return;
          const allowed = data.conversations.filter((conversation) =>
            conversation.members?.some((member) => member?._id === userId));
          const current = useChatStore.getState().activeConversation;
          if (current && !allowed.some((conversation) => conversation._id === current._id)) {
            removeConversationFromStore(current._id);
          }
          setConversations(allowed);
        })
        .catch((error) => {
          if (!isCurrent()) return;
          setConversationsLoadFailed();
          console.error('Lỗi khi tải cuộc trò chuyện:', error);
        });
    };
    socket?.on('connect', loadConversations);
    loadConversations();
    return () => {
      revision++;
      socket?.off('connect', loadConversations);
    };
  }, [isCurrentSession, removeConversationFromStore, setConversations, setConversationsLoadFailed, userId]);

  const conversationId = activeConversation?._id;
  useEffect(() => {
    if (!conversationId || !userId) return;

    let cancelled = false;
    const canApply = () => !cancelled && isCurrentSession() &&
      useChatStore.getState().activeConversation?._id === conversationId;
    setMessageLoadError(conversationId);
    void getMessagesApi(conversationId)
      .then(({ data }) => {
        if (canApply()) setMessages(conversationId, data.messages, data.nextCursor, data.hasMore);
      })
      .catch((error) => {
        if (!canApply()) return;
        const errorMessage = getApiErrorMessage(error, 'Không thể tải lịch sử tin nhắn');
        if (isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0)) {
          removeConversationFromStore(conversationId);
          toast.error(errorMessage);
        } else if (!useChatStore.getState().messages[conversationId]) {
          setMessageLoadError(conversationId, errorMessage);
        } else {
          toast.error(errorMessage);
        }
      });

    const socket = getSocket();
    const join = () => socket?.emit('conversation:join', { conversationId });
    if (socket?.connected) join();
    socket?.on('connect', join);

    const unread = useChatStore.getState().activeConversation?.unreadCount?.[userId] ?? 0;
    if (unread > 0) {
      void markConversationAsReadApi(conversationId)
        .then(() => { if (canApply()) markAsReadInStore(conversationId, userId); })
        .catch((error) => { if (canApply()) console.error(error); });
    }

    return () => {
      cancelled = true;
      socket?.off('connect', join);
      if (socket?.connected) socket.emit('conversation:leave', { conversationId });
    };
  }, [conversationId, isCurrentSession, markAsReadInStore, removeConversationFromStore, setMessages, setMessageLoadError, userId]);

  // Global Socket Listeners for Realtime Messaging
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const seenTimers = new Set<number>();
    const canAccess = (id: string) => isCurrentSession() &&
      useChatStore.getState().conversations.some((conversation) => conversation._id === id);

    const handleNewMessage = ({
      message,
      conversation,
    }: {
      message: MessageItem;
      conversation: ConversationItem;
    }) => {
      if (!isCurrentSession() || !conversation?.members?.some((member) => member?._id === userId)) return;
      addMessage(message.conversation, message);
      updateConversation(conversation);

      // Automatically mark read if this conversation is currently open
      if (useChatStore.getState().activeConversation?._id === message.conversation && userId) {
        markConversationAsReadApi(message.conversation)
          .then(() => { if (isCurrentSession()) markAsReadInStore(message.conversation, userId); })
          .catch(console.error);
      }
    };

    const handleConversationUpdate = ({
      conversation,
      message,
    }: {
      conversation: ConversationItem;
      message?: MessageItem;
    }) => {
      if (!isCurrentSession() || !conversation?.members?.some((member) => member?._id === userId)) return;
      updateConversation(conversation);
      if (message) {
        addMessage(conversation._id, message);
      }
    };

    const handleConversationRemove = ({ conversationId }: { conversationId: string }) => {
      if (!isCurrentSession()) return;
      removeConversationFromStore(conversationId);
      toast.info('Bạn đã không còn ở trong cuộc trò chuyện này');
    };

    const handleMessageSeen = ({
      conversationId,
      userId: seenUserId,
      updatedMessageIds,
    }: {
      conversationId: string;
      userId: string;
      updatedMessageIds?: string[];
    }) => {
      if (!canAccess(conversationId)) return;

      const recentIds = new Set(seenUserId !== userId ? updatedMessageIds : undefined);
      for (const message of useChatStore.getState().messages[conversationId] ?? []) {
        if (message.seenBy?.includes(seenUserId)) recentIds.delete(message._id);
      }
      markMessageSeenInStore(conversationId, seenUserId, updatedMessageIds);
      if (recentIds.size === 0) return;

      const receipt = Symbol();
      setRecentlySeen((current) => {
        const next = new Map(current);
        for (const id of recentIds) next.set(id, receipt);
        return next;
      });

      const timer = window.setTimeout(() => {
        seenTimers.delete(timer);
        setRecentlySeen((current) => {
          const next = new Map(current);
          for (const id of recentIds) {
            if (next.get(id) === receipt) next.delete(id);
          }
          return next;
        });
      }, seenLabelDurationMs);
      seenTimers.add(timer);
    };

    const handleMessageReact = ({ message }: { message: MessageItem }) => {
      if (canAccess(message.conversation)) updateSingleMessageInStore(message.conversation, message);
    };

    const handleMessageEdit = ({ message }: { message: MessageItem }) => {
      if (canAccess(message.conversation)) updateSingleMessageInStore(message.conversation, message);
    };

    const handleMessageDelete = ({ message }: { message: MessageItem }) => {
      if (canAccess(message.conversation)) updateSingleMessageInStore(message.conversation, message);
    };

    const handleTypingStart = ({
      conversationId,
      userId,
    }: {
      conversationId: string;
      userId: string;
    }) => {
      if (canAccess(conversationId)) setTypingUser(conversationId, userId, true);
    };

    const handleTypingStop = ({
      conversationId,
      userId,
    }: {
      conversationId: string;
      userId: string;
    }) => {
      if (canAccess(conversationId)) setTypingUser(conversationId, userId, false);
    };

    socket.on('message:new', handleNewMessage);
    socket.on('conversation:update', handleConversationUpdate);
    socket.on('conversation:remove', handleConversationRemove);
    socket.on('message:seen', handleMessageSeen);
    socket.on('message:react', handleMessageReact);
    socket.on('message:edit', handleMessageEdit);
    socket.on('message:delete', handleMessageDelete);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);

    return () => {
      for (const timer of seenTimers) window.clearTimeout(timer);
      socket.off('message:new', handleNewMessage);
      socket.off('conversation:update', handleConversationUpdate);
      socket.off('conversation:remove', handleConversationRemove);
      socket.off('message:seen', handleMessageSeen);
      socket.off('message:react', handleMessageReact);
      socket.off('message:edit', handleMessageEdit);
      socket.off('message:delete', handleMessageDelete);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
    };
  }, [
    userId,
    isCurrentSession,
    addMessage,
    updateConversation,
    updateSingleMessageInStore,
    removeConversationFromStore,
    markAsReadInStore,
    markMessageSeenInStore,
    setTypingUser,
  ]);

  return (
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
        {activeConversation ? (
          conversationId && messages[conversationId] === undefined && !messageLoadErrors[conversationId] ? (
            <ConversationSkeleton isGroup={activeConversation.isGroup} onBack={() => setActiveConversation(null)} />
          ) : (
            <>
              <ChatHeader key={`header-${activeConversation._id}`} conversation={activeConversation} />
              <MessageList key={`list-${activeConversation._id}`} conversationId={activeConversation._id} recentlySeen={recentlySeen} />
              <MessageInput key={`input-${activeConversation._id}`} conversationId={activeConversation._id} />
            </>
          )
        ) : (
          /* Empty Chat State */
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-muted/10 select-none space-y-4">
            <div className="w-20 h-20 rounded-full bg-primary/10 text-primary flex items-center justify-center shadow-inner">
              <MessagesSquare className="w-10 h-10 text-foreground" />
            </div>

            <div className="space-y-1.5 max-w-sm">
              <h2 className="text-2xl font-bold tracking-tight text-foreground">
                Chọn một cuộc trò chuyện
              </h2>
            </div>

            <button
              onClick={openFriends}
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all shadow-sm"
            >
              + Bắt đầu trò chuyện với Bạn bè
            </button>

          </div>
        )}
      </main>
  );
};
