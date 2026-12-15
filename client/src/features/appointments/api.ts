import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Appointment, AppointmentStatus } from '../../lib/types';
import { useFallbackPolling } from '../realtime/context';

export const appointmentKeys = {
  all: ['appointments'] as const,
  mine: (scope: 'upcoming' | 'past') => ['appointments', 'mine', scope] as const,
  range: (from: string, to: string) => ['appointments', 'range', from, to] as const,
  pending: ['appointments', 'pending'] as const,
};

function useInvalidate() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: appointmentKeys.all }),
      qc.invalidateQueries({ queryKey: ['schedule', 'slots'] }),
      qc.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
}

export function useMyAppointments(scope: 'upcoming' | 'past') {
  return useQuery({
    queryKey: appointmentKeys.mine(scope),
    queryFn: () => api.get<{ items: Appointment[] }>('/appointments/mine', { scope }).then((r) => r.items),
  });
}

export function useAppointments(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: appointmentKeys.range(from, to),
    queryFn: () =>
      api.get<{ items: Appointment[] }>('/appointments', { from, to, status: 'requested,confirmed,completed,no_show' }).then((r) => r.items),
    enabled,
    refetchInterval: useFallbackPolling(),
  });
}

export function usePendingRequests(enabled = true) {
  return useQuery({
    queryKey: appointmentKeys.pending,
    queryFn: () => api.get<{ items: Appointment[] }>('/appointments/pending').then((r) => r.items),
    enabled,
    refetchInterval: useFallbackPolling(),
  });
}

export function useRequestAppointment() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { start: string; note?: string }) => api.post<{ appointment: Appointment }>('/appointments/requests', input),
    onSuccess: invalidate,
  });
}

export function useBookAppointment() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { patientId: string; start: string; staffNote?: string; outsideSchedule?: boolean; durationMinutes?: number }) =>
      api.post<{ appointment: Appointment }>('/appointments', input),
    onSuccess: invalidate,
  });
}

export function useAppointmentAction() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, action, reason, status }: { id: string; action: 'approve' | 'decline' | 'cancel' | 'outcome'; reason?: string; status?: AppointmentStatus }) =>
      api.post<{ appointment: Appointment }>(`/appointments/${id}/${action}`, action === 'outcome' ? { status } : action === 'approve' ? undefined : { reason: reason || undefined }),
    onSuccess: invalidate,
  });
}

export function useUpdateStaffNote() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, staffNote }: { id: string; staffNote: string }) => api.patch<{ appointment: Appointment }>(`/appointments/${id}`, { staffNote }),
    onSuccess: invalidate,
  });
}

/** One patient's appointments over the last two years and the next six months. */
export function usePatientAppointments(patientId: string, enabled = true) {
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const from = iso(new Date(today.getFullYear() - 2, today.getMonth(), today.getDate()));
  const to = iso(new Date(today.getFullYear(), today.getMonth() + 6, today.getDate()));
  return useQuery({
    queryKey: [...appointmentKeys.all, 'patient', patientId] as const,
    queryFn: () => api.get<{ items: Appointment[] }>('/appointments', { from, to, patientId }).then((r) => r.items.reverse()),
    enabled,
  });
}
