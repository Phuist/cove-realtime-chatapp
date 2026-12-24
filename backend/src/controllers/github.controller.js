import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { createUserSession, refreshAccessToken, registerUser } from '../services/auth.service.js';
import {
  FLOW_TTL, consumeGithubState, flowHash, getGithubProfile, readGithubIdentity, saveGithubProfile, startGithubFlow,
} from '../services/github.service.js';
import { beginLoginAttempt, resetLoginAttempts } from '../services/loginRateLimit.service.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { githubProfileSchema } from '../validators/auth.validator.js';
import { COOKIE_OPTIONS } from './auth.controller.js';

const stateCookie = 'cove_github_state';
const profileCookie = 'cove_github_profile';
const flowCookieOptions = {
  httpOnly: true, sameSite: 'lax', secure: COOKIE_OPTIONS.secure, path: '/api/auth/github',
};
const setFlowCookie = (res, name, value) => res.cookie(name, value, { ...flowCookieOptions, maxAge: FLOW_TTL });
const go = (res, path, status) => {
  const url = new URL(path, env.CLIENT_URL);
  if (status) url.searchParams.set('github', status);
  return res.redirect(303, url.toString());
};
const profileKey = (req) => req.cookies[profileCookie];
const requireProfile = async (req) => {
  const key = profileKey(req);
  const profile = typeof key === 'string' ? await getGithubProfile(key) : null;
  if (!profile) throw new ApiError(410, 'Phiên đăng ký GitHub đã hết hạn. Vui lòng thử lại.');
  return profile;
};
const setSession = async (res, user) => {
  const { accessToken, refreshToken } = await createUserSession(user);
  res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);
  return { user, accessToken };
};

export const startGithubLogin = async (req, res) => {
  const from = req.query.from === 'register' ? 'register' : 'login';
  try {
    const { state, url } = await startGithubFlow({ from });
    res.clearCookie(profileCookie, flowCookieOptions);
    setFlowCookie(res, stateCookie, state);
    return res.redirect(303, url);
  } catch {
    return go(res, `/${from}`, 'unavailable');
  }
};

export const startGithubLink = async (req, res) => {
  const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
  const { user } = await refreshAccessToken(req.cookies.refreshToken);
  if (String(user._id) !== req.userId) throw new ApiError(401, 'Phiên đăng nhập đã thay đổi');
  if (user.githubId) throw new ApiError(409, 'Tài khoản đã liên kết GitHub');
  const attempt = await beginLoginAttempt(user.email);
  if (attempt?.retryAfter > 0) {
    res.set('Retry-After', String(attempt.retryAfter));
    throw new ApiError(429, `Thử lại sau ${attempt.retryAfter} giây.`);
  }
  if (!(await user.comparePassword(password))) throw new ApiError(403, 'Mật khẩu xác nhận không đúng');
  await resetLoginAttempts(attempt);
  const { state, url } = await startGithubFlow({ userId: user._id, sessionBinding: flowHash(req.cookies.refreshToken) });
  setFlowCookie(res, stateCookie, state);
  return res.json(new ApiResponse(200, { url }));
};

export const githubCallback = async (req, res) => {
  const { state, code, error } = req.query;
  if (typeof state !== 'string' || state !== req.cookies[stateCookie]) return go(res, '/login', 'expired');
  res.clearCookie(stateCookie, flowCookieOptions);
  let destination = '/login';
  try {
    const flow = await consumeGithubState(state);
    if (!flow) return go(res, destination, 'expired');
    destination = flow.userId ? '/chat' : `/${flow.from}`;
    if (error === 'access_denied') return go(res, destination, 'cancelled');
    if (typeof code !== 'string' || error) return go(res, destination, 'unavailable');

    const profile = await readGithubIdentity(code, flow.verifier);
    if (flow.userId) {
      const token = req.cookies.refreshToken;
      if (typeof token !== 'string' || flowHash(token) !== flow.sessionBinding) return go(res, destination, 'expired');
      const { user } = await refreshAccessToken(token);
      if (!user._id.equals(flow.userId)) return go(res, destination, 'expired');
      if (!profile.email || user.email !== profile.email) return go(res, destination, 'email_mismatch');
      await User.init();
      const result = await User.updateOne(
        { _id: user._id, email: profile.email, $or: [{ githubId: { $exists: false } }, { githubId: profile.githubId }] },
        { $set: { githubId: profile.githubId } },
      );
      return go(res, destination, result.matchedCount ? 'linked' : 'already_linked');
    }

    const existing = await User.findOne({ githubId: profile.githubId });
    if (existing) {
      await setSession(res, existing);
      return go(res, '/chat');
    }
    if (!profile.email) return go(res, destination, 'email_unverified');
    if (await User.exists({ email: profile.email })) return go(res, '/login', 'email_exists');
    setFlowCookie(res, profileCookie, await saveGithubProfile(profile));
    return go(res, '/auth/complete');
  } catch (failure) {
    if (failure?.code === 11000) return go(res, destination, 'already_linked');
    if (failure?.statusCode === 401) return go(res, destination, 'expired');
    return go(res, destination, 'unavailable');
  }
};

export const readGithubProfile = async (req, res) => {
  const { email, familyName, givenName } = await requireProfile(req);
  return res.json(new ApiResponse(200, { email, familyName, givenName }));
};

export const completeGithubProfile = async (req, res) => {
  const names = githubProfileSchema.parse(req.body);
  const profile = await requireProfile(req);
  await User.init();
  const user = await registerUser({ ...names, email: profile.email, githubId: profile.githubId });
  const data = await setSession(res, user);
  await profile.deleteOne();
  res.clearCookie(profileCookie, flowCookieOptions);
  return res.status(201).json(new ApiResponse(201, data));
};
