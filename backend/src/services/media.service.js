import { isObjectIdOrHexString } from 'mongoose';
import { env } from '../config/env.js';
import { Media } from '../models/media.model.js';
import { User } from '../models/user.model.js';
import { Message } from '../models/message.model.js';
import { Conversation } from '../models/conversation.model.js';
import { ApiError } from '../utils/apiError.js';

const referencePrefix = 'media:';
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/bmp', 'image/x-icon']);
const purposes = new Set(['message', 'avatar', 'group-avatar']);

const getReference = (id) => referencePrefix + id;
const objectPath = (id) => 'cove/' + id;

const storageRequest = async (path, { headers, ...options } = {}) => {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
    throw new ApiError(503, 'Kho lưu trữ tệp chưa được cấu hình');
  }

  try {
    const response = await fetch(new URL('/storage/v1' + path, env.SUPABASE_URL), {
      ...options,
      headers: { ...headers, apikey: env.SUPABASE_SECRET_KEY },
      signal: AbortSignal.timeout(30_000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Storage HTTP ' + response.status);
    return response;
  } catch {
    throw new ApiError(502, 'Không thể truy cập kho lưu trữ tệp. Vui lòng thử lại.');
  }
};

export const storeMedia = async (file, owner, purpose) => {
  if (typeof purpose !== 'string' || !purposes.has(purpose)) {
    throw new ApiError(400, 'Mục đích tải tệp không hợp lệ');
  }
  const type = imageTypes.has(file.mimetype) ? 'image' : 'file';
  if (purpose !== 'message' && type !== 'image') {
    throw new ApiError(400, 'Ảnh đại diện phải là tệp ảnh được hỗ trợ');
  }
  const media = new Media({ owner, purpose, fileName: file.originalname, fileSize: file.size, type });
  const path = '/object/' + encodeURIComponent(env.SUPABASE_STORAGE_BUCKET) + '/' + objectPath(media.id);
  const contentType = type === 'image' ? file.mimetype : 'application/octet-stream';
  await storageRequest(path, { method: 'POST', headers: { 'Content-Type': contentType }, body: file.buffer });

  try {
    await media.save();
  } catch (error) {
    await storageRequest('/object/' + encodeURIComponent(env.SUPABASE_STORAGE_BUCKET), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [objectPath(media.id)] }),
    }).catch(() => console.error('Could not remove unattached upload', media.id));
    throw error;
  }

  return { mediaId: getReference(media.id), fileName: media.fileName, fileSize: media.fileSize, type };
};

export const requireOwnedMedia = async (reference, owner, purpose) => {
  const id = typeof reference === 'string' && reference.startsWith(referencePrefix)
    ? reference.slice(referencePrefix.length) : '';
  const media = isObjectIdOrHexString(id) ? await Media.findOne({ _id: id, owner, purpose }) : null;
  if (!media) throw new ApiError(400, 'Tệp đính kèm không hợp lệ');
  return media;
};

export const signMedia = async (reference, userId) => {
  const id = typeof reference === 'string' && reference.startsWith(referencePrefix)
    ? reference.slice(referencePrefix.length) : '';
  const media = isObjectIdOrHexString(id) ? await Media.findById(id) : null;
  if (!media) throw new ApiError(404, 'Không tìm thấy tệp');

  let allowed;
  if (media.purpose === 'avatar') {
    allowed = await User.exists({ _id: media.owner, avatar: reference });
  } else if (media.purpose === 'group-avatar') {
    allowed = await Conversation.exists({ isGroup: true, groupAvatar: reference, members: userId });
  } else {
    const conversations = await Message.distinct('conversation', { mediaUrl: reference, isDeleted: { $ne: true } });
    allowed = await Conversation.exists({ _id: { $in: conversations }, members: userId });
  }
  if (!allowed) throw new ApiError(404, 'Không tìm thấy tệp');

  const expiresIn = 300;
  const path = '/object/sign/' + encodeURIComponent(env.SUPABASE_STORAGE_BUCKET) + '/' + objectPath(media.id);
  const response = await storageRequest(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn }),
  });
  const { signedURL } = await response.json();
  if (typeof signedURL !== 'string' || !signedURL.startsWith('/object/sign/')) {
    throw new ApiError(502, 'Kho lưu trữ trả về liên kết không hợp lệ');
  }
  const url = new URL('/storage/v1' + signedURL, env.SUPABASE_URL);
  if (media.type === 'file') url.searchParams.set('download', media.fileName);
  return { url: url.href, expiresIn };
};
