import { describe, expect, it } from 'vitest';
import { parseVideoUrl, safeFilename, sniff } from '../src/modules/content/media.js';
import { agent, signedIn } from './helpers.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 7)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(3000, 1)]);

async function admin() {
  return (await signedIn({ role: 'admin' })).agent;
}

async function upload(a: Awaited<ReturnType<typeof admin>>, buf: Buffer, name: string) {
  return a.post('/api/media').attach('file', buf, name);
}

const page = (extra: Record<string, unknown> = {}) => ({
  kind: 'condition',
  slug: 'ligament-croise-anterieur',
  text: {
    fr: { title: 'Ligament croisé antérieur (LCA)', summary: 'Rééducation après rupture ou ligamentoplastie.', body: '## Déroulement\n\n- Phase 1\n- Phase 2' },
    en: { title: 'Anterior cruciate ligament (ACL)' },
  },
  ...extra,
});

describe('media helpers', () => {
  it('recognises files by their bytes', () => {
    expect(sniff(PNG)).toEqual({ kind: 'image', mimeType: 'image/png' });
    expect(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(12).fill(0)]))?.mimeType).toBe('image/jpeg');
    expect(sniff(MP4)).toEqual({ kind: 'video', mimeType: 'video/mp4' });
    expect(sniff(Buffer.from('<svg onload="alert(1)"></svg>  '))).toBeNull();
    expect(sniff(Buffer.from('<html><script>x</script></html>'))).toBeNull();
  });

  it('cleans file names', () => {
    expect(safeFilename('../../etc/passwd')).toBe('....etcpasswd');
    expect(safeFilename('genou <script>.jpg')).toBe('genou script.jpg');
    expect(safeFilename('رباط.png')).toBe('رباط.png');
    expect(safeFilename('<>')).toBe('fichier');
  });

  it('accepts only YouTube and Vimeo links', () => {
    expect(parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toEqual({ provider: 'youtube', externalId: 'dQw4w9WgXcQ' });
    expect(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ')).toEqual({ provider: 'youtube', externalId: 'dQw4w9WgXcQ' });
    expect(parseVideoUrl('https://youtube.com/shorts/dQw4w9WgXcQ')).toEqual({ provider: 'youtube', externalId: 'dQw4w9WgXcQ' });
    expect(parseVideoUrl('https://vimeo.com/123456789')).toEqual({ provider: 'vimeo', externalId: '123456789' });
    expect(parseVideoUrl('https://evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseVideoUrl('javascript:alert(1)')).toBeNull();
    expect(parseVideoUrl('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });
});

describe('media library', () => {
  it('uploads, serves with ranges, and deletes files', async () => {
    const a = await admin();
    const res = await upload(a, PNG, 'genou.png');
    expect(res.status).toBe(201);
    expect(res.body.media).toMatchObject({ kind: 'image', mimeType: 'image/png', size: PNG.length, filename: 'genou.png' });
    expect(res.body.media.fileId).toBeUndefined();

    const file = await agent().get(res.body.media.url).buffer(true);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(file.body, PNG)).toBe(0);

    const part = await agent().get(res.body.media.url).set('Range', 'bytes=0-7').buffer(true);
    expect(part.status).toBe(206);
    expect(part.headers['content-range']).toBe(`bytes 0-7/${PNG.length}`);
    expect(part.body.length).toBe(8);
    expect((await agent().get(res.body.media.url).set('Range', 'bytes=9999-')).status).toBe(416);

    const list = await a.get('/api/media');
    expect(list.body.items).toHaveLength(1);
    expect((await a.delete(`/api/media/${res.body.media.id}`)).status).toBe(204);
    expect((await agent().get(res.body.media.url)).status).toBe(404);
  });

  it('refuses files that are not images or videos, whatever their name', async () => {
    const a = await admin();
    const html = await upload(a, Buffer.from('<html><script>alert(1)</script></html>'), 'photo.jpg');
    expect(html.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
    expect((await a.post('/api/media').field('x', 'y')).body.error.code).toBe('FILE_REQUIRED');
    expect((await a.get('/api/media')).body.items).toHaveLength(0);
  });

  it('refuses images over the size limit', async () => {
    const a = await admin();
    const big = Buffer.concat([PNG, Buffer.alloc(8 * 1024 * 1024, 1)]);
    const res = await upload(a, big, 'big.png');
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('accepts videos', async () => {
    const a = await admin();
    const res = await upload(a, MP4, 'exercice.mp4');
    expect(res.body.media).toMatchObject({ kind: 'video', mimeType: 'video/mp4' });
  });

  it('is for content editors only and needs the CSRF header', async () => {
    const staff = await signedIn({ role: 'staff', permissions: ['patients.read'] });
    expect((await upload(staff.agent, PNG, 'a.png')).status).toBe(403);
    expect((await agent().get('/api/media')).status).toBe(401);
    const a = await admin();
    const noHeader = await a.post('/api/media').set('X-Requested-With', '').attach('file', PNG, 'a.png');
    expect(noHeader.status).toBe(403);
  });
});

describe('content pages', () => {
  it('publishes pages with images and videos for visitors', async () => {
    const a = await admin();
    const img = (await upload(a, PNG, 'lca.png')).body.media;
    const vid = (await upload(a, MP4, 'exercice.mp4')).body.media;
    const created = await a.post('/api/admin/content/pages').send(
      page({
        coverImageId: img.id,
        gallery: [{ mediaId: img.id, caption: { fr: 'Genou' } }],
        videos: [{ url: 'https://youtu.be/dQw4w9WgXcQ', title: { fr: 'Exercices' } }, { mediaId: vid.id }],
      }),
    );
    expect(created.status).toBe(201);
    expect(created.body.page.published).toBe(false);
    expect(created.body.page.videos[0]).toMatchObject({ provider: 'youtube', externalId: 'dQw4w9WgXcQ' });

    // Drafts stay hidden.
    expect((await agent().get('/api/content/pages')).body.items).toHaveLength(0);
    expect((await agent().get('/api/content/pages/ligament-croise-anterieur')).status).toBe(404);

    await a.patch(`/api/admin/content/pages/${created.body.page.id}`).send({ published: true });
    const list = await agent().get('/api/content/pages?kind=condition');
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].text.fr.body).toBeUndefined();
    expect(list.body.items[0].coverImage.url).toBe(img.url);

    const one = await agent().get('/api/content/pages/ligament-croise-anterieur');
    expect(one.body.page.text.fr.body).toContain('Déroulement');
    expect(one.body.page.gallery[0].media.url).toBe(img.url);
    expect(one.body.page.videos[1].media.mimeType).toBe('video/mp4');
    expect(one.body.page.updatedBy).toBeUndefined();
    expect((await agent().get('/api/content/pages?kind=service')).body.items).toHaveLength(0);
  });

  it('validates slugs, links and media kinds', async () => {
    const a = await admin();
    expect((await a.post('/api/admin/content/pages').send(page({ slug: 'Bad Slug!' }))).status).toBe(400);
    const badVideo = await a.post('/api/admin/content/pages').send(page({ videos: [{ url: 'https://evil.com/x.mp4' }] }));
    expect(badVideo.body.error.details[0]).toMatchObject({ path: 'videos.0.url', code: 'INVALID_VIDEO_URL' });
    const vid = (await upload(a, MP4, 'v.mp4')).body.media;
    const wrongKind = await a.post('/api/admin/content/pages').send(page({ coverImageId: vid.id }));
    expect(wrongKind.body.error.details[0].code).toBe('IMAGE_REQUIRED');
    expect((await a.post('/api/admin/content/pages').send(page({ text: { en: { title: 'No French' } } }))).status).toBe(400);
    await a.post('/api/admin/content/pages').send(page());
    expect((await a.post('/api/admin/content/pages').send(page())).body.error.code).toBe('SLUG_TAKEN');
  });

  it('keeps media used by a page', async () => {
    const a = await admin();
    const img = (await upload(a, PNG, 'lca.png')).body.media;
    const p = await a.post('/api/admin/content/pages').send(page({ coverImageId: img.id }));
    expect((await a.delete(`/api/media/${img.id}`)).body.error.code).toBe('MEDIA_IN_USE');
    await a.patch(`/api/admin/content/pages/${p.body.page.id}`).send({ coverImageId: null });
    expect((await a.delete(`/api/media/${img.id}`)).status).toBe(204);
  });

  it('is edited by content editors only', async () => {
    const staff = await signedIn({ role: 'staff', permissions: ['patients.read', 'patients.write'] });
    expect((await staff.agent.post('/api/admin/content/pages').send(page())).status).toBe(403);
    expect((await agent().get('/api/admin/content/pages')).status).toBe(401);
    const editor = await signedIn({ role: 'staff', permissions: ['content.write'] });
    expect((await editor.agent.post('/api/admin/content/pages').send(page())).status).toBe(201);
  });

  it('gives the clinic contact details to visitors', async () => {
    const a = await admin();
    await a.put('/api/settings/clinic').send({ clinicPhone: '+216 74 000 000' });
    const res = await agent().get('/api/content/clinic');
    expect(res.body.clinic).toMatchObject({ name: 'Cabinet de kinésithérapie Rim Hachicha', phone: '+216 74 000 000' });
    expect(res.body.clinic.taxId).toBeUndefined();
  });
});
