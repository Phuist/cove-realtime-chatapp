import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { isAxiosError } from 'axios';
import { AtSign, Eye, EyeOff, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { checkUsernameAvailabilityApi, registerApi } from '../features/auth/api';

const minimumPasswordLength = 8;
const usernameSchema = z.string()
  .min(3, 'Tên tài khoản cần ít nhất 3 ký tự')
  .max(30, 'Tên tài khoản tối đa 30 ký tự')
  .regex(/^[a-z0-9_.]+$/, 'Chỉ dùng chữ thường không dấu, số, dấu gạch dưới (_) hoặc dấu chấm (.)');

const registerSchema = z.object({
  familyName: z.string().trim().min(1, 'Nhập họ của bạn'),
  givenName: z.string().trim().min(1, 'Nhập tên của bạn'),
  username: usernameSchema,
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(minimumPasswordLength, `Mật khẩu cần ít nhất ${minimumPasswordLength} ký tự`),
});

type RegisterFormValues = z.infer<typeof registerSchema>;
type Availability = { input: string; status: 'available' | 'taken' | 'unreachable' };

export const SignUpPage = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [availability, setAvailability] = useState<Availability | null>(null);
  const navigate = useNavigate();
  const { control, register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { familyName: '', givenName: '', username: '', email: '', password: '' },
  });

  const usernameInput = useWatch({ control, name: 'username' });
  const parsedUsername = usernameSchema.safeParse(usernameInput);
  const validUsername = parsedUsername.success ? parsedUsername.data : null;
  const usernameError = errors.username?.message ?? (
    usernameInput && !parsedUsername.success ? parsedUsername.error.issues[0]?.message : undefined
  );
  const availabilityStatus = availability?.input === usernameInput ? availability.status : null;
  const usernameTaken = availabilityStatus === 'taken';
  const usernameStatus = {
    available: 'Username hợp lệ',
    taken: 'Username đã tồn tại',
    unreachable: 'Chưa kiểm tra được',
  };

  useEffect(() => {
    if (!validUsername) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      let status: Availability['status'];
      try {
        status = await checkUsernameAvailabilityApi(validUsername, controller.signal) ? 'available' : 'taken';
      } catch {
        status = 'unreachable';
      }
      if (!controller.signal.aborted) {
        setAvailability((current) => current?.input === usernameInput && current.status === 'taken'
          ? current
          : { input: usernameInput, status });
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [usernameInput, validUsername]);

  const onSubmit = async (data: RegisterFormValues) => {
    if (usernameTaken) return;
    setSubmitError('');
    try {
      const res = await registerApi(data);
      toast.success(res.message || 'Đã tạo tài khoản');
      navigate('/login', { replace: true });
    } catch (error) {
      const response = isAxiosError<{ message?: string; errors?: { field?: string }[] }>(error) ? error.response : undefined;
      if (response?.status === 409 && response.data.errors?.some(({ field }) => field === 'username')) {
        setAvailability({ input: usernameInput, status: 'taken' });
        return;
      }
      const detail = response?.data?.message;
      setSubmitError(detail || 'Không thể tạo tài khoản. Vui lòng thử lại.');
    }
  };

  const passwordLabel = showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu';

  return (
    <section className="cove-register-card w-full max-w-[436px] rounded-xl border border-border bg-card px-5 py-4 text-card-foreground sm:px-8 sm:py-5"
      aria-labelledby="register-title">
      <div className="mb-4 space-y-1">
        <h1 id="register-title" className="text-2xl font-semibold tracking-tight sm:text-[28px]">Tạo tài khoản mới</h1>
        <p className="text-sm text-muted-foreground">Bắt đầu trò chuyện trên Cove.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-2.5 sm:space-y-3" noValidate>
        <div className="grid grid-cols-2 items-start gap-2.5">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="register-family-name">Họ</Label>
            <Input id="register-family-name" autoComplete="family-name" required
              placeholder="Nguyễn" aria-invalid={Boolean(errors.familyName)}
              aria-describedby={errors.familyName ? 'register-family-name-error' : undefined} {...register('familyName')} />
            {errors.familyName && <p id="register-family-name-error" className="text-xs text-destructive">{errors.familyName.message}</p>}
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="register-given-name">Tên</Label>
            <Input id="register-given-name" autoComplete="given-name" required
              placeholder="Minh Anh" aria-invalid={Boolean(errors.givenName)}
              aria-describedby={errors.givenName ? 'register-given-name-error' : undefined} {...register('givenName')} />
            {errors.givenName && <p id="register-given-name-error" className="text-xs text-destructive">{errors.givenName.message}</p>}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <Label htmlFor="register-username">Username</Label>
            <span id="register-username-status" aria-live="polite"
              className={`text-xs ${usernameTaken ? 'text-destructive' : availabilityStatus === 'available' ? 'text-success' : 'text-muted-foreground'}`}>
              {validUsername && !usernameError && (availabilityStatus ? usernameStatus[availabilityStatus] : 'Đang kiểm tra…')}
            </span>
          </div>
          <div className="relative">
            <AtSign className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="register-username" autoComplete="username" autoCapitalize="none" spellCheck={false} required
              readOnly={isSubmitting} className="pl-10" placeholder="minh.anh_23"
              aria-invalid={Boolean(usernameError) || usernameTaken}
              aria-describedby={usernameError ? 'register-username-error' : 'register-username-status'}
              {...register('username', { onChange: () => setAvailability(null) })} />
          </div>
          {usernameError && <p id="register-username-error" className="text-xs text-destructive">{usernameError}</p>}
        </div>

        <div className="space-y-1">
          <Label htmlFor="register-email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="register-email" type="email" autoComplete="email" autoCapitalize="none" required
              className="pl-10" placeholder="Nhập email của bạn" aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'register-email-error' : undefined} {...register('email')} />
          </div>
          {errors.email && <p id="register-email-error" className="text-xs text-destructive">{errors.email.message}</p>}
        </div>

        <div className="space-y-1">
          <Label htmlFor="register-password">Mật khẩu</Label>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="register-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required
              minLength={minimumPasswordLength} className="pr-11 pl-10" placeholder="Tạo mật khẩu"
              aria-invalid={Boolean(errors.password)} aria-describedby="register-password-message" {...register('password')} />
            <Button type="button" variant="ghost" size="icon" className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground"
              aria-label={passwordLabel} title={passwordLabel} onClick={() => setShowPassword((visible) => !visible)}>
              {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </div>
          <p id="register-password-message" className={`text-xs ${errors.password ? 'text-destructive' : 'text-muted-foreground'}`}>
            {errors.password?.message ?? `Dùng ít nhất ${minimumPasswordLength} ký tự.`}
          </p>
        </div>

        {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}

        <Button type="submit" className="h-10 w-full font-semibold" disabled={isSubmitting || usernameTaken}>
          {isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          {isSubmitting ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-semibold text-success underline-offset-4 hover:underline">
          Đăng nhập
        </Link>
      </p>
    </section>
  );
};
