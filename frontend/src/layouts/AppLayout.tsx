import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useFriendStore } from '../store/friendStore';
import { useChatStore } from '../store/chatStore';
import { useCallStore, type CallType, type RemoteUserInfo } from '../features/call/callStore';
import {
  answerCall,
  rejectCall,
  endCall,
  handleSignalData,
  handleCallAccepted,
  cleanupWebRTC,
  type WebRTCSignal,
} from '../features/call/hooks/useWebRTC';
import { IncomingCallModal } from '../features/call/components/IncomingCallModal';
import { CallWindow } from '../features/call/components/CallWindow';
import { Bell, CircleUserRound, EllipsisVertical, LogOut, MessagesSquare } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Button } from '../components/ui/button';
import { UserAvatar } from '../components/shared/UserAvatar';
import { ThemeToggle } from '../components/shared/ThemeToggle';
import { FriendsModal } from '../features/friends/components/FriendsModal';
import { ProfileModal } from '../features/profile/components/ProfileModal';
import { getFriendsApi, getFriendRequestsApi, type FriendRequestItem } from '../features/friends/api';
import { logoutApi } from '../features/auth/api';
import { getSocket } from '../lib/socket';
import { toast } from 'sonner';
import { ConversationList } from '../features/chat/components/ConversationList';

const accountMenuItem = 'flex items-center gap-3 rounded-lg px-3 py-2.5 outline-none data-highlighted:bg-accent [&>svg]:size-4';

export const AppLayout = () => {
  const { user, logout, sessionVersion } = useAuthStore();
  const { receivedRequests, setFriends, setFriendsLoadFailed, setReceivedRequests, setSentRequests, updateUserPresence } =
    useFriendStore();
  const { updateUserPresenceInChat, activeConversation } = useChatStore();
  const { setRinging, setEnded, resetCall } = useCallStore();

  const navigate = useNavigate();

  const [friendsTab, setFriendsTab] = useState<'friends' | 'requests' | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const friendDataRevision = useRef(0);
  const userId = user?._id;

  const refreshFriendData = useCallback(() => {
    if (!userId || useAuthStore.getState().sessionVersion !== sessionVersion) return;
    const revision = ++friendDataRevision.current;
    const isCurrent = () => revision === friendDataRevision.current &&
      useAuthStore.getState().sessionVersion === sessionVersion;
    void getFriendsApi()
      .then(({ data }) => {
        if (isCurrent()) setFriends(data.friends);
      })
      .catch((error) => {
        if (!isCurrent()) return;
        setFriendsLoadFailed();
        console.error('Lỗi khi tải danh sách bạn bè:', error);
      });
    void getFriendRequestsApi()
      .then(({ data }) => {
        if (!isCurrent()) return;
        setReceivedRequests(data.receivedRequests);
        setSentRequests(data.sentRequests);
      })
      .catch((error) => { if (isCurrent()) console.error('Lỗi khi tải lời mời kết bạn:', error); });
  }, [userId, sessionVersion, setFriends, setFriendsLoadFailed, setReceivedRequests, setSentRequests]);

  useEffect(() => {
    if (!userId) return;
    const socket = getSocket();
    const revision = friendDataRevision;
    const handleFriendsChanged = ({ requestId, receiverId, status }: {
      requestId: string;
      receiverId: string;
      status: FriendRequestItem['status'];
    }) => {
      if (useAuthStore.getState().sessionVersion !== sessionVersion) return;
      if (status === 'pending' && receiverId === userId) {
        toast.info('Bạn có lời mời kết bạn mới', { id: `friend-request-${requestId}` });
      }
      refreshFriendData();
    };

    socket?.on('friends:changed', handleFriendsChanged);
    socket?.on('connect', refreshFriendData);
    refreshFriendData();

    return () => {
      revision.current++;
      socket?.off('friends:changed', handleFriendsChanged);
      socket?.off('connect', refreshFriendData);
    };
  }, [refreshFriendData, sessionVersion, userId]);

  // Realtime presence & Call socket listeners setup
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    let callResetTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleCallReset = () => {
      clearTimeout(callResetTimer);
      callResetTimer = setTimeout(resetCall, 1500);
    };

    const handleUserOnline = ({ userId }: { userId: string }) => {
      updateUserPresence(userId, true);
      updateUserPresenceInChat(userId, true);
    };

    const handleUserOffline = ({ userId, lastSeenAt }: { userId: string; lastSeenAt: string }) => {
      updateUserPresence(userId, false, lastSeenAt);
      updateUserPresenceInChat(userId, false, lastSeenAt);
    };

    // Lắng nghe các sự kiện Socket Cuộc gọi toàn cục (Global Socket Call Handlers)
    // 1. Nhận được thông báo cuộc gọi đến
    const handleIncomingCall = ({
      fromUserId,
      conversationId,
      fromUserInfo,
      callType,
    }: {
      fromUserId: string;
      conversationId: string;
      fromUserInfo: RemoteUserInfo;
      callType?: CallType;
    }) => {
      const currentCallStatus = useCallStore.getState().callStatus;
      // Nếu đang bận ở cuộc gọi khác -> Tự động từ chối với lý do 'busy'
      if (currentCallStatus !== 'idle') {
        socket.emit('call:reject', {
          toUserId: fromUserId,
          conversationId,
          reason: 'busy',
        });
        return;
      }
      // Hiển thị modal cuộc gọi đến (bắt đầu đổ chuông)
      setRinging(conversationId, fromUserId, fromUserInfo, callType === 'audio' ? 'audio' : 'video');
    };

    // 2. Nhận thông báo đối phương đã bấm Chấp nhận nghe
    const handleAcceptedCall = ({ fromUserId }: { fromUserId: string }) => {
      const { callStatus, remoteUserId } = useCallStore.getState();
      if (callStatus !== 'calling' || remoteUserId !== fromUserId) return;
      void handleCallAccepted(fromUserId).catch((error) => console.error('Lỗi khi thiết lập cuộc gọi:', error));
    };

    // 3. Nhận thông báo đối phương đã Từ chối cuộc gọi
    const handleRejectedCall = ({ fromUserId, reason }: { fromUserId: string; reason?: string }) => {
      const { callStatus, remoteUserId } = useCallStore.getState();
      if (callStatus !== 'calling' || remoteUserId !== fromUserId) return;
      cleanupWebRTC();
      setEnded(reason === 'busy' ? 'Đối phương đang bận' : 'Đã từ chối cuộc gọi');
      scheduleCallReset();
    };

    // 4. Nhận gói tín hiệu WebRTC (SDP Offer/Answer hoặc ICE Candidate)
    const handleSignalCall = ({
      fromUserId,
      signalData,
    }: {
      fromUserId: string;
      signalData: WebRTCSignal;
    }) => {
      if (useCallStore.getState().remoteUserId !== fromUserId) return;
      void handleSignalData(fromUserId, signalData).catch((error) => console.error('Lỗi xử lý tín hiệu cuộc gọi:', error));
    };

    // 5. Nhận thông báo đối phương đã cúp máy kết thúc cuộc gọi
    const handleEndedCall = ({ fromUserId, reason }: { fromUserId: string; reason?: string }) => {
      if (useCallStore.getState().remoteUserId !== fromUserId) return;
      cleanupWebRTC();
      const endMessages: Record<string, string> = {
        'answered-elsewhere': 'Đã trả lời cuộc gọi ở tab khác',
        'no-answer': 'Cuộc gọi không được trả lời',
      };
      setEnded(endMessages[reason ?? ''] ?? 'Cuộc gọi đã kết thúc');
      scheduleCallReset();
    };

    socket.on('user:online', handleUserOnline);
    socket.on('user:offline', handleUserOffline);
    socket.on('call:incoming', handleIncomingCall);
    socket.on('call:accepted', handleAcceptedCall);
    socket.on('call:rejected', handleRejectedCall);
    socket.on('call:signal', handleSignalCall);
    socket.on('call:ended', handleEndedCall);

    return () => {
      clearTimeout(callResetTimer);
      socket.off('user:online', handleUserOnline);
      socket.off('user:offline', handleUserOffline);
      socket.off('call:incoming', handleIncomingCall);
      socket.off('call:accepted', handleAcceptedCall);
      socket.off('call:rejected', handleRejectedCall);
      socket.off('call:signal', handleSignalCall);
      socket.off('call:ended', handleEndedCall);
    };
  }, [sessionVersion, updateUserPresence, updateUserPresenceInChat, setRinging, setEnded, resetCall]);

  const handleLogout = async () => {
    try {
      await logoutApi();
    } catch {
      // Ignore error during logout
    } finally {
      logout();
      toast.info('Đã đăng xuất tài khoản');
      navigate('/login');
    }
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <div className="isolate flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <aside className={`w-full shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground md:flex md:w-64 lg:w-[260px] ${activeConversation ? 'hidden' : 'flex'}`} aria-label="Thanh bên Cove">
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
            <div className="flex items-center gap-2.5 text-sm font-semibold">
              <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><MessagesSquare className="size-4" /></span>
              Cove
            </div>
            <ThemeToggle />
          </div>
          <ConversationList onOpenFriendsModal={() => setFriendsTab('friends')} />
          <div className="flex shrink-0 items-center gap-2 border-t border-border px-3 py-2">
            <button type="button" onClick={() => setIsProfileOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1 py-1 text-left hover:bg-accent">
              <UserAvatar fullName={user?.fullName} avatar={user?.avatar} size="sm" showStatus isOnline />
              <span className="min-w-0"><span className="block truncate text-xs font-semibold">{user?.fullName}</span>
                <span className="block text-[11px] text-muted-foreground">Đang hoạt động</span></span>
            </button>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button type="button" variant="ghost" size="icon" className="relative" aria-label="Menu tài khoản" title="Menu tài khoản">
                  <EllipsisVertical aria-hidden="true" />
                  {receivedRequests.length > 0 && (
                    <span aria-hidden="true" className="absolute right-1 top-1 size-2 rounded-full bg-success ring-2 ring-sidebar" />
                  )}
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content side="top" align="end" sideOffset={14} collisionPadding={12}
                  className="z-40 w-56 rounded-xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-md">
                  <DropdownMenu.Item className={accountMenuItem} onSelect={() => setIsProfileOpen(true)}>
                    <CircleUserRound /> Tài khoản
                  </DropdownMenu.Item>
                  <DropdownMenu.Item className={accountMenuItem} onSelect={() => setFriendsTab('requests')}>
                    <Bell /> Thông báo
                    {receivedRequests.length > 0 && (
                      <span className="ml-auto grid min-h-5 min-w-5 place-items-center rounded-full bg-success px-1 text-[11px] font-semibold text-background">
                        {receivedRequests.length > 99 ? '99+' : receivedRequests.length}
                      </span>
                    )}
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="mx-1.5 my-1 border-t border-border" />
                  <DropdownMenu.Item className={`${accountMenuItem} font-semibold text-destructive`} onSelect={() => void handleLogout()}>
                    <LogOut /> Đăng xuất
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </aside>
        <div className={`min-w-0 flex-1 overflow-hidden md:flex ${activeConversation ? 'flex' : 'hidden'}`}>
          <Outlet context={{ openFriends: () => setFriendsTab('friends') }} />
        </div>
      </div>

      {friendsTab && <FriendsModal isOpen initialTab={friendsTab} onClose={() => setFriendsTab(null)} onRefresh={refreshFriendData} />}
      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
      <IncomingCallModal onAccept={answerCall} onReject={() => rejectCall('declined')} />
      <CallWindow onEndCall={() => endCall('Cuộc gọi kết thúc')} />
    </div>
  );
};
