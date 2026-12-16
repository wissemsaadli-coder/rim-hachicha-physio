import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { AvailabilityRule, ClinicSettings, ScheduleException, Slot } from '../../lib/types';
import { useFallbackPolling } from '../realtime/context';

export const scheduleKeys = {
  settings: ['settings'] as const,
  rules: ['schedule', 'rules'] as const,
  exceptions: ['schedule', 'exceptions'] as const,
  slots: (from: string, to: string) => ['schedule', 'slots', from, to] as const,
};

export function useSettings() {
  return useQuery({
    queryKey: scheduleKeys.settings,
    queryFn: () =>
      api
        .get<{ settings: ClinicSettings; messaging?: ClinicSettings['messaging'] }>('/settings')
        .then((r) => ({ ...r.settings, messaging: r.messaging })),
    staleTime: 10 * 60 * 1000,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<ClinicSettings>) => api.put<{ settings: ClinicSettings }>('/settings', input),
    onSuccess: (r) => {
      // The update response has no messaging status: keep the one already known.
      qc.setQueryData<ClinicSettings>(scheduleKeys.settings, (old) => ({ ...r.settings, messaging: old?.messaging }));
      void qc.invalidateQueries({ queryKey: ['schedule'] });
    },
  });
}

export function useRules() {
  return useQuery({
    queryKey: scheduleKeys.rules,
    queryFn: () => api.get<{ items: AvailabilityRule[] }>('/schedule/rules').then((r) => r.items),
  });
}

export type RuleInput = Omit<AvailabilityRule, 'id' | 'isActive' | 'endTime' | 'durationMinutes' | 'capacity' | 'validFrom' | 'validUntil'> & {
  isActive?: boolean;
  endTime?: string | null;
  durationMinutes?: number | null;
  capacity?: number | null;
  validFrom?: string | null;
  validUntil?: string | null;
};

function useInvalidateSchedule() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['schedule'] });
}

export function useSaveRule() {
  const invalidate = useInvalidateSchedule();
  return useMutation({
    mutationFn: ({ id, ...input }: RuleInput & { id?: string }) =>
      id ? api.patch(`/schedule/rules/${id}`, input) : api.post('/schedule/rules', input),
    onSuccess: invalidate,
  });
}

export function useToggleRule() {
  const invalidate = useInvalidateSchedule();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api.patch(`/schedule/rules/${id}`, { isActive }),
    onSuccess: invalidate,
  });
}

export function useDeleteRule() {
  const invalidate = useInvalidateSchedule();
  return useMutation({ mutationFn: (id: string) => api.delete(`/schedule/rules/${id}`), onSuccess: invalidate });
}

export function useExceptions() {
  return useQuery({
    queryKey: scheduleKeys.exceptions,
    queryFn: () => api.get<{ items: ScheduleException[] }>('/schedule/exceptions').then((r) => r.items),
  });
}

export function useCreateException() {
  const invalidate = useInvalidateSchedule();
  return useMutation({
    mutationFn: (input: Omit<ScheduleException, 'id' | 'dateTo'> & { dateTo?: string }) => api.post('/schedule/exceptions', input),
    onSuccess: invalidate,
  });
}

export function useDeleteException() {
  const invalidate = useInvalidateSchedule();
  return useMutation({ mutationFn: (id: string) => api.delete(`/schedule/exceptions/${id}`), onSuccess: invalidate });
}

export function useSlots(from: string, to: string) {
  return useQuery({
    queryKey: scheduleKeys.slots(from, to),
    queryFn: () => api.get<{ timezone: string; slots: Slot[] }>('/schedule/slots', { from, to }),
    refetchInterval: useFallbackPolling(),
  });
}
