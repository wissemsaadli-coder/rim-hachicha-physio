import Busboy from 'busboy';
import type { Request, Response } from 'express';
import mongoose, { Types } from 'mongoose';
import { Transform, type TransformCallback } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { MediaKind } from '../../models/Media.js';
import { AppError } from '../../utils/AppError.js';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 80 * 1024 * 1024;

function bucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db!, { bucketName: 'media' });
}

/**
 * The file type comes from its first bytes, never from the name or the browser's
 * claim, so a script renamed .jpg is refused.
 */
export function sniff(head: Buffer): { kind: MediaKind; mimeType: string } | null {
  const at = (offset: number, bytes: number[]) => bytes.every((b, i) => head[offset + i] === b);
  if (at(0, [0xff, 0xd8, 0xff])) return { kind: 'image', mimeType: 'image/jpeg' };
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'image', mimeType: 'image/png' };
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return { kind: 'image', mimeType: 'image/webp' };
  if (at(4, [0x66, 0x74, 0x79, 0x70])) {
    const brand = head.subarray(8, 12).toString('latin1');
    if (['avif', 'avis'].includes(brand)) return { kind: 'image', mimeType: 'image/avif' };
    if (brand.startsWith('qt')) return { kind: 'video', mimeType: 'video/quicktime' };
    return { kind: 'video', mimeType: 'video/mp4' };
  }
  if (at(0, [0x1a, 0x45, 0xdf, 0xa3])) return { kind: 'video', mimeType: 'video/webm' };
  return null;
}

/** Keeps a readable, harmless name for downloads and the media library. */
export function safeFilename(name: string): string {
  const cleaned = name
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}._ -]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return cleaned || 'fichier';
}

/** Checks the type on the first bytes and the size on every chunk while streaming. */
class Guard extends Transform {
  head = Buffer.alloc(0);
  type: ReturnType<typeof sniff> = null;
  size = 0;
  override _transform(chunk: Buffer, _enc: BufferEncoding, cb: TransformCallback) {
    this.size += chunk.length;
    if (!this.type) {
      this.head = Buffer.concat([this.head, chunk]);
      if (this.head.length < 16) return cb();
      this.type = sniff(this.head);
      if (!this.type) return cb(AppError.badRequest('UNSUPPORTED_FILE_TYPE'));
      chunk = this.head;
    }
    const max = this.type.kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
    if (this.size > max) return cb(new AppError(413, 'FILE_TOO_LARGE', undefined, { maxBytes: max }));
    cb(null, chunk);
  }
  override _flush(cb: TransformCallback) {
    if (!this.type) return cb(AppError.badRequest(this.size ? 'UNSUPPORTED_FILE_TYPE' : 'FILE_REQUIRED'));
    cb();
  }
}

export interface StoredFile {
  fileId: Types.ObjectId;
  filename: string;
  kind: MediaKind;
  mimeType: string;
  size: number;
}

/** Streams one multipart "file" field into GridFS. */
export function receiveUpload(req: Request): Promise<StoredFile> {
  return new Promise((resolve, reject) => {
    let bb: Busboy.Busboy;
    try {
      bb = Busboy({ headers: req.headers, limits: { files: 1, fields: 5, fileSize: MAX_VIDEO_BYTES + 1, fieldSize: 1024 } });
    } catch {
      reject(AppError.badRequest('FILE_REQUIRED'));
      return;
    }
    let started = false;
    bb.on('file', (field, stream, info) => {
      if (field !== 'file' || started) {
        stream.resume();
        return;
      }
      started = true;
      const filename = safeFilename(info.filename ?? '');
      const fileId = new Types.ObjectId();
      const guard = new Guard();
      const upload = bucket().openUploadStreamWithId(fileId, filename);
      pipeline(stream, guard, upload)
        .then(() => resolve({ fileId, filename, kind: guard.type!.kind, mimeType: guard.type!.mimeType, size: guard.size }))
        .catch(async (err) => {
          await bucket().delete(fileId).catch(() => undefined);
          // Drain what the browser is still sending so the error reaches it.
          req.unpipe(bb);
          req.resume();
          reject(err instanceof AppError ? err : AppError.badRequest('UPLOAD_FAILED'));
        });
    });
    bb.on('close', () => {
      if (!started) reject(AppError.badRequest('FILE_REQUIRED'));
    });
    bb.on('error', () => reject(AppError.badRequest('UPLOAD_FAILED')));
    req.pipe(bb);
  });
}

export async function deleteStored(fileId: Types.ObjectId) {
  await bucket().delete(fileId).catch(() => undefined);
}

/** Streams a stored file, with byte ranges so videos can be scrubbed. */
export async function sendStored(req: Request, res: Response, file: { fileId: Types.ObjectId; mimeType: string; size: number; filename: string }) {
  const total = file.size;
  let start = 0;
  let end = total - 1;
  const range = req.headers.range;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
  // Ids never change content, so browsers and proxies can keep files.
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (!m[1] && !m[2])) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    if (m[1]) {
      start = Number(m[1]);
      if (m[2]) end = Math.min(Number(m[2]), total - 1);
    } else {
      start = Math.max(0, total - Number(m[2]));
    }
    if (start > end || start >= total) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    res.status(206).setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
  }
  res.setHeader('Content-Length', String(end - start + 1));
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  await pipeline(bucket().openDownloadStream(file.fileId, { start, end: end + 1 }), res).catch(() => res.destroy());
}

/** YouTube or Vimeo link → provider and id. Anything else is refused. */
export function parseVideoUrl(input: string): { provider: 'youtube' | 'vimeo'; externalId: string } | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^(www|m)\./, '');
  const yt = /^[A-Za-z0-9_-]{11}$/;
  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0] ?? '';
    return yt.test(id) ? { provider: 'youtube', externalId: id } : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v');
    if (v && yt.test(v)) return { provider: 'youtube', externalId: v };
    const m = /^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/.exec(url.pathname);
    return m ? { provider: 'youtube', externalId: m[1]! } : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = /^\/(?:video\/)?(\d{6,12})(?:\/|$)/.exec(url.pathname);
    return m ? { provider: 'vimeo', externalId: m[1]! } : null;
  }
  return null;
}
