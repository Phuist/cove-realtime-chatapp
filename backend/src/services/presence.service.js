import { createClient } from 'redis';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { logPresence } from '../utils/presenceLog.js';

const leaseMs = 60_000;
const heartbeatMs = 20_000;
const sweepMs = 5_000;
const expiryIndex = 'cove:presence:expirations';
const presenceKey = (userId) => 'cove:presence:user:' + userId;
const localUsers = new Set();

const redis = env.REDIS_URL ? createClient({
  url: env.REDIS_URL,
  disableOfflineQueue: true,
  socket: { connectTimeout: 1500, reconnectStrategy: false },
}) : null;

let connecting;
let retryRedisAt = 0;

function reportRedisError(error) {
  if (!retryRedisAt) logPresence('error', 'presence.redis_unavailable', { errorCode: error.code ?? error.name });
  retryRedisAt = Date.now() + sweepMs;
}

redis?.on('error', reportRedisError);

async function withRedis(operation) {
  if (!redis || (!redis.isReady && Date.now() < retryRedisAt)) return;
  try {
    if (!redis.isReady) {
      connecting ??= redis.connect().finally(() => { connecting = undefined; });
      await connecting;
    }
    const result = await operation(redis.withCommandOptions({ timeout: 1500, rejectInFlight: true }));
    retryRedisAt = 0;
    return result;
  } catch (error) {
    reportRedisError(error);
  }
}

function refreshLeases(client, userIds, now) {
  const transaction = client.multi();
  for (const userId of userIds) {
    transaction.set(presenceKey(userId), '1', { PX: leaseMs });
    transaction.zAdd(expiryIndex, { score: now + leaseMs, value: userId });
  }
  return transaction.exec();
}

export async function populatePresence(users) {
  const members = users.filter((user) => user?._id);
  const ids = [...new Set(members.map((user) => String(user._id)))];
  if (!ids.length) return;

  const leases = await withRedis((client) => client.mGet(ids.map(presenceKey)));
  const online = new Set(ids.filter((id, index) => leases?.[index] === '1' || localUsers.has(id)));
  for (const user of members) user.isOnline = online.has(String(user._id));
}

export function trackPresence(io) {
  let transitions = Promise.resolve();
  const pendingOffline = new Set();
  let nextHeartbeat = 0;
  let sweeping = false;

  // Cove runs one Socket.IO process. Serialize Redis writes with the sweep so a
  // reconnect cannot race expiry or revive a lease after its last tab closes.
  const enqueue = (work) => {
    transitions = transitions.then(work).catch((error) => {
      logPresence('error', 'presence.update_failed', { errorCode: error.code ?? error.name });
    });
    return transitions;
  };

  async function saveLastSeen(userId, lastSeenAt) {
    try {
      await User.updateOne({ _id: userId }, { $max: { lastSeenAt } });
    } catch (error) {
      logPresence('error', 'presence.last_seen_failed', { userId, errorCode: error.code ?? error.name });
    }
  }

  const timer = redis && setInterval(() => {
    if (sweeping) return;
    sweeping = true;
    void enqueue(async () => {
      try {
        await withRedis(async (client) => {
          const now = Date.now();
          if (pendingOffline.size) {
            const ids = [...pendingOffline];
            const transaction = client.multi();
            for (const userId of ids) {
              transaction.del(presenceKey(userId));
              transaction.zRem(expiryIndex, userId);
            }
            await transaction.exec();
            for (const userId of ids) pendingOffline.delete(userId);
          }
          if (now >= nextHeartbeat && localUsers.size) {
            await refreshLeases(client, localUsers, now);
            nextHeartbeat = now + heartbeatMs;
          }
          const expired = await client.zRangeByScoreWithScores(expiryIndex, 0, now);
          if (!expired.length) return;
          const expiredIds = expired.map(({ value }) => value);
          await client.multi()
            .del(expiredIds.map(presenceKey))
            .zRem(expiryIndex, expiredIds)
            .exec();
          for (const { value: userId, score } of expired) {
            if (localUsers.has(userId)) continue;
            const lastSeenAt = new Date(score - leaseMs);
            io.emit('user:offline', { userId, lastSeenAt });
            logPresence('info', 'presence.offline', { userId, reason: 'redis lease expired', socketsLeft: 0, lastSeenAt });
            void saveLastSeen(userId, lastSeenAt);
          }
        });
      } finally {
        sweeping = false;
      }
    });
  }, sweepMs).unref();

  io.httpServer.once('close', () => { if (timer) clearInterval(timer); });

  return {
    online(userId, logDetails) {
      localUsers.add(userId);
      pendingOffline.delete(userId);
      void enqueue(async () => {
        if (!localUsers.has(userId)) return;
        await withRedis((client) => refreshLeases(client, [userId], Date.now()));
        if (localUsers.has(userId)) {
          io.emit('user:online', { userId });
          logPresence('info', 'presence.online', logDetails());
        }
      });
    },
    offline(userId, logDetails) {
      const lastSeenAt = new Date();
      localUsers.delete(userId);
      void saveLastSeen(userId, lastSeenAt);
      void enqueue(async () => {
        if (localUsers.has(userId)) return;
        const cleared = await withRedis((client) => client.multi()
          .del(presenceKey(userId))
          .zRem(expiryIndex, userId)
          .exec());
        if (localUsers.has(userId)) return;
        if (redis && !cleared) pendingOffline.add(userId);
        io.emit('user:offline', { userId, lastSeenAt });
        logPresence('info', 'presence.offline', { ...logDetails(), lastSeenAt });
      });
    },
  };
}
