import { ApiError } from './apiError.js';

export const getProfileName = ({ familyName, givenName }) => {
  if (familyName === undefined && givenName === undefined) return null;
  if (typeof familyName !== 'string' || typeof givenName !== 'string' || !givenName.trim()) {
    throw new ApiError(400, 'Vui lòng cung cấp họ và tên hợp lệ');
  }

  const family = familyName.trim();
  const given = givenName.trim();
  return { familyName: family, givenName: given, fullName: [family, given].filter(Boolean).join(' ') };
};
