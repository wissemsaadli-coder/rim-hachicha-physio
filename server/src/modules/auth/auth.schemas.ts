import { z } from 'zod';
import { NOTIFICATION_TYPES } from '../../models/Notification.js';
import { languageSchema, passwordSchema } from '../../utils/validation.js';

export const loginSchema = z
  .object({
    /** Email address or phone number. */
    identifier: z.string().trim().min(3).max(254),
    password: z.string().min(1).max(128),
    rememberMe: z.boolean().optional().default(false),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((d) => d.currentPassword !== d.newPassword, { message: 'PASSWORD_UNCHANGED', path: ['newPassword'] });

export const updateMeSchema = z
  .object({
    preferredLanguage: languageSchema.optional(),
    notificationSettings: z
      .object({
        sound: z.boolean().optional(),
        desktop: z.boolean().optional(),
        mutedTypes: z.array(z.enum(NOTIFICATION_TYPES)).max(NOTIFICATION_TYPES.length).optional(),
        email: z.boolean().optional(),
        whatsapp: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
