import { z } from 'zod';
import { PERMISSIONS } from '../../config/permissions.js';
import {
  emailSchema,
  languageSchema,
  objectId,
  paginationSchema,
  passwordSchema,
  phoneSchema,
} from '../../utils/validation.js';

const name = z.string().trim().min(1, 'REQUIRED').max(80);
const dateOfBirth = z.coerce
  .date()
  .refine((d) => d.getTime() < Date.now() && d.getFullYear() > 1900, 'INVALID_DATE_OF_BIRTH');

const profileFields = {
  firstName: name,
  lastName: name,
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  preferredLanguage: languageSchema.optional(),
  dateOfBirth: dateOfBirth.optional(),
  gender: z.enum(['female', 'male']).optional(),
};

export const createUserSchema = z
  .object({
    ...profileFields,
    role: z.enum(['client', 'staff']),
    /** Optional: when omitted a temporary password is generated and returned once. */
    password: passwordSchema.optional(),
    permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length).optional(),
  })
  .strict()
  .refine((d) => d.email || d.phone, { message: 'EMAIL_OR_PHONE_REQUIRED', path: ['email'] });

export const updateUserSchema = z
  .object({
    firstName: name.optional(),
    lastName: name.optional(),
    // null removes the value
    email: emailSchema.nullable().optional(),
    phone: phoneSchema.nullable().optional(),
    preferredLanguage: languageSchema.optional(),
    dateOfBirth: dateOfBirth.nullable().optional(),
    gender: z.enum(['female', 'male']).nullable().optional(),
    isActive: z.boolean().optional(),
    permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length).optional(),
  })
  .strict();

export const listUsersQuerySchema = paginationSchema.extend({
  role: z.enum(['client', 'staff', 'admin']).default('client'),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
});

export const userIdParamsSchema = z.object({ id: objectId });
