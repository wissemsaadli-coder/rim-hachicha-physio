import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { AppointmentStatus, Paginated } from '../../lib/types';

export type Months = 3 | 6 | 12;

interface Person {
  id: string;
  firstName: string;
  lastName: string;
}

export interface WeekLoad {
  from: string;
  to: string;
  capacity: number;
  booked: number;
  slots: number;
}

/** Sections are absent when the viewer lacks the matching permission. */
export interface OverviewStats {
  timezone: string;
  generatedAt: string;
  months: string[];
  appointments?: {
    today: { id: string; start: string; end: string; status: AppointmentStatus; patient: Person | null }[];
    pendingRequests: number;
    thisWeek: WeekLoad;
    nextWeek: WeekLoad;
    monthly: { completed: number[]; noShow: number[]; cancelled: number[] };
  };
  billing?: {
    monthly: { billed: number[]; received: number[] };
    outstanding: { amount: number; count: number };
    overdue: { amount: number; count: number };
    topDebtors: { patient: Person; balance: number; invoices: number }[];
    unbilledSessions: number;
  };
  patients?: { active: number; monthlyNew: number[] };
  treatment?: {
    activePlans: number;
    monthlySessions: number[];
    monthlyPainDrop: (number | null)[];
    byInjury: { injuryKey: string | null; title: { fr: string; ar?: string; en?: string } | null; plans: number }[];
  };
}

export const statsKeys = {
  all: ['stats'] as const,
  overview: (months: Months) => ['stats', 'overview', months] as const,
};

export function useOverviewStats(months: Months) {
  return useQuery({
    queryKey: statsKeys.overview(months),
    queryFn: () => api.get<OverviewStats>('/stats/overview', { months }),
    placeholderData: keepPreviousData,
  });
}

// ---------- Activity log ----------

export const AUDIT_CATEGORIES = ['appointments', 'treatment', 'billing', 'accounts', 'schedule', 'website', 'auth'] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export interface AuditPerson extends Person {
  role: 'admin' | 'staff' | 'client';
}

export interface AuditEntry {
  id: string;
  action: string;
  createdAt: string;
  actor: AuditPerson | null;
  patient: AuditPerson | null;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
}

export interface AuditFilters {
  page?: number;
  limit?: number;
  category?: AuditCategory | '';
  actor?: string;
  patient?: string;
  from?: string;
  to?: string;
}

export const auditKeys = {
  all: ['audit'] as const,
  list: (f: AuditFilters) => ['audit', 'list', f] as const,
  actors: ['audit', 'actors'] as const,
};

export function useAuditLog(filters: AuditFilters) {
  return useQuery({
    queryKey: auditKeys.list(filters),
    queryFn: () =>
      api.get<Paginated<AuditEntry>>('/audit', {
        ...filters,
        category: filters.category || undefined,
        actor: filters.actor || undefined,
        patient: filters.patient || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
      }),
    placeholderData: keepPreviousData,
  });
}

export function useAuditActors() {
  return useQuery({
    queryKey: auditKeys.actors,
    queryFn: () => api.get<{ items: AuditPerson[] }>('/audit/actors'),
    staleTime: 5 * 60_000,
  });
}
