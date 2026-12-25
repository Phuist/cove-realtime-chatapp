import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isAxiosError } from 'axios';
import { z } from 'zod';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { completeOAuthProfileApi, oauthLabels, oauthProfileApi, type OAuthProfile, type OAuthProvider } from '../features/auth/api';
import { usernameSchema, useUsernameAvailability } from '../features/auth/useUsernameAvailability';
import { connectSocket } from '../lib/socket';
import { useAuthStore } from '../store/authStore';

const profileSchema = z.object({
  familyName: z.string().trim().min(1, 'Nhập họ của bạn'),
  givenName: z.string().trim().min(1, 'Nhập tên của bạn'),
  username: usernameSchema,
});

function ProfileForm({ profile, provider }: { profile: OAuthProfile; provider: OAuthProvider }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { familyName: profile.familyName, givenName: profile.givenName, username: '' },
  });
  const availability = useUsernameAvailability(useWatch({ control, name: 'username' }));
  const usernameError = errors.username?.message ?? availability.error;

  const submit = async (values: z.infer<typeof profileSchema>) => {
    if (availability.status === 'taken') return;
    setError('');
    try {
      const { user, accessToken } = await completeOAuthProfileApi(provider, values);
      useAuthStore.getState().setAuth(user, accessToken);
      connectSocket(accessToken);
      navigate('/chat', { replace: true });
    } catch (failure) {
      const response = isAxiosError<{ message?: string; errors?: { field: string }[] }>(failure) ? failure.response : undefined;
      if (response?.status === 409 && response.data.errors?.some(({ field }) => field === 'username')) {
        availability.markTaken();
        return;
      }
      setError(response?.data?.message || 'Không thể tạo tài khoản. Vui lòng thử lại.');
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="oauth-family-name">Họ</Label>
          <Input id="oauth-family-name" autoComplete="family-name" aria-invalid={Boolean(errors.familyName)} required {...register('familyName')} />
          {errors.familyName && <p className="text-xs text-destructive">{errors.familyName.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="oauth-given-name">Tên</Label>
          <Input id="oauth-given-name" autoComplete="given-name" aria-invalid={Boolean(errors.givenName)} required {...register('givenName')} />
          {errors.givenName && <p className="text-xs text-destructive">{errors.givenName.message}</p>}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="oauth-username">Username</Label>
        <Input id="oauth-username" autoComplete="username" autoCapitalize="none" spellCheck={false} required
          readOnly={isSubmitting} aria-invalid={Boolean(usernameError) || availability.status === 'taken'}
          aria-describedby="oauth-username-status" {...register('username', { onChange: availability.clear })} />
        <p id="oauth-username-status" aria-live="polite" className={`text-xs ${usernameError || availability.status === 'taken'
          ? 'text-destructive' : availability.status === 'available' ? 'text-success' : 'text-muted-foreground'}`}>
          {usernameError ?? availability.message}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="oauth-email">Email đã xác minh</Label>
        <Input id="oauth-email" type="email" readOnly value={profile.email} className="bg-muted" />
      </div>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      <Button type="submit" className="h-10 w-full" disabled={isSubmitting || availability.status === 'taken'}>
        {isSubmitting ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
      </Button>
    </form>
  );
}

export function OAuthCompletePage() {
  const [params] = useSearchParams();
  const provider = params.get('provider') === 'google' ? 'google' : 'github';
  return <ProfileLoader key={provider} provider={provider} />;
}

function ProfileLoader({ provider }: { provider: OAuthProvider }) {
  const [profile, setProfile] = useState<OAuthProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const label = oauthLabels[provider];

  useEffect(() => {
    const controller = new AbortController();
    void oauthProfileApi(provider, controller.signal).then((data) => {
      if (!controller.signal.aborted) setProfile(data);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [provider]);

  return (
    <section className="w-full max-w-[436px] rounded-xl border border-border bg-card p-6 text-card-foreground sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">Hoàn tất hồ sơ</h1>
      {failed ? <p className="mt-3 text-sm text-destructive" role="alert">Không tải được hồ sơ {label}. Vui lòng bắt đầu lại.</p>
        : profile ? <ProfileForm profile={profile} provider={provider} />
          : <p className="mt-3 text-sm text-muted-foreground" role="status">Đang tải hồ sơ {label}…</p>}
      <Link to="/login" className="mt-5 block text-center text-sm font-semibold text-success hover:underline">Quay về đăng nhập</Link>
    </section>
  );
}
