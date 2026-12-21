import { useEffect, useRef, useState } from 'react';
import { UserAvatar } from '../../../components/shared/UserAvatar';
import { Button } from '../../../components/ui/button';
import { useCallStore } from '../callStore';
import { formatCallDuration } from '../formatCallDuration';
import { CallControls } from './CallControls';

export function VoiceCallWindow({ onEndCall }: { onEndCall: () => void }) {
  const { callStatus, connectedAt, endReason, remoteStream, remoteUserInfo } = useCallStore();
  const player = useRef<HTMLAudioElement>(null);
  const retryPlayback = useRef<(() => void) | null>(null);
  const [streamNeedingRetry, setStreamNeedingRetry] = useState<MediaStream | null>(null);
  const [now, setNow] = useState(Date.now);
  const ended = callStatus === 'ended';

  useEffect(() => {
    const audio = player.current;
    if (!audio || !remoteStream || ended || remoteStream.getAudioTracks().length === 0) return;

    let active = true;
    const play = () => {
      void audio.play().then(() => {
        if (active) setStreamNeedingRetry(null);
      }).catch((error: unknown) => {
        if (!active) return;
        setStreamNeedingRetry(remoteStream);
        if (!(error instanceof DOMException && error.name === 'NotAllowedError')) {
          console.error('Lỗi khi phát âm thanh cuộc gọi:', error);
        }
      });
    };

    audio.srcObject = remoteStream;
    retryPlayback.current = play;
    play();

    return () => {
      active = false;
      retryPlayback.current = null;
      audio.srcObject = null;
    };
  }, [remoteStream, ended]);

  useEffect(() => {
    if (connectedAt === null || ended) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [connectedAt, ended]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Cuộc gọi thoại"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-sm">
      <section className="flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-border bg-card p-8 text-center text-card-foreground shadow-xl">
        <UserAvatar fullName={remoteUserInfo?.fullName} avatar={remoteUserInfo?.avatar} size="xl" />
        <div>
          <h2 className="text-xl font-semibold">{remoteUserInfo?.fullName}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {ended ? endReason || 'Cuộc gọi đã kết thúc'
              : connectedAt === null ? (callStatus === 'calling' ? 'Đang gọi thoại…' : 'Đang kết nối…')
              : formatCallDuration((now - connectedAt) / 1000)}
          </p>
        </div>
        {!ended && remoteStream && streamNeedingRetry === remoteStream && (
          <Button type="button" variant="outline" onClick={() => retryPlayback.current?.()}>
            Phát âm thanh
          </Button>
        )}
        {!ended && <CallControls onEndCall={onEndCall} />}
        {!ended && <audio ref={player} />}
      </section>
    </div>
  );
}
