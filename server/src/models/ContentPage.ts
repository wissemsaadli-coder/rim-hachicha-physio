import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import { localizedText, type LocalizedText } from './Media.js';

export const PAGE_KINDS = ['condition', 'service'] as const;
export type PageKind = (typeof PAGE_KINDS)[number];
export const VIDEO_PROVIDERS = ['upload', 'youtube', 'vimeo'] as const;
export type VideoProvider = (typeof VIDEO_PROVIDERS)[number];
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface PageText {
  title: string;
  summary?: string;
  /** Light markup: "## " headings, "- " lists, **bold**, blank line between paragraphs. */
  body?: string;
}

export interface IContentPage {
  _id: Types.ObjectId;
  kind: PageKind;
  slug: string;
  /** French is required; Arabic and English fall back to it when missing. */
  text: { fr: PageText; ar?: PageText; en?: PageText };
  icon?: string;
  coverImage?: Types.ObjectId;
  gallery: { _id: Types.ObjectId; media: Types.ObjectId; caption: LocalizedText }[];
  /** Only a provider and an id are stored, never a raw URL, so nothing else can be embedded. */
  videos: { _id: Types.ObjectId; provider: VideoProvider; media?: Types.ObjectId; externalId?: string; title: LocalizedText }[];
  published: boolean;
  order: number;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ContentPageDocument = HydratedDocument<IContentPage>;

const pageText = new Schema<PageText>(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    summary: { type: String, trim: true, maxlength: 500 },
    body: { type: String, trim: true, maxlength: 20000 },
  },
  { _id: false },
);

const idTransform = {
  transform(_doc: unknown, ret: Record<string, unknown>) {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};

const contentPageSchema = new Schema<IContentPage>(
  {
    kind: { type: String, enum: PAGE_KINDS, required: true },
    slug: { type: String, required: true, unique: true, match: SLUG_RE, maxlength: 80 },
    text: {
      fr: { type: pageText, required: true },
      ar: { type: pageText },
      en: { type: pageText },
    },
    icon: { type: String, maxlength: 40 },
    coverImage: { type: Schema.Types.ObjectId, ref: 'Media' },
    gallery: {
      type: [new Schema({ media: { type: Schema.Types.ObjectId, ref: 'Media', required: true }, caption: { type: localizedText(250), default: {} } }, { toJSON: idTransform })],
      default: [],
    },
    videos: {
      type: [
        new Schema(
          {
            provider: { type: String, enum: VIDEO_PROVIDERS, required: true },
            media: { type: Schema.Types.ObjectId, ref: 'Media' },
            externalId: { type: String, match: /^[A-Za-z0-9_-]{6,20}$/ },
            title: { type: localizedText(150), default: {} },
          },
          { toJSON: idTransform },
        ),
      ],
      default: [],
    },
    published: { type: Boolean, default: false },
    order: { type: Number, default: 0, min: 0, max: 1000 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

contentPageSchema.index({ kind: 1, published: 1, order: 1 });

export const ContentPage = model<IContentPage>('ContentPage', contentPageSchema);
