import { populatePresence } from './presence.service.js';
import { User } from '../models/user.model.js';
import { ApiError } from '../utils/apiError.js';
import { getProfileName } from '../utils/profileName.js';
import { requireOwnedMedia } from './media.service.js';

export const getUserProfile = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'Không tìm thấy thông tin người dùng');
  }
  await populatePresence([user]);
  return user;
};

export const updateUserProfile = async (userId, { fullName, familyName, givenName, avatar }) => {
  const name = getProfileName({ familyName, givenName });
  const fields = name ?? {};
  const updates = { $set: fields };
  if (!name && fullName !== undefined) {
    fields.fullName = fullName.trim();
    updates.$unset = { familyName: 1, givenName: 1 };
  }
  if (avatar !== undefined) {
    if (avatar !== '') await requireOwnedMedia(avatar, userId, 'avatar');
    fields.avatar = avatar;
  }

  const user = await User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  });

  if (!user) {
    throw new ApiError(404, 'Không tìm thấy thông tin người dùng');
  }

  await populatePresence([user]);
  return user;
};

export const searchUsers = async (currentUserId, searchQuery) => {
  if (typeof searchQuery !== 'string') return [];

  const username = searchQuery.trim().replace(/^@/, '');
  if (!username) return [];

  const query = username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const users = await User.find({
    _id: { $ne: currentUserId },
    username: new RegExp(query, 'i'),
  })
    .select('_id username fullName email avatar isOnline lastSeenAt')
    .limit(20);

  await populatePresence(users);
  return users;
};
