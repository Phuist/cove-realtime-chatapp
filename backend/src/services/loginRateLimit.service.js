import { createHmac, randomUUID } from 'node:crypto';
import { createClient } from 'redis';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

const maxAttempts = 5;
const windowSeconds = 300;
const redis = env.REDIS_URL ? createClient({
  url: env.REDIS_URL,
  disableOfflineQueue: true,
  socket: { connectTimeout: 1500, reconnectStrategy: false },
}) : null;

redis?.on('error', (error) => console.error('Lỗi kết nối Redis:', error.code ?? error.name));

let connecting;
async function readyClient() {
  if (redis.isReady) return redis;
  connecting ??= redis.connect().finally(() => { connecting = undefined; });
  await connecting;
  return redis;
}

// Reserve a slot before checking the password so simultaneous requests share the same limit.
const reserveAttempt = `
  local count = tonumber(redis.call('HGET', KEYS[1], 'attempts') or '0')
  if count >= tonumber(ARGV[1]) then
    return {false, math.max(1, redis.call('TTL', KEYS[1]))}
  end
  local window = redis.call('HGET', KEYS[1], 'window')
  if not window then
    window = ARGV[3]
    redis.call('HSET', KEYS[1], 'window', window, 'attempts', 0)
    redis.call('EXPIRE', KEYS[1], ARGV[2])
  end
  redis.call('HINCRBY', KEYS[1], 'attempts', 1)
  return {window, 0}
`;

// A successful login from an earlier window must never clear a newer window.
const clearAttemptWindow = `
  if redis.call('HGET', KEYS[1], 'window') == ARGV[1] then
    return redis.call('DEL', KEYS[1])
  end
  return 0
`;

export async function beginLoginAttempt(email) {
  if (!redis) return null;

  const digest = createHmac('sha256', env.ACCESS_TOKEN_SECRET).update('login-rate-limit:' + email).digest('hex');
  const key = `cove:login:attempts:${digest}`;
  try {
    const client = await readyClient();
    const [windowId, retryAfter] = await client.withCommandOptions({ timeout: 1500, rejectInFlight: true })
      .eval(reserveAttempt, { keys: [key], arguments: [String(maxAttempts), String(windowSeconds), randomUUID()] });
    return { key, windowId, retryAfter };
  } catch {
    throw new ApiError(503, 'Tạm thời không thể đăng nhập. Vui lòng thử lại sau.');
  }
}

export async function resetLoginAttempts(attempt) {
  if (!attempt) return;
  try {
    const client = await readyClient();
    await client.withCommandOptions({ timeout: 1500, rejectInFlight: true })
      .eval(clearAttemptWindow, { keys: [attempt.key], arguments: [attempt.windowId] });
  } catch {
    // The attempt window expires on its own if Redis is briefly unavailable.
    console.error('Không thể xóa bộ đếm đăng nhập sau khi đăng nhập thành công.');
  }
}
