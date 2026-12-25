import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username là bắt buộc'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, 'Username tối thiểu 3 ký tự'],
    },
    password: {
      type: String,
      required: [function () { return !this.githubId && !this.googleId; }, 'Mật khẩu là bắt buộc'],
      minlength: [8, 'Mật khẩu tối thiểu 8 ký tự'],
    },
    githubId: { type: String, unique: true, sparse: true },
    googleId: { type: String, unique: true, sparse: true },
    email: {
      type: String,
      required: [true, 'Email là bắt buộc'],
      unique: true,
      trim: true,
      lowercase: true,
    },
    fullName: {
      type: String,
      required: [true, 'Họ tên là bắt buộc'],
      trim: true,
    },
    familyName: { type: String, trim: true },
    givenName: { type: String, trim: true },
    avatar: {
      type: String,
      default: '',
    },
    refreshTokens: [
      {
        type: String,
      },
    ],
    isOnline: {
      type: Boolean,
      default: false,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password') || !this.password) return;

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Method: Compare plain password with hashed password in DB
userSchema.methods.comparePassword = async function (candidatePassword) {
  return Boolean(this.password) && bcrypt.compare(candidatePassword, this.password);
};

// Transform toJSON to hide sensitive fields
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    if (doc.isSelected('password')) ret.hasPassword = Boolean(ret.password);
    delete ret.password;
    ret.githubLinked = Boolean(ret.githubId);
    ret.googleLinked = Boolean(ret.googleId);
    delete ret.githubId;
    delete ret.googleId;
    delete ret.refreshTokens;
    delete ret.__v;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
