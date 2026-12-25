import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { User } from '../models/user.model.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { getProfileName } from '../utils/profileName.js';

const usernameTaken = () => {
  const message = 'Tên tài khoản đã tồn tại, vui lòng chọn tên khác';
  return new ApiError(409, message, [{ field: 'username', message }]);
};

const emailTaken = () => new ApiError(409, 'Email đã được sử dụng, vui lòng chọn email khác');

export const isUsernameAvailable = async (username) => !(await User.exists({ username }));

export const generateTokens = (userId) => {
  const accessToken = jwt.sign({ userId }, env.ACCESS_TOKEN_SECRET, {
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN,
  });

  const refreshToken = jwt.sign({ userId }, env.REFRESH_TOKEN_SECRET, {
    expiresIn: env.REFRESH_TOKEN_EXPIRES_IN,
    jwtid: randomUUID(),
  });

  return { accessToken, refreshToken };
};

export const registerUser = async ({ familyName, givenName, email, username, password, githubId, googleId }) => {
  const name = getProfileName({ familyName, givenName });
  const existingUser = await User.findOne({
    $or: [{ username }, { email }],
  });
  if (existingUser) {
    if (existingUser.username === username) {
      throw usernameTaken();
    }
    throw emailTaken();
  }

  try {
    return await User.create({ ...name, email, username, password, githubId, googleId });
  } catch (error) {
    if (error?.code === 11000 && error.keyPattern?.username) throw usernameTaken();
    if (error?.code === 11000 && error.keyPattern?.email) throw emailTaken();
    if (error?.code === 11000 && error.keyPattern?.githubId) throw new ApiError(409, 'GitHub này đã được liên kết');
    if (error?.code === 11000 && error.keyPattern?.googleId) throw new ApiError(409, 'Google này đã được liên kết');
    throw error;
  }
};

export const loginUser = async ({ email, password }) => {
  const user = await User.findOne({ email });
  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Sai email hoặc mật khẩu');
  }
  return createUserSession(user);
};

export const createUserSession = async (user) => {
  const { accessToken, refreshToken } = generateTokens(user._id.toString());

  // Save refresh token to user document in DB
  await User.findByIdAndUpdate(user._id, {
    $push: { refreshTokens: refreshToken },
  });

  return { user, accessToken, refreshToken };
};

export const refreshAccessToken = async (refreshToken) => {
  if (!refreshToken) {
    throw new ApiError(401, 'Refresh Token là bắt buộc');
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.REFRESH_TOKEN_SECRET);
  } catch (err) {
    throw new ApiError(401, 'Refresh Token không hợp lệ hoặc đã hết hạn');
  }

  const user = await User.findById(decoded.userId);
  if (!user || !user.refreshTokens.includes(refreshToken)) {
    throw new ApiError(401, 'Refresh Token đã bị vô hiệu hóa hoặc không tồn tại');
  }

  const accessToken = jwt.sign({ userId: user._id.toString() }, env.ACCESS_TOKEN_SECRET, {
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN,
  });

  return { accessToken, user };
};

export const logoutUser = async (refreshToken) => {
  if (!refreshToken) return;

  try {
    const decoded = jwt.verify(refreshToken, env.REFRESH_TOKEN_SECRET);
    await User.updateOne({ _id: decoded.userId }, { $pull: { refreshTokens: refreshToken } });
  } catch (err) {
    // Ignore error if token is expired or invalid during logout
  }
};

export const getCurrentUser = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'Không tìm thấy thông tin người dùng');
  }
  return user;
};
