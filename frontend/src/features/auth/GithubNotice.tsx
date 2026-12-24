import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

const errors = new Map([
  ['cancelled', 'Bạn đã hủy xác thực GitHub.'],
  ['expired', 'Phiên xác thực GitHub đã hết hạn. Vui lòng thử lại.'],
  ['unavailable', 'Không thể xác thực với GitHub. Vui lòng thử lại.'],
  ['email_unverified', 'Hãy xác minh email chính trên GitHub trước khi đăng ký.'],
  ['email_exists', 'Email này đã có tài khoản Cove. Hãy đăng nhập như cũ, rồi liên kết GitHub trong Hồ sơ.'],
  ['email_mismatch', 'Email chính đã xác minh trên GitHub phải trùng với email Cove.'],
  ['already_linked', 'Tài khoản GitHub hoặc tài khoản Cove này đã được liên kết.'],
]);

export function GithubNotice() {
  const [params, setParams] = useSearchParams();
  const status = params.get('github');

  useEffect(() => {
    if (!status) return;
    if (status === 'linked') toast.success('Đã liên kết GitHub', { id: 'github-result' });
    const message = errors.get(status);
    if (message) toast.error(message, { id: 'github-result' });
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('github');
      return next;
    }, { replace: true });
  }, [status, setParams]);

  return null;
}
