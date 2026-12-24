import mongoose from 'mongoose';

const githubFlowSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  verifier: String,
  from: { type: String, enum: ['login', 'register'] },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  sessionBinding: String,
  githubId: String,
  email: String,
  familyName: String,
  givenName: String,
});

export const GithubFlow = mongoose.model('GithubFlow', githubFlowSchema);
