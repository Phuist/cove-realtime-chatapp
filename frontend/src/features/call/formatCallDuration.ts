export function formatCallDuration(seconds = 0) {
  const duration = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(duration / 60).toString().padStart(2, '0');
  const remainder = (duration % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}
