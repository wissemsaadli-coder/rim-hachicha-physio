import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Joins class names, and lets a later Tailwind class override an earlier one
 * of the same kind (e.g. a `bg-brand-700` passed to a Card replaces its
 * default `bg-white`, whatever order Tailwind emits the two rules in).
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
