import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { signMedia, storeMedia } from '../services/media.service.js';

export const uploadFile = async (req, res, next) => {
  try {
    if (!req.file || req.file.size === 0) {
      throw new ApiError(400, 'Vui lòng chọn tập tin có nội dung để tải lên');
    }
    const data = await storeMedia(req.file, req.userId, req.body.purpose);
    res.status(200).json(new ApiResponse(200, data, 'Tải tập tin lên thành công'));
  } catch (error) {
    next(error);
  }
};

export const getMediaLink = async (req, res, next) => {
  try {
    const data = await signMedia(req.params.reference, req.userId);
    res.set('Cache-Control', 'private, no-store');
    res.json(new ApiResponse(200, data));
  } catch (error) {
    next(error);
  }
};
