export const showSocketDebugLogs = process.env.NODE_ENV !== 'production';

const socketMarkers = {
  'socket.connected': '🟢',
  'socket.disconnected': '🔴',
};

export function logPresence(level, event, details) {
  if (level === 'debug' && !showSocketDebugLogs) return;

  const entry = JSON.stringify({ timestamp: new Date().toISOString(), level, event, ...details });
  const marker = socketMarkers[event];
  if (level === 'error') console.error(entry);
  else console.log(marker ? `${marker} ${entry}` : entry);
}
