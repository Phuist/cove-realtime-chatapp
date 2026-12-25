import { createHash, randomBytes } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { env } from '../config/env.js';
import { OAuthFlow } from '../models/oauthFlow.model.js';
import { ApiError } from '../utils/apiError.js';

export const FLOW_TTL = 10 * 60 * 1000;
export const flowHash = (value) => createHash('sha256').update(value).digest('base64url');
const randomKey = () => randomBytes(32).toString('base64url');
const expiry = () => new Date(Date.now() + FLOW_TTL);
export const oauthProviders = {
  github: {
    label: 'GitHub', accountField: 'githubId', authorizationUrl: 'https://github.com/login/oauth/authorize',
    scope: 'read:user user:email', clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET,
    redirectUri: env.GITHUB_REDIRECT_URI,
  },
  google: {
    label: 'Google', accountField: 'googleId', authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    scope: 'openid email profile', clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: env.GOOGLE_REDIRECT_URI,
  },
};

const redirectUri = (provider) => {
  const { clientId, clientSecret, redirectUri: configuredUri, label } = oauthProviders[provider];
  const configured = configuredUri || (process.env.NODE_ENV !== 'production'
    ? `http://localhost:${env.PORT}/api/auth/${provider}/callback` : undefined);
  if (!clientId || !clientSecret || !configured ||
      (process.env.NODE_ENV === 'production' && !configured.startsWith('https://'))) {
    throw new ApiError(503, `Đăng nhập ${label} chưa được cấu hình`);
  }
  return configured;
};

export const startOAuthFlow = async (provider, context) => {
  const callback = redirectUri(provider);
  const { clientId, authorizationUrl, scope } = oauthProviders[provider];
  const state = randomKey();
  const verifier = randomKey();
  const nonce = provider === 'google' ? randomKey() : undefined;
  await OAuthFlow.create({ ...context, provider, nonce, key: flowHash(state), verifier, expiresAt: expiry() });
  const url = new URL(authorizationUrl);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    scope,
    state,
    code_challenge: flowHash(verifier),
    code_challenge_method: 'S256',
  }).toString();
  if (nonce) {
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('nonce', nonce);
  }
  return { state, url: url.toString() };
};

const liveFlow = (provider, key) => ({
  key: flowHash(key),
  expiresAt: { $gt: new Date() },
  // GitHub requests started before this deployment have no provider field.
  ...(provider === 'github' ? { $or: [{ provider }, { provider: { $exists: false } }] } : { provider }),
});
export const consumeOAuthState = (provider, state) => OAuthFlow.findOneAndDelete({ ...liveFlow(provider, state), verifier: { $exists: true } });

export const saveOAuthProfile = async (provider, profile) => {
  const key = randomKey();
  await OAuthFlow.create({ ...profile, provider, key: flowHash(key), expiresAt: expiry() });
  return key;
};

export const getOAuthProfile = (provider, key) => OAuthFlow.findOne({
  ...liveFlow(provider, key), [oauthProviders[provider].accountField]: { $exists: true },
});

const tokenSchema = z.object({ access_token: z.string().min(1) });
const userSchema = z.object({ id: z.number().int().positive(), name: z.string().nullish() });
const emailsSchema = z.array(z.object({ email: z.email(), primary: z.boolean(), verified: z.boolean() }));

const fetchJson = async (url, options, schema) => {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new ApiError(502, 'Nhà cung cấp đăng nhập tạm thời không phản hồi');
  const result = schema.safeParse(await response.json());
  if (!result.success) throw new ApiError(502, 'Không đọc được thông tin xác thực');
  return result.data;
};

const exchangeCode = (provider, code, verifier, endpoint, schema) => {
  const { clientId, clientSecret } = oauthProviders[provider];
  return fetchJson(endpoint, {
    method: 'POST', headers: { Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri(provider),
      code, code_verifier: verifier,
      ...(provider === 'google' ? { grant_type: 'authorization_code' } : {}),
    }),
  }, schema);
};

const readGithubIdentity = async (code, verifier) => {
  const { access_token: token } = await exchangeCode('github', code, verifier, 'https://github.com/login/oauth/access_token', tokenSchema);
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

const googleClient = new OAuth2Client();
const googleTokenSchema = z.object({ id_token: z.string().min(1) });
const googleClaimsSchema = z.object({
  sub: z.string().min(1).max(255), nonce: z.string(),
  email: z.email().optional(), email_verified: z.boolean().optional(),
  name: z.string().optional(), family_name: z.string().optional(), given_name: z.string().optional(),
});

export const readOAuthIdentity = async (provider, code, { verifier, nonce }) => {
  if (provider === 'github') return readGithubIdentity(code, verifier);

  const { id_token: idToken } = await exchangeCode('google', code, verifier, 'https://oauth2.googleapis.com/token', googleTokenSchema);
  const ticket = await googleClient.verifyIdToken({ idToken, audience: oauthProviders.google.clientId });
  const claims = googleClaimsSchema.parse(ticket.getPayload());
  if (!nonce || claims.nonce !== nonce) throw new ApiError(401, 'Phiên xác thực Google đã hết hạn');

  return {
    googleId: claims.sub,
    email: claims.email_verified ? claims.email?.toLowerCase() : undefined,
    familyName: claims.family_name?.trim() ?? '',
    givenName: (claims.given_name ?? claims.name)?.trim() ?? '',
  };
};
