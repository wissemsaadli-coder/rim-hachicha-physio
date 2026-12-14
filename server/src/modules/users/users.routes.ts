import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  userIdParamsSchema,
} from './users.schemas.js';
import * as usersService from './users.service.js';

export const usersRouter = Router();

// Clients never manage accounts. Finer rules (per role, per permission) live in the service.
usersRouter.use(authenticate, requireRole('admin', 'staff'));

usersRouter.get('/', validate({ query: listUsersQuerySchema }), async (req, res) => {
  const { query } = getValidated<{ query: typeof listUsersQuerySchema }>(req);
  res.json(await usersService.listUsers(req.user!, query));
});

usersRouter.post('/', validate({ body: createUserSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof createUserSchema }>(req);
  const { user, temporaryPassword } = await usersService.createUser(req, req.user!, body);
  res.status(201).json({ user, ...(temporaryPassword ? { temporaryPassword } : {}) });
});

usersRouter.get('/:id', validate({ params: userIdParamsSchema }), async (req, res) => {
  const { params } = getValidated<{ params: typeof userIdParamsSchema }>(req);
  res.json({ user: await usersService.getUser(req.user!, params.id) });
});

usersRouter.patch('/:id', validate({ params: userIdParamsSchema, body: updateUserSchema }), async (req, res) => {
  const { params, body } = getValidated<{ params: typeof userIdParamsSchema; body: typeof updateUserSchema }>(req);
  res.json({ user: await usersService.updateUser(req, req.user!, params.id, body) });
});

usersRouter.post('/:id/reset-password', validate({ params: userIdParamsSchema }), async (req, res) => {
  const { params } = getValidated<{ params: typeof userIdParamsSchema }>(req);
  res.json(await usersService.resetPassword(req, req.user!, params.id));
});
