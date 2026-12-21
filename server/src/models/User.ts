import bcrypt from 'bcryptjs';
import { Schema, model, type HydratedDocument, type Model, type Types } from 'mongoose';
import { PERMISSIONS, ROLES, type Permission, type Role } from '../config/permissions.js';
import { NOTIFICATION_TYPES, type NotificationType } from './Notification.js';

export const LANGUAGES = ['fr', 'ar', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

const BCRYPT_ROUNDS = 12;
export const MAX_FAILED_LOGINS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

/** How a person wants to be told about things, chosen on their account page. */
export interface NotificationSettings {
  /** Play a short sound when a notification arrives. */
  sound: boolean;
  /** Show a system notification when the app is in the background. */
  desktop: boolean;
  /** Kinds of notification the person does not want at all. */
  mutedTypes: NotificationType[];
  /** Also receive messages by email, when the clinic has set it up. */
  email: boolean;
  /** Also receive messages on WhatsApp (patients), when the clinic has set it up. */
  whatsapp: boolean;
}

export interface IUser {
  _id: Types.ObjectId;
  role: Role;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  passwordHash: string;
  preferredLanguage: Language;
  permissions: Permission[];
  isActive: boolean;
  mustChangePassword: boolean;
  failedLoginAttempts: number;
  lockUntil?: Date;
  lastLoginAt?: Date;
  passwordChangedAt?: Date;
  /** Incremented to invalidate every session of the user (password change, deactivation). */
  tokenVersion: number;
  dateOfBirth?: Date;
  gender?: 'female' | 'male';
  notificationSettings: NotificationSettings;
  createdBy?: Types.ObjectId;
  /** The patient opened the account themselves on the website. */
  selfRegistered?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserMethods {
  setPassword(plain: string): Promise<void>;
  verifyPassword(plain: string): Promise<boolean>;
  isLocked(): boolean;
}

export type UserDocument = HydratedDocument<IUser, IUserMethods>;
type UserModel = Model<IUser, object, IUserMethods>;

const userSchema = new Schema<IUser, UserModel, IUserMethods>(
  {
    role: { type: String, enum: ROLES, required: true, index: true },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 20 },
    passwordHash: { type: String, required: true, select: false },
    preferredLanguage: { type: String, enum: LANGUAGES, default: 'fr' },
    permissions: { type: [{ type: String, enum: PERMISSIONS }], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    mustChangePassword: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    lastLoginAt: { type: Date },
    passwordChangedAt: { type: Date },
    tokenVersion: { type: Number, default: 0, select: false },
    dateOfBirth: { type: Date },
    gender: { type: String, enum: ['female', 'male'] },
    notificationSettings: {
      type: new Schema<NotificationSettings>(
        {
          sound: { type: Boolean, default: true },
          desktop: { type: Boolean, default: false },
          mutedTypes: { type: [{ type: String, enum: NOTIFICATION_TYPES }], default: [] },
          email: { type: Boolean, default: true },
          whatsapp: { type: Boolean, default: true },
        },
        { _id: false },
      ),
      default: () => ({}),
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    selfRegistered: { type: Boolean },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        delete ret.failedLoginAttempts;
        delete ret.lockUntil;
        delete ret.tokenVersion;
        return ret;
      },
    },
  },
);

// Login identifiers are unique when present.
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });
userSchema.index({ lastName: 1, firstName: 1 });

userSchema.pre('validate', function () {
  if (!this.email && !this.phone) {
    this.invalidate('email', 'EMAIL_OR_PHONE_REQUIRED');
  }
  if (this.role !== 'staff') this.permissions = [];
});

userSchema.methods.setPassword = async function (plain: string) {
  this.passwordHash = await bcrypt.hash(plain, BCRYPT_ROUNDS);
  this.passwordChangedAt = new Date();
};

userSchema.methods.verifyPassword = async function (plain: string) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.isLocked = function () {
  return Boolean(this.lockUntil && this.lockUntil.getTime() > Date.now());
};

export const User = model<IUser, UserModel>('User', userSchema);

/** Used to keep login timing constant when the account does not exist. */
export const DUMMY_PASSWORD_HASH = bcrypt.hashSync('timing-attack-dummy-password', BCRYPT_ROUNDS);
