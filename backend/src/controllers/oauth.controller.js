import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { createUserSession, refreshAccessToken, registerUser } from '../services/auth.service.js';
import {
  FLOW_TTL, consumeOAuthState, flowHash, getOAuthProfile, oauthProviders, readOAuthIdentity, saveOAuthProfile, startOAuthFlow,
} from '../services/oauth.service.js';
import { beginLoginAttempt, resetLoginAttempts } from '../services/loginRateLimit.service.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { oauthProfileSchema } from '../validators/auth.validator.js';
import { COOKIE_OPTIONS } from './auth.controller.js';

const passwordSchema = z.object({ password: z.string().min(1) });

const setSession = async (res, user) => {
  const { accessToken, refreshToken } = await createUserSession(user);
  res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);
  return { user, accessToken };
};

export const createOAuthController = (provider) => {
  const { label, accountField } = oauthProviders[provider];
  const stateCookie = `cove_${provider}_state`;
  const profileCookie = `cove_${provider}_profile`;
  const cookieOptions = {
    httpOnly: true, sameSite: 'lax', secure: COOKIE_OPTIONS.secure, path: `/api/auth/${provider}`,
  };
  const setFlowCookie = (res, name, value) => res.cookie(name, value, { ...cookieOptions, maxAge: FLOW_TTL });
  const go = (res, path, status) => {
    const url = new URL(path, env.CLIENT_URL);
    if (status) url.searchParams.set(provider, status);
    return res.redirect(303, url.toString());
  };
  const requireProfile = async (req) => {
    const key = req.cookies[profileCookie];
    const profile = typeof key === 'string' ? await getOAuthProfile(provider, key) : null;
    if (!profile) throw new ApiError(410, `Phiên đăng ký ${label} đã hết hạn. Vui lòng thử lại.`);
    return profile;
  };

  const startLogin = async (req, res) => {
    const from = req.query.from === 'register' ? 'register' : 'login';
    try {
      const { state, url } = await startOAuthFlow(provider, { from });
      res.clearCookie(profileCookie, cookieOptions);
      setFlowCookie(res, stateCookie, state);
      return res.redirect(303, url);
    } catch {
      return go(res, `/${from}`, 'unavailable');
    }
  };

  const startLink = async (req, res) => {
    const { password } = passwordSchema.parse(req.body);
    const token = req.cookies.refreshToken;
    const { user } = await refreshAccessToken(token);
    if (String(user._id) !== req.userId) throw new ApiError(401, 'Phiên đăng nhập đã thay đổi');
    if (user[accountField]) throw new ApiError(409, `Tài khoản đã liên kết ${label}`);
    const attempt = await beginLoginAttempt(user.email);
    if (attempt?.retryAfter > 0) {
      res.set('Retry-After', String(attempt.retryAfter));
      throw new ApiError(429, `Thử lại sau ${attempt.retryAfter} giây.`);
    }
    if (!(await user.comparePassword(password))) throw new ApiError(403, 'Mật khẩu xác nhận không đúng');
    await resetLoginAttempts(attempt);
    const { state, url } = await startOAuthFlow(provider, { userId: user._id, sessionBinding: flowHash(token) });
    setFlowCookie(res, stateCookie, state);
    return res.json(new ApiResponse(200, { url }));
  };

  const callback = async (req, res) => {
    const { state, code, error } = req.query;
    if (typeof state !== 'string' || state !== req.cookies[stateCookie]) return go(res, '/login', 'expired');
    res.clearCookie(stateCookie, cookieOptions);
    let destination = '/login';
    try {
      const flow = await consumeOAuthState(provider, state);
      if (!flow) return go(res, destination, 'expired');
      destination = flow.userId ? '/chat' : flow.from === 'register' ? '/register' : '/login';
      if (error === 'access_denied') return go(res, destination, 'cancelled');
      if (typeof code !== 'string' || error) return go(res, destination, 'unavailable');

      const profile = await readOAuthIdentity(provider, code, flow);
      const providerId = profile[accountField];
      if (flow.userId) {
        const token = req.cookies.refreshToken;
        if (typeof token !== 'string' || flowHash(token) !== flow.sessionBinding) return go(res, destination, 'expired');
        const { user } = await refreshAccessToken(token);
        if (!user._id.equals(flow.userId)) return go(res, destination, 'expired');
        if (!profile.email || user.email !== profile.email) return go(res, destination, 'email_mismatch');
        await User.init();
        const result = await User.updateOne(
          { _id: user._id, email: profile.email, $or: [{ [accountField]: { $exists: false } }, { [accountField]: providerId }] },
          { $set: { [accountField]: providerId } },
        );
        return go(res, destination, result.matchedCount ? 'linked' : 'already_linked');
      }

      const existing = await User.findOne({ [accountField]: providerId });
      if (existing) {
        await setSession(res, existing);
        return go(res, '/chat');
      }
      if (!profile.email) return go(res, destination, 'email_unverified');
      if (await User.exists({ email: profile.email })) return go(res, '/login', 'email_exists');
      setFlowCookie(res, profileCookie, await saveOAuthProfile(provider, profile));
      return go(res, provider === 'github' ? '/auth/complete' : '/auth/complete?provider=google');
    } catch (failure) {
      if (failure?.code === 11000) return go(res, destination, 'already_linked');
      if (failure?.statusCode === 401) return go(res, destination, 'expired');
      return go(res, destination, 'unavailable');
    }
  };

  const readProfile = async (req, res) => {
    const { email, familyName, givenName } = await requireProfile(req);
    return res.json(new ApiResponse(200, { email, familyName, givenName }));
  };

  const completeProfile = async (req, res) => {
    const names = oauthProfileSchema.parse(req.body);
    const profile = await requireProfile(req);
    await User.init();
    const user = await registerUser({ ...names, email: profile.email, [accountField]: profile[accountField] });
    const data = await setSession(res, user);
    await profile.deleteOne();
    res.clearCookie(profileCookie, cookieOptions);
    return res.status(201).json(new ApiResponse(201, data));
  };

  return { startLogin, callback, readProfile, completeProfile, startLink };
};
