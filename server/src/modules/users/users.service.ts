import type { Request } from 'express';
import { DEFAULT_STAFF_PERMISSIONS, hasPermission, type Permission } from '../../config/permissions.js';
import { User, type UserDocument } from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { generateTemporaryPassword } from '../../utils/crypto.js';
import { escapeRegex } from '../../utils/validation.js';
import { assertNotDemoAccount } from '../demo/demo.service.js';
import { revokeAllSessions } from '../auth/auth.service.js';
import type { z } from 'zod';
import type { createUserSchema, listUsersQuerySchema, updateUserSchema } from './users.schemas.js';
import { realtime } from '../../realtime/realtime.js';

type CreateInput = z.infer<typeof createUserSchema>;
type UpdateInput = z.infer<typeof updateUserSchema>;
type ListQuery = z.infer<typeof listUsersQuerySchema>;

/** Can `actor` see and manage accounts with `role`? */
function assertCanManageRole(actor: UserDocument, role: string, action: 'read' | 'write') {
  if (role === 'client') {
    const needed: Permission = action === 'read' ? 'patients.read' : 'patients.write';
    if (!hasPermission(actor, needed)) throw AppError.forbidden();
    return;
  }
  // Staff and admin accounts are managed by the admin only.
  if (actor.role !== 'admin') throw AppError.forbidden();
}

/** Lets the activity log be filtered by patient. */
function patientOf(user: UserDocument) {
  return user.role === 'client' ? { patient: user._id } : {};
}

export async function listUsers(actor: UserDocument, query: ListQuery) {
  assertCanManageRole(actor, query.role, 'read');
  const filter: Record<string, unknown> = { role: query.role };
  if (query.status !== 'all') filter.isActive = query.status === 'active';
  if (query.search) {
    const terms = query.search.split(/\s+/).filter(Boolean).slice(0, 4);
    filter.$and = terms.map((term) => {
      const rx = new RegExp(escapeRegex(term), 'i');
      return { $or: [{ firstName: rx }, { lastName: rx }, { email: rx }, { phone: rx }] };
    });
  }
  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ lastName: 1, firstName: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      ,
    User.countDocuments(filter),
  ]);
  return { items, total, page: query.page, limit: query.limit, pages: Math.ceil(total / query.limit) };
}

export async function getUser(actor: UserDocument, id: string) {
  const user = await User.findById(id);
  if (!user) throw AppError.notFound('USER_NOT_FOUND');
  assertCanManageRole(actor, user.role, 'read');
  return user;
}

export async function createUser(req: Request, actor: UserDocument, input: CreateInput) {
  assertCanManageRole(actor, input.role, 'write');
  const { password, permissions, ...profile } = input;
  const temporaryPassword = password ? undefined : generateTemporaryPassword();

  const user = new User({
    ...profile,
    role: input.role,
    permissions: input.role === 'staff' ? (permissions ?? DEFAULT_STAFF_PERMISSIONS) : [],
    mustChangePassword: true,
    createdBy: actor._id,
  });
  await user.setPassword(password ?? temporaryPassword!);
  await user.save();
  await audit(req, { action: 'user.created', targetType: 'User', targetId: user._id, ...patientOf(user), metadata: { role: user.role } });
  if (user.role === 'client') realtime.patientsChanged();
  return { user, temporaryPassword };
}

export async function updateUser(req: Request, actor: UserDocument, id: string, input: UpdateInput) {
  const user = await User.findById(id);
  if (!user) throw AppError.notFound('USER_NOT_FOUND');
  assertCanManageRole(actor, user.role, 'write');

  const isSelf = String(user._id) === String(actor._id);
  if (input.permissions !== undefined) {
    if (actor.role !== 'admin' || user.role !== 'staff') throw AppError.forbidden('CANNOT_SET_PERMISSIONS');
    user.permissions = input.permissions;
  }
  if (input.isActive !== undefined && input.isActive !== user.isActive) {
    if (isSelf) throw AppError.badRequest('CANNOT_DEACTIVATE_SELF');
    user.isActive = input.isActive;
  }

  for (const key of ['firstName', 'lastName', 'preferredLanguage'] as const) {
    if (input[key] !== undefined) user.set(key, input[key]);
  }
  for (const key of ['email', 'phone', 'dateOfBirth', 'gender'] as const) {
    if (input[key] === null) user.set(key, undefined);
    else if (input[key] !== undefined) user.set(key, input[key]);
  }

  if ((['email', 'phone', 'isActive', 'permissions'] as const).some((k) => user.isModified(k))) await assertNotDemoAccount(user);
  const deactivated = user.isModified('isActive') && !user.isActive;
  const permissionsChanged = user.isModified('permissions');
  await user.save();

  if (deactivated) await revokeAllSessions(user._id);
  // New permissions mean new rooms: the browser reconnects and joins the right ones.
  else if (permissionsChanged) realtime.disconnectUser(user._id);
  if (user.role === 'client') realtime.patientsChanged();
  await audit(req, {
    action: deactivated ? 'user.deactivated' : 'user.updated',
    targetType: 'User',
    targetId: user._id,
    ...patientOf(user),
    metadata: { fields: Object.keys(input), ...(permissionsChanged ? { permissions: user.permissions } : {}) },
  });
  return user;
}

export async function resetPassword(req: Request, actor: UserDocument, id: string) {
  const user = await User.findById(id);
  if (!user) throw AppError.notFound('USER_NOT_FOUND');
  assertCanManageRole(actor, user.role, 'write');
  if (String(user._id) === String(actor._id)) throw AppError.badRequest('USE_CHANGE_PASSWORD');
  await assertNotDemoAccount(user);

  const temporaryPassword = generateTemporaryPassword();
  await user.setPassword(temporaryPassword);
  user.mustChangePassword = true;
  await user.save();
  await revokeAllSessions(user._id);
  await audit(req, { action: 'user.password_reset', targetType: 'User', targetId: user._id, ...patientOf(user) });
  return { temporaryPassword };
}
