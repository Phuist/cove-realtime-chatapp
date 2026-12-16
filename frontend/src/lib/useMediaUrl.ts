import { useEffect, useState } from 'react';
import { api } from './axios';

export function useMediaUrl(reference?: string) {
  const [resolved, setResolved] = useState<{ reference: string; url: string; failed?: boolean }>();
  const isStoredMedia = reference?.startsWith('media:');

  useEffect(() => {
    if (!reference?.startsWith('media:')) return;

    const controller = new AbortController();
    let refreshTimer: number | undefined;
    const refresh = async () => {
      try {
        const { data } = await api.get<{ data: { url: string; expiresIn: number } }>(
          '/upload/' + encodeURIComponent(reference), { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setResolved({ reference, url: data.data.url });
        refreshTimer = window.setTimeout(refresh, (data.data.expiresIn - 30) * 1000);
      } catch {
        if (!controller.signal.aborted) setResolved({ reference, url: '', failed: true });
      }
    };
    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(refreshTimer);
    };
  }, [reference]);

  if (!isStoredMedia) return { url: reference, loading: false, failed: false };
  if (resolved?.reference !== reference) return { url: undefined, loading: true, failed: false };
  return { url: resolved?.url, loading: false, failed: resolved?.failed ?? false };
}
