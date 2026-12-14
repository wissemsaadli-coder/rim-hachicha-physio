import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { PhaseStatus, PlanStatus, TreatmentPlan, TreatmentSession } from '../../lib/types';

export const treatmentKeys = {
  all: ['treatment'] as const,
  mine: ['treatment', 'me'] as const,
  plans: (patientId: string) => ['treatment', 'plans', patientId] as const,
  sessions: (patientId: string) => ['treatment', 'sessions', patientId] as const,
};

export function useMyTreatment() {
  return useQuery({
    queryKey: treatmentKeys.mine,
    queryFn: () => api.get<{ plans: TreatmentPlan[]; sessions: TreatmentSession[] }>('/treatment/me'),
  });
}

export function usePlans(patientId: string, enabled = true) {
  return useQuery({
    queryKey: treatmentKeys.plans(patientId),
    queryFn: () => api.get<{ items: TreatmentPlan[] }>('/treatment/plans', { patientId }).then((r) => r.items),
    enabled,
  });
}

export function useSessions(patientId: string, enabled = true) {
  return useQuery({
    queryKey: treatmentKeys.sessions(patientId),
    queryFn: () => api.get<{ items: TreatmentSession[] }>('/treatment/sessions', { patientId }).then((r) => r.items),
    enabled,
  });
}

export interface PlanInput {
  title: string;
  condition?: string;
  goals?: string;
  status?: PlanStatus;
  startDate: string;
  endDate?: string | null;
  plannedSessions?: number | null;
  phases: { id?: string; title: string; description?: string; status: PhaseStatus; plannedSessions?: number }[];
  nextStep?: string;
  privateNotes?: string;
}

export interface SessionInput {
  planId?: string | null;
  appointmentId?: string;
  date?: string;
  durationMinutes?: number;
  summary?: string;
  homeExercises?: string;
  painBefore?: number | null;
  painAfter?: number | null;
  privateNotes?: string;
}

function useInvalidate() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: treatmentKeys.all }),
      qc.invalidateQueries({ queryKey: ['appointments'] }),
      qc.invalidateQueries({ queryKey: ['invoices'] }),
    ]);
}

export function useSavePlan(patientId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...input }: PlanInput & { id?: string }) =>
      id
        ? api.patch<{ plan: TreatmentPlan }>(`/treatment/plans/${id}`, input)
        : api.post<{ plan: TreatmentPlan }>('/treatment/plans', { ...input, patientId }),
    onSuccess: invalidate,
  });
}

export function useDeletePlan() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.delete(`/treatment/plans/${id}`), onSuccess: invalidate });
}

export function useSaveSession(patientId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, appointmentId, ...input }: SessionInput & { id?: string }) =>
      id
        ? api.patch<{ session: TreatmentSession }>(`/treatment/sessions/${id}`, input)
        : api.post<{ session: TreatmentSession }>('/treatment/sessions', { ...input, appointmentId, patientId }),
    onSuccess: invalidate,
  });
}

export function useDeleteSession() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.delete(`/treatment/sessions/${id}`), onSuccess: invalidate });
}
