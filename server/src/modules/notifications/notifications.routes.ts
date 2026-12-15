import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { Notification } from '../../models/Notification.js';
import { AppError } from '../../utils/AppError.js';
import { objectId } from '../../utils/validation.js';

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);

const listQuery = z.object({
  unread: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

notificationsRouter.get('/', validate({ query: listQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof listQuery }>(req);
  const filter: Record<string, unknown> = { recipient: req.user!._id };
  if (query.unread === 'true') filter.readAt = { $exists: false };
  const [items, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(query.limit),
    Notification.countDocuments({ recipient: req.user!._id, readAt: { $exists: false } }),
  ]);
  res.json({ items, unread });
});

notificationsRouter.get('/unread-count', async (req, res) => {
  const unread = await Notification.countDocuments({ recipient: req.user!._id, readAt: { $exists: false } });
  res.json({ unread });
});

const idParams = z.object({ id: objectId });

notificationsRouter.post('/:id/read', validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  // Scoped to the recipient: nobody can touch someone else's notifications.
  const n = await Notification.findOneAndUpdate(
    { _id: params.id, recipient: req.user!._id },
    { $set: { readAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!n) throw AppError.notFound('NOTIFICATION_NOT_FOUND');
  res.json({ notification: n });
});

notificationsRouter.post('/read-all', async (req, res) => {
  await Notification.updateMany({ recipient: req.user!._id, readAt: { $exists: false } }, { $set: { readAt: new Date() } });
  res.status(204).end();
});
