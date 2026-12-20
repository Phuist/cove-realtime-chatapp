import { ArrowLeft } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';

export function SidebarSkeletonRows({ withAvatars = false }: { withAvatars?: boolean }) {
  return (
    <div aria-hidden="true">
      {['w-28', 'w-24', 'w-32'].map((width) => (
        <div key={width} className="flex items-center gap-2.5 px-2.5 py-2">
          <Skeleton className={withAvatars ? 'size-8 shrink-0 rounded-full' : 'size-4 shrink-0'} />
          <div className="min-w-0 space-y-1.5">
            <Skeleton className={`h-3 max-w-full ${width}`} />
            {withAvatars && <Skeleton className="h-2.5 w-20" />}
          </div>
        </div>
      ))}
    </div>
  );
}

function MessageHistorySkeleton() {
  return (
    <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col justify-end gap-5 overflow-hidden px-4 py-5 sm:px-6">
      <Skeleton className="h-4 w-20 shrink-0 self-center" />
      <div className="flex items-end gap-2.5">
        <Skeleton className="size-8 shrink-0 rounded-full" />
        <Skeleton className="h-12 w-52 max-w-3/4 rounded-2xl" />
      </div>
      <Skeleton className="h-10 w-36 max-w-3/4 shrink-0 self-end rounded-2xl" />
      <div className="flex items-end gap-2.5">
        <Skeleton className="size-8 shrink-0 rounded-full" />
        <Skeleton className="h-14 w-64 max-w-3/4 rounded-2xl" />
      </div>
      <Skeleton className="h-10 w-44 max-w-3/4 shrink-0 self-end rounded-2xl" />
    </div>
  );
}

export function ConversationSkeleton({ isGroup, onBack }: { isGroup: boolean; onBack: () => void }) {
  return (
    <>
      <span role="status" className="sr-only">Đang tải cuộc trò chuyện</span>
      <header className="flex min-h-[76px] shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button type="button" variant="ghost" size="icon" className="md:hidden" aria-label="Về danh sách hội thoại" onClick={onBack}>
            <ArrowLeft aria-hidden="true" />
          </Button>
          <Skeleton className={isGroup ? 'size-5 shrink-0' : 'size-10 shrink-0 rounded-full'} />
          <div aria-hidden="true" className="min-w-0 space-y-2">
            <Skeleton className="h-4 w-32 max-w-full" />
            <Skeleton className="h-3 w-20 max-w-full" />
          </div>
        </div>
        <div aria-hidden="true" className="flex shrink-0 items-center gap-2">
          {!isGroup && <Skeleton className="size-7" />}
          <Skeleton className="size-7" />
        </div>
      </header>
      <MessageHistorySkeleton />
      <div aria-hidden="true" className="shrink-0 border-t border-border bg-card">
        <div className="mx-4 my-3 rounded-xl border border-border bg-background p-2 sm:mx-6">
          <div className="flex h-10 items-center px-2">
            <Skeleton className="h-3 w-28" />
          </div>
          <div className="mt-1 flex h-9 items-center gap-2 px-2">
            <Skeleton className="size-5" />
            <Skeleton className="size-5 rounded-full" />
            <Skeleton className="ml-auto h-9 w-28 rounded-lg" />
          </div>
        </div>
      </div>
    </>
  );
}

export function ChatPageSkeleton() {
  return (
    <div role="status" className="flex h-dvh overflow-hidden bg-background">
      <span className="sr-only">Đang khôi phục phiên đăng nhập</span>
      <div aria-hidden="true" className="flex w-full shrink-0 flex-col border-r border-border bg-sidebar md:w-64 lg:w-[260px]">
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-border px-4">
          <Skeleton className="size-8 rounded-lg" />
          <Skeleton className="h-4 w-12" />
          <Skeleton className="ml-auto size-6" />
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-hidden px-3 py-3">
          <Skeleton className="h-9 w-full rounded-lg" />
          <div>
            <Skeleton className="mx-2 my-2 h-3 w-16" />
            <SidebarSkeletonRows />
          </div>
          <div>
            <Skeleton className="mx-2 my-2 h-3 w-12" />
            <SidebarSkeletonRows withAvatars />
          </div>
        </div>
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-t border-border px-4">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <div aria-hidden="true" className="hidden min-w-0 flex-1 flex-col items-center justify-center gap-4 bg-muted/10 md:flex">
        <Skeleton className="size-20 rounded-full" />
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-8 w-48 rounded-xl" />
      </div>
    </div>
  );
}
