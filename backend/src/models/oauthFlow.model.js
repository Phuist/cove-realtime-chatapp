import mongoose from 'mongoose';

const oauthFlowSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  provider: { type: String, enum: ['github', 'google'] },
  nonce: String,
  verifier: String,
  from: { type: String, enum: ['login', 'register'] },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  sessionBinding: String,
  githubId: String,
  googleId: String,
  email: String,
  familyName: String,
  givenName: String,
});

export const OAuthFlow = mongoose.model('OAuthFlow', oauthFlowSchema, 'githubflows');
