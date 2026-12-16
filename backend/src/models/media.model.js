import mongoose from 'mongoose';

const mediaSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  purpose: { type: String, enum: ['message', 'avatar', 'group-avatar'], required: true },
  fileName: { type: String, required: true },
  fileSize: { type: Number, required: true },
  type: { type: String, enum: ['image', 'file'], required: true },
}, { timestamps: true });

export const Media = mongoose.model('Media', mediaSchema);
