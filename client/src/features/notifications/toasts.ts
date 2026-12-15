import { useSyncExternalStore } from 'react';

export interface Toast {
  id: string;
  text: string;
  link?: string;
}

let toasts: Toast[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows a short message in the corner; at most three at a time. */
export function showToast(toast: Toast, durationMs = 7000) {
  toasts = [...toasts.filter((t) => t.id !== toast.id), toast].slice(-3);
  emit();
  window.setTimeout(() => dismissToast(toast.id), durationMs);
}

export function dismissToast(id: string) {
  if (!toasts.some((t) => t.id === id)) return;
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function useToasts() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
}
