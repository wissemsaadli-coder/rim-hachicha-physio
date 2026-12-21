import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, uploadFile } from '../../lib/api';
import type { ClinicInfo, ContentPage, LocalizedText, MediaItem, PageKind, PageText } from '../../lib/types';

export const contentKeys = {
  all: ['content'] as const,
  public: (kind?: PageKind) => ['content', 'public', kind ?? 'all'] as const,
  publicPage: (slug: string) => ['content', 'public', 'page', slug] as const,
  clinic: ['content', 'clinic'] as const,
  admin: ['content', 'admin'] as const,
  adminPage: (id: string) => ['content', 'admin', id] as const,
  media: (kind?: string) => ['media', kind ?? 'all'] as const,
};

export function usePublicPages(kind?: PageKind) {
  return useQuery({
    queryKey: contentKeys.public(kind),
    queryFn: () => api.get<{ items: ContentPage[] }>('/content/pages', { kind }).then((r) => r.items),
    staleTime: 5 * 60 * 1000,
  });
}

export function usePublicPage(slug: string) {
  return useQuery({
    queryKey: contentKeys.publicPage(slug),
    queryFn: () => api.get<{ page: ContentPage }>(`/content/pages/${encodeURIComponent(slug)}`).then((r) => r.page),
    staleTime: 5 * 60 * 1000,
  });
}

const CLINIC_CACHE = 'clinic';

/** The clinic as last seen on this device, so its name and colours show from the first frame. */
export function cachedClinic(): ClinicInfo | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(CLINIC_CACHE) ?? 'null') as ClinicInfo | null;
    return saved?.name ? saved : undefined;
  } catch {
    return undefined;
  }
}

export function useClinicInfo() {
  return useQuery({
    queryKey: contentKeys.clinic,
    queryFn: async () => {
      const { clinic } = await api.get<{ clinic: ClinicInfo }>('/content/clinic');
      try {
        localStorage.setItem(CLINIC_CACHE, JSON.stringify(clinic));
      } catch {
        /* private browsing: just not remembered */
      }
      return clinic;
    },
    initialData: cachedClinic,
    // Shown at once, but always checked again.
    initialDataUpdatedAt: 0,
    staleTime: 30 * 60 * 1000,
  });
}

export function useAdminPages() {
  return useQuery({
    queryKey: contentKeys.admin,
    queryFn: () => api.get<{ items: ContentPage[] }>('/admin/content/pages').then((r) => r.items),
  });
}

export function useAdminPage(id: string | undefined) {
  return useQuery({
    queryKey: contentKeys.adminPage(id ?? ''),
    queryFn: () => api.get<{ page: ContentPage }>(`/admin/content/pages/${id}`).then((r) => r.page),
    enabled: Boolean(id),
  });
}

export interface PageInput {
  kind: PageKind;
  slug: string;
  text: { fr: PageText; ar?: PageText | null; en?: PageText | null };
  icon?: string | null;
  coverImageId?: string | null;
  gallery: { mediaId: string; caption: LocalizedText }[];
  videos: { id?: string; url?: string; mediaId?: string; title: LocalizedText }[];
  published: boolean;
  order: number;
}

export function useSavePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<PageInput> & { id?: string }) =>
      id ? api.patch<{ page: ContentPage }>(`/admin/content/pages/${id}`, input) : api.post<{ page: ContentPage }>('/admin/content/pages', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: contentKeys.all }),
  });
}

export function useDeletePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/admin/content/pages/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: contentKeys.all }),
  });
}

export function useMediaLibrary(kind?: 'image' | 'video', enabled = true) {
  return useQuery({
    queryKey: contentKeys.media(kind),
    queryFn: () => api.get<{ items: MediaItem[] }>('/media', { kind }).then((r) => r.items),
    enabled,
  });
}

export function useUploadMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, onProgress }: { file: File; onProgress?: (r: number) => void }) =>
      uploadFile<{ media: MediaItem }>('/media', file, onProgress).then((r) => r.media),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['media'] }),
  });
}

export function useUpdateMediaAlt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, alt }: { id: string; alt: LocalizedText }) => api.patch<{ media: MediaItem }>(`/media/${id}`, { alt }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['media'] }),
  });
}

export function useDeleteMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/media/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['media'] }),
  });
}
