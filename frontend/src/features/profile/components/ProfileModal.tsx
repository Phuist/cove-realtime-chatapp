import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { Camera, Loader2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { toast } from 'sonner';
import { useAuthStore, type User } from '../../../store/authStore';
import { updateProfileApi } from '../../user/api';
import { uploadFileApi } from '../../chat/api';
import { UserAvatar } from '../../../components/shared/UserAvatar';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { oauthLabels, startOAuthLinkApi, type OAuthProvider } from '../../auth/api';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MAX_AVATAR_SIZE = 25 * 1024 * 1024;

export const ProfileModal = ({ isOpen, onClose }: ProfileModalProps) => {
  const user = useAuthStore((state) => state.user);
  return isOpen && user ? <ProfileEditor key={user._id} user={user} onClose={onClose} /> : null;
};

function ProfileEditor({ user, onClose }: { user: User; onClose: () => void }) {
  const setUser = useAuthStore((state) => state.setUser);
  const fileInput = useRef<HTMLInputElement>(null);
  const [firstWord, ...rest] = user.fullName.trim().split(/\s+/);
  const initialFamilyName = user.familyName ?? (rest.length ? firstWord : '');
  const initialGivenName = user.givenName ?? (rest.length ? rest.join(' ') : firstWord);
  const [familyName, setFamilyName] = useState(initialFamilyName);
  const [givenName, setGivenName] = useState(initialGivenName);
  const [avatar, setAvatar] = useState(user.avatar ?? '');
  const [pendingImage, setPendingImage] = useState<{ file: File; preview: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [linkPassword, setLinkPassword] = useState('');
  const [linkError, setLinkError] = useState('');
  const [isLinking, setIsLinking] = useState<OAuthProvider | null>(null);
  const providers = [
    { name: 'google', linked: user.googleLinked },
    { name: 'github', linked: user.githubLinked },
  ] as const;
  const canLink = user.hasPassword !== false && providers.some(({ linked }) => !linked);
  const previewUrl = pendingImage?.preview ?? avatar;
  const family = familyName.trim();
  const given = givenName.trim();
  const nameChanged = family !== initialFamilyName || given !== initialGivenName;
  const name = nameChanged ? [family, given].filter(Boolean).join(' ') : user.fullName;
  const hasChanges = Boolean(pendingImage) || avatar !== (user.avatar ?? '') || nameChanged;

  useEffect(() => {
    const preview = pendingImage?.preview;
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [pendingImage]);

  const selectImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn một tệp ảnh');
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      toast.error('Ảnh đại diện tối đa 25 MB');
      return;
    }
    setPendingImage({ file, preview: URL.createObjectURL(file) });
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!given || !hasChanges || isSaving || isLinking) return;
    setIsSaving(true);
    try {
      let savedAvatar = avatar;
      if (pendingImage) {
        const { data } = await uploadFileApi(pendingImage.file, 'avatar');
        savedAvatar = data.mediaId;
        setAvatar(savedAvatar);
        setPendingImage(null);
      }
      const nameFields = nameChanged ? { fullName: name, familyName: family, givenName: given } : {};
      const avatarFields = savedAvatar !== (user.avatar ?? '') ? { avatar: savedAvatar } : {};
      const { data } = await updateProfileApi({ ...nameFields, ...avatarFields });
      setUser(data.user);
      toast.success('Đã cập nhật hồ sơ');
      onClose();
    } catch (error) {
      toast.error(isAxiosError(error) ? error.response?.data?.message || 'Không thể lưu hồ sơ' : 'Không thể lưu hồ sơ');
    } finally {
      setIsSaving(false);
    }
  };

  const linkAccount = async (provider: OAuthProvider) => {
    if (!linkPassword || isSaving || isLinking) return;
    setLinkError('');
    setIsLinking(provider);
    try {
      window.location.assign(await startOAuthLinkApi(provider, linkPassword));
    } catch (error) {
      const message = isAxiosError<{ message: string }>(error) ? error.response?.data?.message : undefined;
      setLinkError(message || `Không thể bắt đầu liên kết ${oauthLabels[provider]}.`);
      setIsLinking(null);
    }
  };

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !isSaving && !isLinking) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[540px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-lg">
          <header className="flex shrink-0 items-center justify-between gap-4 px-5 pt-4 pb-2 sm:px-6">
            <Dialog.Title className="text-xl font-semibold tracking-tight">Hồ sơ cá nhân</Dialog.Title>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Đóng hồ sơ" disabled={isSaving || Boolean(isLinking)}>
                <X aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </header>

          <form onSubmit={saveProfile} className="flex min-h-0 flex-col">
            <div className="space-y-5 overflow-y-auto px-5 pt-2 pb-5 sm:px-6">
              <div className="flex min-h-36 items-center gap-4 rounded-xl border border-border bg-linear-to-br from-surface to-accent px-4 py-5 sm:gap-5 sm:px-5">
                <div className="relative shrink-0 self-center">
                  <UserAvatar fullName={name || user.fullName} avatar={previewUrl} size="xl"
                    className="size-16 rounded-full bg-card ring-2 ring-card sm:size-20 [&>div]:text-foreground" />
                  <Button type="button" variant="outline" size="icon-sm" disabled={isSaving}
                    aria-label={previewUrl ? 'Đổi ảnh đại diện' : 'Chọn ảnh đại diện'}
                    title="Ảnh đại diện · tối đa 25 MB"
                    className="absolute -right-1.5 -bottom-1.5 rounded-full bg-card"
                    onClick={() => fileInput.current?.click()}>
                    <Camera aria-hidden="true" />
                  </Button>
                  <input ref={fileInput} type="file" accept="image/*" className="hidden" aria-label="Chọn tệp ảnh đại diện"
                    disabled={isSaving} onChange={selectImage} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-lg leading-snug font-semibold tracking-tight sm:text-2xl">{name || user.fullName}</p>
                  <p className="mt-0.5 break-all text-sm text-muted-foreground">@{user.username}</p>
                  {previewUrl && (
                    <button type="button" disabled={isSaving} className="mt-1.5 rounded-sm text-xs text-muted-foreground underline underline-offset-2 hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
                      onClick={() => { setPendingImage(null); setAvatar(''); }}>
                      Xóa ảnh
                    </button>
                  )}
                </div>
              </div>

              <section aria-labelledby="profile-details" className="rounded-xl border border-border p-4">
                <h2 id="profile-details" className="text-sm font-semibold">Thông tin cá nhân</h2>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="profile-family-name">Họ</Label>
                    <Input id="profile-family-name" autoComplete="family-name" value={familyName}
                      onChange={(event) => setFamilyName(event.target.value)} disabled={isSaving} />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="profile-given-name">Tên</Label>
                    <Input id="profile-given-name" autoComplete="given-name" value={givenName}
                      onChange={(event) => setGivenName(event.target.value)} disabled={isSaving} required />
                  </div>
                  <div className="col-span-2 min-w-0 space-y-1.5 sm:col-span-1">
                    <Label htmlFor="profile-username">Tên người dùng</Label>
                    <Input id="profile-username" className="h-10 bg-muted text-muted-foreground" value={user.username} readOnly />
                  </div>
                  <div className="col-span-2 min-w-0 space-y-1.5 sm:col-span-1">
                    <Label htmlFor="profile-email">Email</Label>
                    <Input id="profile-email" type="email" className="h-10 bg-muted text-muted-foreground"
                      value={user.email ?? ''} placeholder="Chưa cập nhật" readOnly />
                  </div>
                </div>
              </section>
              <section aria-labelledby="profile-oauth" className="space-y-3 rounded-xl border border-border p-4">
                <h2 id="profile-oauth" className="text-sm font-semibold">Liên kết tài khoản</h2>
                {canLink && (
                  <div className="space-y-2">
                    <Label htmlFor="profile-oauth-password">Xác nhận mật khẩu Cove</Label>
                    <Input id="profile-oauth-password" type="password" autoComplete="current-password"
                      value={linkPassword} disabled={isSaving || Boolean(isLinking)} aria-invalid={Boolean(linkError)}
                      onChange={(event) => { setLinkPassword(event.target.value); setLinkError(''); }}
                      onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
                    {linkError && <p role="alert" className="text-sm text-destructive">{linkError}</p>}
                  </div>
                )}
                {providers.map(({ name, linked }) => linked || canLink ? (
                  <div key={name} className="flex items-center justify-between gap-3 text-sm">
                    <span>{oauthLabels[name]}</span>
                    {linked ? <span className="text-success">Đã liên kết</span> : (
                      <Button type="button" variant="outline" aria-label={`Liên kết ${oauthLabels[name]}`}
                        disabled={!linkPassword || isSaving || Boolean(isLinking)} onClick={() => void linkAccount(name)}>
                        {isLinking === name ? 'Đang mở…' : 'Liên kết'}
                      </Button>
                    )}
                  </div>
                ) : null)}
              </section>
            </div>

            <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-5 py-3 sm:px-6">
              <Button type="submit" disabled={isSaving || Boolean(isLinking) || !hasChanges || !given}>
                {isSaving && <Loader2 className="animate-spin" aria-hidden="true" />}
                {isSaving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </Button>
              <Dialog.Close asChild>
                <Button type="button" variant="ghost" disabled={isSaving || Boolean(isLinking)}>Hủy</Button>
              </Dialog.Close>
            </footer>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
