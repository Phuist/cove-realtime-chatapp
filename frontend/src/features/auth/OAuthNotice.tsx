import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { oauthLabels } from './api';

export function OAuthNotice() {
  const [params, setParams] = useSearchParams();
  const provider = params.has('google') ? 'google' : 'github';
  const status = params.get(provider);

  useEffect(() => {
    if (!status) return;
    const label = oauthLabels[provider];
    const messages = new Map([
      ['cancelled', `Bạn đã hủy xác thực ${label}.`],
      ['expired', `Phiên xác thực ${label} đã hết hạn. Vui lòng thử lại.`],
      ['unavailable', `Không thể xác thực với ${label}. Vui lòng thử lại.`],
      ['email_unverified', `Hãy xác minh email trên ${label} trước khi đăng ký.`],
      ['email_exists', `Email này đã có tài khoản Cove. Hãy đăng nhập như cũ, rồi liên kết ${label} trong Hồ sơ.`],
      ['email_mismatch', `Email đã xác minh trên ${label} phải trùng với email Cove.`],
      ['already_linked', `Tài khoản ${label} hoặc tài khoản Cove này đã được liên kết.`],
    ]);
    const id = `${provider}-result`;
    if (status === 'linked') toast.success(`Đã liên kết ${label}`, { id });
    const message = messages.get(status);
    if (message) toast.error(message, { id });
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete(provider);
      return next;
    }, { replace: true });
  }, [status, provider, setParams]);

  return null;
}
