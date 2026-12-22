import { z } from 'zod';
import { env } from '../config/env.js';

const iceServerSchema = z.object({
  urls: z.array(z.string().regex(/^(?:stun|turn|turns):/)).min(1),
  username: z.string().min(1).optional(),
  credential: z.string().min(1).optional(),
});
const credentialsSchema = z.object({ iceServers: z.array(iceServerSchema) });

export const generateIceServers = async () => {
  if (!env.TURN_KEY_ID) return [];

  const keyId = encodeURIComponent(env.TURN_KEY_ID);
  const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ttl: 3600 }),
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error(`TURN provider returned HTTP ${response.status}`);

  const { iceServers } = credentialsSchema.parse(await response.json());
  if (!iceServers.some(({ urls, username, credential }) =>
    username && credential && urls.some((url) => /^turns?:/.test(url))
  )) throw new Error('TURN provider returned no relay credentials');

  return iceServers;
};
