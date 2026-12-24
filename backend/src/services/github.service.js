import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { GithubFlow } from '../models/githubFlow.model.js';
import { ApiError } from '../utils/apiError.js';

export const FLOW_TTL = 10 * 60 * 1000;
export const flowHash = (value) => createHash('sha256').update(value).digest('base64url');
const randomKey = () => randomBytes(32).toString('base64url');
const expiry = () => new Date(Date.now() + FLOW_TTL);
const callbackPath = '/api/auth/github/callback';

const redirectUri = () => {
  const configured = env.GITHUB_REDIRECT_URI || (process.env.NODE_ENV !== 'production'
    ? `http://localhost:${env.PORT}${callbackPath}` : undefined);
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !configured ||
      (process.env.NODE_ENV === 'production' && !configured.startsWith('https://'))) {
    throw new ApiError(503, 'Đăng nhập GitHub chưa được cấu hình');
  }
  return configured;
};

export const startGithubFlow = async (context) => {
  const callback = redirectUri();
  const state = randomKey();
  const verifier = randomKey();
  await GithubFlow.create({ ...context, key: flowHash(state), verifier, expiresAt: expiry() });
  const url = new URL('https://github.com/login/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: callback,
    scope: 'read:user user:email',
    state,
    code_challenge: flowHash(verifier),
    code_challenge_method: 'S256',
  }).toString();
  return { state, url: url.toString() };
};

const liveFlow = (key) => ({ key: flowHash(key), expiresAt: { $gt: new Date() } });
export const consumeGithubState = (state) => GithubFlow.findOneAndDelete({ ...liveFlow(state), verifier: { $exists: true } });

export const saveGithubProfile = async (profile) => {
  const key = randomKey();
  await GithubFlow.create({ ...profile, key: flowHash(key), expiresAt: expiry() });
  return key;
};

export const getGithubProfile = (key) => GithubFlow.findOne({ ...liveFlow(key), githubId: { $exists: true } });

const tokenSchema = z.object({ access_token: z.string().min(1) });
const userSchema = z.object({ id: z.number().int().positive(), name: z.string().nullish() });
const emailsSchema = z.array(z.object({ email: z.email(), primary: z.boolean(), verified: z.boolean() }));

const fetchJson = async (url, options, schema) => {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new ApiError(502, 'GitHub tạm thời không phản hồi');
  const result = schema.safeParse(await response.json());
  if (!result.success) throw new ApiError(502, 'Không đọc được thông tin xác thực từ GitHub');
  return result.data;
};

export const readGithubIdentity = async (code, verifier) => {
  const { access_token: token } = await fetchJson('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      redirect_uri: redirectUri(),
      code,
      code_verifier: verifier,
    }),
  }, tokenSchema);
  const options = { headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'Cove' } };
  const [account, emails] = await Promise.all([
    fetchJson('https://api.github.com/user', options, userSchema),
    fetchJson('https://api.github.com/user/emails', options, emailsSchema),
  ]);
  const primaryEmail = emails.find(({ primary, verified }) => primary && verified);
  const names = account.name?.trim().split(/\s+/).filter(Boolean) ?? [];
  return {
    githubId: String(account.id),
    email: primaryEmail?.email.toLowerCase(),
    familyName: names.length > 1 ? names.slice(0, -1).join(' ') : '',
    givenName: names.at(-1) ?? '',
  };
};
