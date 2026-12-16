import { useState } from 'react';
import { ArrowLeft, Hash, PanelRight, Phone, Video } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useChatStore } from '../../../store/chatStore';
import { useWebRTC } from '../../call/hooks/useWebRTC';
import { UserAvatar } from '../../../components/shared/UserAvatar';
import { Button } from '../../../components/ui/button';
import { GroupInfoModal } from './GroupInfoModal';
import type { ConversationItem } from '../api';

export const ChatHeader = ({ conversation }: { conversation: ConversationItem }) => {
  const userId = useAuthStore((state) => state.user?._id);
  const { typingUsers, setActiveConversation } = useChatStore();
  const { initCall } = useWebRTC();
  const [showDetails, setShowDetails] = useState(false);
  const friend = conversation.isGroup ? undefined : conversation.members.find((member) => member?._id !== userId);
  const typingUser = conversation.members.find((member) =>
    member?._id !== userId && typingUsers[conversation._id]?.includes(member._id));
  const title = conversation.isGroup ? conversation.groupName || 'Nhóm trò chuyện' : friend?.fullName || 'Cuộc trò chuyện';

  return (
    <header className="flex min-h-[76px] shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button type="button" variant="ghost" size="icon" className="md:hidden" aria-label="Về danh sách hội thoại"
          onClick={() => setActiveConversation(null)}><ArrowLeft /></Button>
        {friend && <UserAvatar size="md" fullName={friend.fullName} avatar={friend.avatar} showStatus isOnline={friend.isOnline} />}
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            {conversation.isGroup && <Hash className="size-5 shrink-0" aria-hidden="true" />}
            <h2 className="truncate text-lg font-semibold tracking-tight">{title}</h2>
            {conversation.isGroup && <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10px]">
              {conversation.members.length} thành viên
            </span>}
          </div>
          <p className="min-h-4 truncate text-xs text-muted-foreground">
            {typingUser ? `${typingUser.fullName} đang gõ…`
              : conversation.isGroup ? conversation.members.map((member) => member.fullName).filter(Boolean).join(', ')
              : friend?.isOnline ? 'Đang hoạt động' : 'Ngoại tuyến'}
          </p>
        </div>
      </div>
      {friend && <div className="flex shrink-0 items-center gap-1">
        <Button type="button" variant="ghost" size="icon" aria-label="Gọi thoại" title="Gọi thoại"
          onClick={() => void initCall(conversation._id, friend._id, friend, 'audio')}><Phone /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label="Gọi video" title="Gọi video"
          onClick={() => void initCall(conversation._id, friend._id, friend, 'video')}><Video /></Button>
      </div>}
      {conversation.isGroup && <Button type="button" variant="ghost" size="icon" aria-label="Thông tin nhóm" title="Thông tin nhóm"
        onClick={() => setShowDetails(true)}><PanelRight /></Button>}
      {showDetails && <GroupInfoModal isOpen conversation={conversation} onClose={() => setShowDetails(false)} />}
    </header>
  );
};

