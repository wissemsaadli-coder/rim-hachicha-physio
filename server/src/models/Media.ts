import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export const MEDIA_KINDS = ['image', 'video'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export interface LocalizedText {
  fr?: string;
  ar?: string;
  en?: string;
}

/**
 * An uploaded image or video. The bytes live in MongoDB GridFS (bucket "media"),
 * so the site needs nothing but the database to run anywhere.
 */
export interface IMedia {
  _id: Types.ObjectId;
  kind: MediaKind;
  mimeType: string;
  size: number;
  filename: string;
  fileId: Types.ObjectId;
  alt: LocalizedText;
  uploadedBy: Types.ObjectId;
  createdAt: Date;
}

export type MediaDocument = HydratedDocument<IMedia>;

export const localizedText = (max: number) =>
  new Schema<LocalizedText>(
    {
      fr: { type: String, trim: true, maxlength: max },
      ar: { type: String, trim: true, maxlength: max },
      en: { type: String, trim: true, maxlength: max },
    },
    { _id: false },
  );

const mediaSchema = new Schema<IMedia>(
  {
    kind: { type: String, enum: MEDIA_KINDS, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    filename: { type: String, required: true, maxlength: 200 },
    fileId: { type: Schema.Types.ObjectId, required: true },
    alt: { type: localizedText(250), default: {} },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        ret.url = `/api/media/${ret.id}/file`;
        delete ret._id;
        delete ret.__v;
        delete ret.fileId;
        return ret;
      },
    },
  },
);

mediaSchema.index({ createdAt: -1 });

export const Media = model<IMedia>('Media', mediaSchema);
