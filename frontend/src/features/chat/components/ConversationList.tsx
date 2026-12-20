import { useState } from 'react';
import { Hash, Plus, Search, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuthStore, type User } from '../../../store/authStore';
import { useChatStore } from '../../../store/chatStore';
import { useFriendStore } from '../../../store/friendStore';
import { UserAvatar } from '../../../components/shared/UserAvatar';
import { getOrCreateDirectConversationApi, type ConversationItem } from '../api';
import { CreateGroupModal } from './CreateGroupModal';
import { SidebarSkeletonRows } from './ChatSkeletons';

export const ConversationList = ({ onOpenFriendsModal }: { onOpenFriendsModal: () => void }) => {
  const userId = useAuthStore((state) => state.user?._id);
  const { conversations, conversationsStatus, activeConversation, setActiveConversation, updateConversation } = useChatStore();
  const friends = useFriendStore((state) => state.friends);
  const friendsStatus = useFriendStore((state) => state.friendsStatus);
  const [query, setQuery] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [openingFriend, setOpeningFriend] = useState<string | null>(null);
  const search = query.trim().toLocaleLowerCase('vi');
  const matches = (...values: (string | undefined)[]) =>
    values.some((value) => value?.toLocaleLowerCase('vi').includes(search));

  const direct = new Map<string, { person: User; conversation?: ConversationItem }>();
  for (const conversation of conversations) {
    if (conversation.isGroup) continue;
    const person = conversation.members.find((member) => member?._id && member._id !== userId);
    if (person && !direct.has(person._id)) direct.set(person._id, { person, conversation });
  }
  for (const friend of friends) {
    direct.set(friend._id, { ...direct.get(friend._id), person: friend });
  }

  const groups = conversations.filter((conversation) => conversation.isGroup && matches(conversation.groupName || 'Nhóm trò chuyện'));
  const usernameQuery = search.replace(/^@/, '');
  const contacts = [...direct.values()].filter(({ person }) => person.username.toLowerCase().includes(usernameQuery));
  const contactsStatus = conversationsStatus === 'loading' || friendsStatus === 'loading'
    ? 'loading'
    : conversationsStatus === 'error' || friendsStatus === 'error' ? 'error' : 'ready';
  const isSelected = (conversation?: ConversationItem) => Boolean(conversation && activeConversation?._id === conversation._id);
  const unread = (conversation?: ConversationItem) => userId ? conversation?.unreadCount?.[userId] ?? 0 : 0;
  const badge = (count: number) => count > 0 && (
    <span className="ml-auto shrink-0 rounded-full bg-success px-1.5 py-0.5 text-[10px] font-semibold text-background">
      {count > 99 ? '99+' : count}
    </span>
  );
  const row = (selected: boolean) => `flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${selected ? 'bg-accent font-semibold' : ''}`;

  const openContact = async (person: User, conversation?: ConversationItem) => {
    if (conversation) {
      setActiveConversation(conversation);
      return;
    }
    setOpeningFriend(person._id);
    const session = useAuthStore.getState().sessionVersion;
    try {
      const { data } = await getOrCreateDirectConversationApi(person._id);
      if (useAuthStore.getState().sessionVersion !== session) return;
      updateConversation(data.conversation);
      setActiveConversation(data.conversation);
    } catch {
      toast.error('Không thể mở cuộc trò chuyện');
    } finally {
      setOpeningFriend(null);
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
      <label className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 focus-within:border-ring">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)}
          aria-label="Tìm nhóm hoặc bạn bè theo username" placeholder="Tìm nhóm hoặc @username..."
          className="min-w-0 flex-1 bg-transparent py-2.5 text-xs outline-none placeholder:text-muted-foreground" />
      </label>

      <section className="mt-4" aria-labelledby="cove-groups">
        <div className="mb-1 flex items-center justify-between px-2">
          <h2 id="cove-groups" className="text-[11px] font-semibold uppercase text-muted-foreground">Nhóm chat</h2>
          <button type="button" aria-label="Tạo nhóm" title="Tạo nhóm" onClick={() => setCreatingGroup(true)}
            className="rounded-md p-1.5 hover:bg-accent"><Plus className="size-4" /></button>
        </div>
        {groups.map((conversation) => (
          <button key={conversation._id} type="button" aria-current={isSelected(conversation) || undefined}
            onClick={() => setActiveConversation(conversation)} className={row(isSelected(conversation))}>
            <Hash className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{conversation.groupName || 'Nhóm trò chuyện'}</span>
            {badge(unread(conversation))}
          </button>
        ))}
        {!groups.length && (
          <SidebarListFeedback
            status={conversationsStatus}
            loadingLabel="Đang tải nhóm chat"
            errorLabel="Không thể tải nhóm chat"
            emptyLabel={search ? 'Không tìm thấy nhóm' : 'Chưa có nhóm chat'}
          />
        )}
      </section>

      <section className="mt-4" aria-labelledby="cove-friends">
        <div className="mb-1 flex items-center justify-between px-2">
          <h2 id="cove-friends" className="text-[11px] font-semibold uppercase text-muted-foreground">Bạn bè</h2>
          <button type="button" aria-label="Danh bạ và kết bạn" title="Danh bạ và kết bạn" onClick={onOpenFriendsModal}
            className="rounded-md p-1.5 hover:bg-accent"><UserPlus className="size-4" /></button>
        </div>
        {contacts.map(({ person, conversation }) => (
          <button key={person._id} type="button" aria-current={isSelected(conversation) || undefined}
            disabled={openingFriend === person._id} onClick={() => void openContact(person, conversation)}
            className={row(isSelected(conversation))}>
            <UserAvatar size="sm" fullName={person.fullName} avatar={person.avatar} showStatus isOnline={person.isOnline} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{person.fullName}</span>
              <span className="block truncate text-[11px] font-normal text-muted-foreground">
                {conversation?.lastMessage?.content || (person.isOnline ? 'Đang hoạt động' : 'Ngoại tuyến')}
              </span>
            </span>
            {badge(unread(conversation))}
          </button>
        ))}
        {!contacts.length && (
          <SidebarListFeedback
            status={contactsStatus}
            loadingLabel="Đang tải danh sách bạn bè"
            errorLabel="Không thể tải danh sách bạn bè"
            emptyLabel={usernameQuery ? 'Không tìm thấy username phù hợp' : 'Chưa có bạn bè'}
            withAvatars
          />
        )}
      </section>
      <CreateGroupModal isOpen={creatingGroup} onClose={() => setCreatingGroup(false)} />
    </div>
  );
};

function SidebarListFeedback({ status, loadingLabel, errorLabel, emptyLabel, withAvatars }: {
  status: 'loading' | 'error' | 'ready';
  loadingLabel: string;
  errorLabel: string;
  emptyLabel: string;
  withAvatars?: boolean;
}) {
  if (status === 'loading') {
    return (
      <div role="status">
        <span className="sr-only">{loadingLabel}</span>
        <SidebarSkeletonRows withAvatars={withAvatars} />
      </div>
    );
  }

  if (status === 'error') return <p role="alert" className="px-2.5 py-2 text-xs text-destructive">{errorLabel}</p>;
  return <p className="px-2.5 py-2 text-xs text-muted-foreground">{emptyLabel}</p>;
}
