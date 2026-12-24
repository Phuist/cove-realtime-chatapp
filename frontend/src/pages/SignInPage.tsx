import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isAxiosError } from 'axios';
import { z } from 'zod';
import { Eye, EyeOff, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { useAuthStore } from '../store/authStore';
import { loginApi } from '../features/auth/api';
import { GithubLoginButton } from '../features/auth/GithubLoginButton';
import { connectSocket } from '../lib/socket';
import { toast } from 'sonner';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Nhập email').email('Email không hợp lệ'),
  password: z.string().min(1, 'Nhập mật khẩu'),
});

type LoginFormValues = z.infer<typeof loginSchema>;
const rememberedEmailKey = 'cove-remembered-email';

export const SignInPage = () => {
  const [rememberedEmail] = useState(() => localStorage.getItem(rememberedEmailKey) ?? '');
  const [rememberEmail, setRememberEmail] = useState(Boolean(rememberedEmail));
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: rememberedEmail, password: '' },
  });

  const onSubmit = async (data: LoginFormValues) => {
    setSubmitError('');
    try {
      const res = await loginApi(data);
      const { user, accessToken } = res.data;
      if (!accessToken || !user) {
        setSubmitError('Không nhận được thông tin phiên đăng nhập. Vui lòng thử lại.');
        return;
      }
      if (rememberEmail) localStorage.setItem(rememberedEmailKey, data.email);
      else localStorage.removeItem(rememberedEmailKey);
      setAuth(user, accessToken);
      connectSocket(accessToken);
      toast.success(res.message || 'Đăng nhập thành công');
      navigate('/chat', { replace: true });
    } catch (error) {
      const detail = isAxiosError<{ message?: string }>(error) ? error.response?.data?.message : undefined;
      setSubmitError(detail || 'Không thể đăng nhập. Vui lòng thử lại.');
    }
  };

  const passwordLabel = showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu';

  return (
    <section className="w-full max-w-[436px] rounded-xl border border-border bg-card px-5 py-6 text-card-foreground sm:px-8 sm:py-8"
      aria-labelledby="login-title">
      <div className="mb-6 space-y-1.5">
        <h1 id="login-title" className="text-2xl font-semibold tracking-tight sm:text-[28px]">Chào mừng trở lại</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">Đăng nhập để tiếp tục cuộc trò chuyện trên Cove.</p>
      </div>

      <GithubLoginButton from="login" />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="login-email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="login-email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
              required className="h-11 pl-10" placeholder="Nhập email của bạn" aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined} {...register('email')} />
          </div>
          {errors.email && <p id="login-email-error" className="text-xs text-destructive">{errors.email.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Mật khẩu</Label>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required
              className="h-11 pr-11 pl-10" placeholder="Nhập mật khẩu của bạn" aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined} {...register('password')} />
            <Button type="button" variant="ghost" size="icon" className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
              aria-label={passwordLabel} title={passwordLabel} onClick={() => setShowPassword((visible) => !visible)}>
              {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </div>
          {errors.password && <p id="login-password-error" className="text-xs text-destructive">{errors.password.message}</p>}
        </div>

        <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-muted-foreground">
          <input type="checkbox" checked={rememberEmail}
            onChange={(event) => {
              setRememberEmail(event.target.checked);
              if (!event.target.checked) localStorage.removeItem(rememberedEmailKey);
            }}
            className="size-4 rounded accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
          Ghi nhớ email
        </label>

        {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}

        <Button type="submit" className="h-10 w-full font-semibold" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Chưa có tài khoản?{' '}
        <Link to="/register" className="font-semibold text-success underline-offset-4 hover:underline">
          Đăng ký ngay
        </Link>
      </p>
    </section>
  );
};
