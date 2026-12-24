import type {
  AppNotification,
  Appointment,
  ClinicSettings,
  Invoice,
  InvoiceStatus,
  Issuer,
  Language,
  Paginated,
  PatientRef,
  PaymentMethod,
  Slot,
  TreatmentPlan,
  TreatmentSession,
  User,
} from '@shared/types';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { useFallbackPolling } from './RealtimeContext';

/** Reloads what an action changed. Waited for, so a screen never closes on old data. */
function useReload(...keys: QueryKey[]) {
  const qc = useQueryClient();
  return () => Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

// ---------- Clinic ----------

export function useSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: () => api.get<{ settings: ClinicSettings }>('/settings').then((r) => r.settings), staleTime: 10 * 60_000 });
}

/** The clinic's time zone and the language to write dates in: every time shown is the clinic's. */
export function useClock() {
  const { i18n } = useTranslation();
  const { data } = useSettings();
  return { tz: data?.timezone ?? 'Africa/Tunis', lang: i18n.resolvedLanguage ?? 'fr' };
}

export function useSlots(from: string, to: string) {
  return useQuery({
    queryKey: ['schedule', 'slots', from, to],
    queryFn: () => api.get<{ slots: Slot[] }>('/schedule/slots', { from, to }).then((r) => r.slots),
    refetchInterval: useFallbackPolling(),
  });
}

// ---------- Appointments ----------

export function useMyAppointments(scope: 'upcoming' | 'past') {
  return useQuery({
    queryKey: ['appointments', 'mine', scope],
    queryFn: () => api.get<{ items: Appointment[] }>('/appointments/mine', { scope }).then((r) => r.items),
    refetchInterval: useFallbackPolling(),
  });
}

export function useAppointments(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ['appointments', 'range', from, to],
    queryFn: () => api.get<{ items: Appointment[] }>('/appointments', { from, to, status: 'requested,confirmed,completed,no_show' }).then((r) => r.items),
    enabled,
    refetchInterval: useFallbackPolling(),
  });
}

export function usePatientAppointments(patientId: string, from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ['appointments', 'patient', patientId, from, to],
    queryFn: () => api.get<{ items: Appointment[] }>('/appointments', { from, to, patientId }).then((r) => r.items.reverse()),
    enabled,
  });
}

export function usePendingRequests(enabled = true) {
  return useQuery({
    queryKey: ['appointments', 'pending'],
    queryFn: () => api.get<{ items: Appointment[] }>('/appointments/pending').then((r) => r.items),
    enabled,
    refetchInterval: useFallbackPolling(),
  });
}

const APPOINTMENT_KEYS: QueryKey[] = [['appointments'], ['schedule', 'slots'], ['notifications']];

export function useRequestAppointment() {
  const reload = useReload(...APPOINTMENT_KEYS);
  // Reload after a refusal too: the seat was probably just taken.
  return useMutation({ mutationFn: (input: { start: string; note?: string }) => api.post('/appointments/requests', input), onSettled: reload });
}

export function useBookAppointment() {
  const reload = useReload(...APPOINTMENT_KEYS);
  return useMutation({ mutationFn: (input: { patientId: string; start: string; staffNote?: string }) => api.post('/appointments', input), onSettled: reload });
}

export type AppointmentAction = { id: string } & (
  | { action: 'approve' }
  | { action: 'decline' | 'cancel'; reason?: string }
  | { action: 'outcome'; status: 'completed' | 'no_show' }
);

export function useAppointmentAction() {
  const reload = useReload(...APPOINTMENT_KEYS);
  return useMutation({
    mutationFn: ({ id, action, ...body }: AppointmentAction) => api.post(`/appointments/${id}/${action}`, action === 'approve' ? undefined : body),
    onSettled: reload,
  });
}

export function useSaveStaffNote() {
  const reload = useReload(['appointments']);
  return useMutation({ mutationFn: ({ id, staffNote }: { id: string; staffNote: string }) => api.patch(`/appointments/${id}`, { staffNote }), onSuccess: reload });
}

// ---------- Treatment ----------

export function useMyTreatment() {
  return useQuery({ queryKey: ['treatment', 'me'], queryFn: () => api.get<{ plans: TreatmentPlan[]; sessions: TreatmentSession[] }>('/treatment/me') });
}

export function usePlans(patientId: string, enabled = true) {
  return useQuery({
    queryKey: ['treatment', 'plans', patientId],
    queryFn: () => api.get<{ items: TreatmentPlan[] }>('/treatment/plans', { patientId }).then((r) => r.items),
    enabled,
  });
}

export function useSessions(patientId: string, enabled = true) {
  return useQuery({
    queryKey: ['treatment', 'sessions', patientId],
    queryFn: () => api.get<{ items: TreatmentSession[] }>('/treatment/sessions', { patientId }).then((r) => r.items),
    enabled,
  });
}

export interface SessionInput {
  planId?: string | null;
  summary?: string;
  homeExercises?: string;
  painBefore?: number | null;
  painAfter?: number | null;
  privateNotes?: string;
}

const TREATMENT_KEYS: QueryKey[] = [['treatment'], ['appointments'], ['invoices']];

export function useSaveSession(patientId: string) {
  const reload = useReload(...TREATMENT_KEYS);
  return useMutation({
    mutationFn: ({ id, appointmentId, ...input }: SessionInput & { id?: string; appointmentId?: string }) =>
      id ? api.patch(`/treatment/sessions/${id}`, input) : api.post('/treatment/sessions', { ...input, appointmentId, patientId }),
    onSuccess: reload,
  });
}

export function useSaveNextStep() {
  const reload = useReload(['treatment']);
  return useMutation({ mutationFn: ({ planId, nextStep }: { planId: string; nextStep: string }) => api.patch(`/treatment/plans/${planId}`, { nextStep }), onSuccess: reload });
}

// ---------- Bills ----------

interface InvoicePage extends Paginated<Invoice> {
  totals: { invoiced: number; paid: number; balance: number };
}

export function useMyInvoices() {
  return useQuery({ queryKey: ['invoices', 'me'], queryFn: () => api.get<{ items: Invoice[]; balance: number }>('/invoices/me') });
}

export function useInvoices(filters: { patientId?: string; status?: InvoiceStatus }, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['invoices', 'list', filters],
    queryFn: ({ pageParam }) => api.get<InvoicePage>('/invoices', { ...filters, page: pageParam, limit: 30 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    enabled,
  });
}

/** A bill as its patient or as the team sees it. */
export function useInvoice(id: string, mine: boolean) {
  return useQuery({
    queryKey: ['invoices', mine ? 'mine' : 'one', id],
    queryFn: () => api.get<{ invoice: Invoice; issuer: Issuer; patient?: PatientRef }>(mine ? `/invoices/me/${id}` : `/invoices/${id}`),
  });
}

export function useAddPayment(invoiceId: string) {
  const reload = useReload(['invoices']);
  return useMutation({
    mutationFn: (input: { amount: number; method: PaymentMethod; reference?: string }) => api.post(`/invoices/${invoiceId}/payments`, input),
    onSettled: reload,
  });
}

// ---------- Patients ----------

export function usePatients(search: string) {
  return useInfiniteQuery({
    queryKey: ['users', 'list', search],
    queryFn: ({ pageParam, signal }) => api.get<Paginated<User>>('/users', { role: 'client', status: 'active', search, page: pageParam, limit: 30 }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function usePatient(id: string) {
  return useQuery({ queryKey: ['users', 'detail', id], queryFn: () => api.get<{ user: User }>(`/users/${id}`).then((r) => r.user) });
}

export interface NewPatient {
  firstName: string;
  lastName: string;
  phone?: string;
  email?: string;
  preferredLanguage: Language;
}

export function useCreatePatient() {
  const reload = useReload(['users']);
  return useMutation({
    mutationFn: (input: NewPatient) => api.post<{ user: User; temporaryPassword?: string }>('/users', { ...input, role: 'client' }),
    onSuccess: reload,
  });
}

// ---------- Notifications and account ----------

export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<{ items: AppNotification[]; unread: number }>('/notifications', { limit: 50 }),
    refetchInterval: useFallbackPolling(),
  });
}

export function useMarkAllRead() {
  const reload = useReload(['notifications']);
  return useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: reload });
}
