import { z } from 'zod';

// Messages are validation codes, translated in the UI (see lib/errors.ts).
export const passwordSchema = z
  .string()
  .min(10, 'PASSWORD_TOO_SHORT')
  .max(128, 'PASSWORD_TOO_LONG')
  .refine((v) => /[A-Za-zÀ-ɏ؀-ۿ]/.test(v) && /\d/.test(v), 'PASSWORD_TOO_WEAK');

const optionalText = z.string().trim().optional().or(z.literal(''));

export const phoneRegex = /^\+?\d{8,15}$/;

export const userFormSchema = z
  .object({
    firstName: z.string().trim().min(1, 'REQUIRED').max(80),
    lastName: z.string().trim().min(1, 'REQUIRED').max(80),
    email: optionalText.refine((v) => !v || z.string().email().safeParse(v).success, 'INVALID_EMAIL'),
    phone: optionalText.refine((v) => !v || phoneRegex.test(v.replace(/[\s.\-()]/g, '')), 'INVALID_PHONE'),
    dateOfBirth: optionalText,
    gender: z.enum(['', 'female', 'male']).optional(),
    preferredLanguage: z.enum(['fr', 'ar', 'en']),
    permissions: z.array(z.string()).optional(),
  })
  .refine((d) => Boolean(d.email || d.phone), { message: 'EMAIL_OR_PHONE_REQUIRED', path: ['email'] });

/** Sign-up on the website: the clinic needs a phone number to call back. */
export const registerFormSchema = z.object({
  firstName: z.string().trim().min(1, 'REQUIRED').max(80),
  lastName: z.string().trim().min(1, 'REQUIRED').max(80),
  phone: z
    .string()
    .trim()
    .min(1, 'REQUIRED')
    .refine((v) => phoneRegex.test(v.replace(/[\s.\-()]/g, '')), 'INVALID_PHONE'),
  email: z
    .string()
    .trim()
    .refine((v) => !v || z.string().email().safeParse(v).success, 'INVALID_EMAIL'),
  password: passwordSchema,
});

export type RegisterFormValues = z.infer<typeof registerFormSchema>;

export type UserFormValues = z.infer<typeof userFormSchema>;

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'REQUIRED'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'REQUIRED'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: 'PASSWORDS_DONT_MATCH', path: ['confirmPassword'] })
  .refine((d) => d.newPassword !== d.currentPassword, { message: 'PASSWORD_UNCHANGED', path: ['newPassword'] });

export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>;
