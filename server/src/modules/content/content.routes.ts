import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { ClinicSettings, getClinicSettings } from '../../models/ClinicSettings.js';
import { ContentPage, PAGE_KINDS, SLUG_RE, type ContentPageDocument } from '../../models/ContentPage.js';
import { Media } from '../../models/Media.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { objectId } from '../../utils/validation.js';
import { blockedInDemo, isDemo } from '../demo/demo.service.js';
import { deleteStored, parseVideoUrl, receiveUpload, sendStored } from './media.js';

// ---------- Public ----------

/** Read by every visitor: no session, no CSRF header needed. */
export const publicContentRouter = Router();

const MEDIA_FIELDS = 'kind mimeType alt';
const MEDIA_POPULATE = ['coverImage', 'gallery.media', 'videos.media'].map((path) => ({ path, select: MEDIA_FIELDS }));

function publicPage(p: ContentPageDocument, full: boolean) {
  const json = p.toJSON() as unknown as Record<string, unknown> & { text: Record<string, Record<string, unknown> | undefined> };
  delete json.updatedBy;
  delete json.published;
  delete json.createdAt;
  if (!full) {
    for (const lang of Object.keys(json.text)) if (json.text[lang]) delete json.text[lang]!.body;
    delete json.gallery;
    delete json.videos;
  }
  return json;
}

const listQuery = z.object({ kind: z.enum(PAGE_KINDS).optional() });

publicContentRouter.get('/pages', validate({ query: listQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof listQuery }>(req);
  const pages = await ContentPage.find({ published: true, ...(query.kind ? { kind: query.kind } : {}) })
    .sort({ order: 1, createdAt: 1 })
    .limit(200)
    .populate('coverImage', MEDIA_FIELDS);
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ items: pages.map((p) => publicPage(p, false)) });
});

const slugParams = z.object({ slug: z.string().regex(SLUG_RE).max(80) });

publicContentRouter.get('/pages/:slug', validate({ params: slugParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof slugParams }>(req);
  const page = await ContentPage.findOne({ slug: params.slug, published: true }).populate(MEDIA_POPULATE);
  if (!page) throw AppError.notFound('PAGE_NOT_FOUND');
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ page: publicPage(page as ContentPageDocument, true) });
});

/** Name, look and contact details of the clinic, for every page of the site. */
publicContentRouter.get('/clinic', async (_req, res) => {
  const s = await getClinicSettings();
  // Revalidated each time, so a new name or colour shows at once.
  res.set('Cache-Control', 'no-cache');
  res.json({
    clinic: {
      name: s.clinicName,
      nameAr: s.clinicNameAr || undefined,
      address: s.clinicAddress,
      phone: s.clinicPhone,
      email: s.clinicEmail,
      logoUrl: s.logo ? `/api/media/${String(s.logo)}/file` : undefined,
      brandColor: s.brandColor,
      allowSignup: s.allowSignup,
      demo: isDemo(s),
    },
  });
});

const idParams = z.object({ id: objectId });

export const mediaFileRouter = Router();
mediaFileRouter.get('/:id/file', validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const media = await Media.findById(params.id);
  if (!media) throw AppError.notFound('MEDIA_NOT_FOUND');
  await sendStored(req, res, media);
});

// ---------- Admin: pages ----------

export const contentAdminRouter = Router();
contentAdminRouter.use(authenticate, requirePermission('content.write'));

const textInput = z
  .object({
    title: z.string().trim().min(1, 'REQUIRED').max(150),
    summary: z.string().trim().max(500).optional(),
    body: z.string().trim().max(20000).optional(),
  })
  .strict();
const localized = (max: number) =>
  z.object({ fr: z.string().trim().max(max).optional(), ar: z.string().trim().max(max).optional(), en: z.string().trim().max(max).optional() }).strict();

const videoInput = z
  .object({
    id: objectId.optional(),
    url: z.string().trim().max(300).optional(),
    mediaId: objectId.optional(),
    title: localized(150).default({}),
  })
  .strict()
  .refine((v) => Boolean(v.url) !== Boolean(v.mediaId), { message: 'URL_OR_FILE', path: ['url'] });

const pageFields = {
  kind: z.enum(PAGE_KINDS),
  slug: z.string().trim().toLowerCase().regex(SLUG_RE, 'INVALID_SLUG').max(80),
  text: z.object({ fr: textInput, ar: textInput.optional().nullable(), en: textInput.optional().nullable() }).strict(),
  icon: z.string().regex(/^[a-z-]{1,40}$/).optional().nullable(),
  coverImageId: objectId.optional().nullable(),
  gallery: z.array(z.object({ mediaId: objectId, caption: localized(250).default({}) }).strict()).max(30).default([]),
  videos: z.array(videoInput).max(10).default([]),
  published: z.boolean().default(false),
  order: z.number().int().min(0).max(1000).default(0),
};
const createSchema = z.object(pageFields).strict();
const updateSchema = z
  .object({ ...pageFields, gallery: pageFields.gallery.removeDefault(), videos: pageFields.videos.removeDefault(), published: z.boolean(), order: pageFields.order.removeDefault() })
  .partial()
  .strict();
type PageInput = z.infer<typeof updateSchema>;

/** Checks that every referenced file exists and is of the right kind. */
async function resolveMedia(input: PageInput) {
  const ids = [
    ...(input.coverImageId ? [input.coverImageId] : []),
    ...(input.gallery ?? []).map((g) => g.mediaId),
    ...(input.videos ?? []).flatMap((v) => (v.mediaId ? [v.mediaId] : [])),
  ];
  const found = new Map((await Media.find({ _id: { $in: ids } }).select('kind')).map((m) => [String(m._id), m.kind]));
  const expect = (id: string, kind: 'image' | 'video', path: string) => {
    if (found.get(id) !== kind) throw AppError.badRequest('VALIDATION_ERROR', [{ path, code: kind === 'image' ? 'IMAGE_REQUIRED' : 'VIDEO_REQUIRED' }]);
  };
  if (input.coverImageId) expect(input.coverImageId, 'image', 'coverImageId');
  input.gallery?.forEach((g, i) => expect(g.mediaId, 'image', `gallery.${i}.mediaId`));
  input.videos?.forEach((v, i) => v.mediaId && expect(v.mediaId, 'video', `videos.${i}.mediaId`));
}

function toDoc(input: PageInput) {
  const out: Record<string, unknown> = {};
  if (input.kind) out.kind = input.kind;
  if (input.slug) out.slug = input.slug;
  if (input.text) out.text = { fr: input.text.fr, ar: input.text.ar ?? undefined, en: input.text.en ?? undefined };
  if (input.icon !== undefined) out.icon = input.icon ?? undefined;
  if (input.coverImageId !== undefined) out.coverImage = input.coverImageId ?? undefined;
  if (input.gallery) out.gallery = input.gallery.map((g) => ({ media: g.mediaId, caption: g.caption }));
  if (input.videos) {
    out.videos = input.videos.map((v, i) => {
      if (v.mediaId) return { ...(v.id ? { _id: new Types.ObjectId(v.id) } : {}), provider: 'upload', media: v.mediaId, title: v.title };
      const parsed = parseVideoUrl(v.url!);
      if (!parsed) throw AppError.badRequest('VALIDATION_ERROR', [{ path: `videos.${i}.url`, code: 'INVALID_VIDEO_URL' }]);
      return { ...(v.id ? { _id: new Types.ObjectId(v.id) } : {}), ...parsed, title: v.title };
    });
  }
  if (input.published !== undefined) out.published = input.published;
  if (input.order !== undefined) out.order = input.order;
  return out;
}

async function saveOrConflict(page: ContentPageDocument) {
  try {
    await page.save();
  } catch (err) {
    if ((err as { code?: number }).code === 11000) throw AppError.conflict('SLUG_TAKEN');
    throw err;
  }
}

contentAdminRouter.get('/pages', async (_req, res) => {
  const pages = await ContentPage.find().sort({ kind: 1, order: 1, createdAt: 1 }).limit(500).populate('coverImage', MEDIA_FIELDS);
  res.json({ items: pages });
});

contentAdminRouter.get('/pages/:id', validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const page = await ContentPage.findById(params.id).populate(MEDIA_POPULATE);
  if (!page) throw AppError.notFound('PAGE_NOT_FOUND');
  res.json({ page });
});

contentAdminRouter.post('/pages', validate({ body: createSchema }), async (req, res) => {
  const { body } = getValidated<{ body: typeof createSchema }>(req);
  await resolveMedia(body);
  const page = new ContentPage({ ...toDoc(body), updatedBy: req.user!._id });
  await saveOrConflict(page);
  await audit(req, { action: 'content.page_created', targetType: 'ContentPage', targetId: page._id, metadata: { slug: page.slug } });
  res.status(201).json({ page });
});

contentAdminRouter.patch('/pages/:id', validate({ params: idParams, body: updateSchema }), async (req, res) => {
  const { params, body } = getValidated<{ params: typeof idParams; body: typeof updateSchema }>(req);
  const page = await ContentPage.findById(params.id);
  if (!page) throw AppError.notFound('PAGE_NOT_FOUND');
  await resolveMedia(body);
  page.set(toDoc(body));
  page.updatedBy = req.user!._id;
  await saveOrConflict(page);
  await audit(req, { action: 'content.page_updated', targetType: 'ContentPage', targetId: page._id, metadata: { slug: page.slug, published: page.published } });
  res.json({ page });
});

contentAdminRouter.delete('/pages/:id', validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const page = await ContentPage.findByIdAndDelete(params.id);
  if (!page) throw AppError.notFound('PAGE_NOT_FOUND');
  await audit(req, { action: 'content.page_deleted', targetType: 'ContentPage', targetId: page._id, metadata: { slug: page.slug } });
  res.status(204).end();
});

// ---------- Admin: media library ----------

export const mediaAdminRouter = Router();
mediaAdminRouter.use(authenticate, requirePermission('content.write'));

const mediaListQuery = z.object({ kind: z.enum(['image', 'video']).optional() });

mediaAdminRouter.get('/', validate({ query: mediaListQuery }), async (req, res) => {
  const { query } = getValidated<{ query: typeof mediaListQuery }>(req);
  const items = await Media.find(query.kind ? { kind: query.kind } : {}).sort({ createdAt: -1 }).limit(500);
  res.json({ items });
});

mediaAdminRouter.post('/', blockedInDemo, async (req, res) => {
  if (!req.is('multipart/form-data')) throw AppError.badRequest('FILE_REQUIRED');
  const file = await receiveUpload(req);
  const media = await Media.create({ ...file, uploadedBy: req.user!._id });
  await audit(req, { action: 'media.uploaded', targetType: 'Media', targetId: media._id, metadata: { kind: media.kind, size: media.size } });
  res.status(201).json({ media });
});

const altSchema = z.object({ alt: localized(250) }).strict();

mediaAdminRouter.patch('/:id', validate({ params: idParams, body: altSchema }), async (req, res) => {
  const { params, body } = getValidated<{ params: typeof idParams; body: typeof altSchema }>(req);
  const media = await Media.findByIdAndUpdate(params.id, { $set: { alt: body.alt } }, { returnDocument: 'after', runValidators: true });
  if (!media) throw AppError.notFound('MEDIA_NOT_FOUND');
  res.json({ media });
});

mediaAdminRouter.delete('/:id', validate({ params: idParams }), async (req, res) => {
  const { params } = getValidated<{ params: typeof idParams }>(req);
  const used = await ContentPage.exists({ $or: [{ coverImage: params.id }, { 'gallery.media': params.id }, { 'videos.media': params.id }] });
  if (used || (await ClinicSettings.exists({ logo: params.id }))) throw AppError.conflict('MEDIA_IN_USE');
  const media = await Media.findByIdAndDelete(params.id);
  if (!media) throw AppError.notFound('MEDIA_NOT_FOUND');
  await deleteStored(media.fileId);
  await audit(req, { action: 'media.deleted', targetType: 'Media', targetId: media._id });
  res.status(204).end();
});
