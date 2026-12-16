import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { ClinicSettings, Invoice, InvoiceStatus, Issuer, Paginated, PatientRef, PaymentMethod, TreatmentSession } from '../../lib/types';

export interface InvoiceFilters {
  page?: number;
  limit?: number;
  patientId?: string;
  status?: InvoiceStatus | '';
  from?: string;
  to?: string;
}

export interface InvoiceList extends Paginated<Invoice> {
  totals: { invoiced: number; paid: number; balance: number };
}

export const invoiceKeys = {
  all: ['invoices'] as const,
  list: (f: InvoiceFilters) => ['invoices', 'list', f] as const,
  one: (id: string) => ['invoices', 'one', id] as const,
  mine: ['invoices', 'me'] as const,
  mineOne: (id: string) => ['invoices', 'me', id] as const,
  unbilled: (patientId: string) => ['invoices', 'unbilled', patientId] as const,
};

export function useInvoices(filters: InvoiceFilters, enabled = true) {
  return useQuery({
    queryKey: invoiceKeys.list(filters),
    queryFn: () => api.get<InvoiceList>('/invoices', { ...filters, status: filters.status || undefined }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey: invoiceKeys.one(id),
    queryFn: () => api.get<{ invoice: Invoice; issuer: Issuer }>(`/invoices/${id}`),
  });
}

export function useMyInvoices() {
  return useQuery({
    queryKey: invoiceKeys.mine,
    queryFn: () => api.get<{ items: Invoice[]; balance: number }>('/invoices/me'),
  });
}

export function useMyInvoice(id: string) {
  return useQuery({
    queryKey: invoiceKeys.mineOne(id),
    queryFn: () => api.get<{ invoice: Invoice; issuer: Issuer; patient: PatientRef }>(`/invoices/me/${id}`),
  });
}

export function useUnbilledSessions(patientId: string | undefined) {
  return useQuery({
    queryKey: invoiceKeys.unbilled(patientId ?? ''),
    queryFn: () =>
      api.get<{ items: Pick<TreatmentSession, 'id' | 'date' | 'durationMinutes' | 'plan'>[]; defaultSessionPrice: number }>(
        '/invoices/unbilled-sessions',
        { patientId },
      ),
    enabled: Boolean(patientId),
  });
}

export interface InvoiceInput {
  patientId?: string;
  issueDate?: string;
  dueDate?: string | null;
  items: { description: string; quantity: number; unitPrice: number; sessionId?: string }[];
  notes?: string;
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: invoiceKeys.all }), qc.invalidateQueries({ queryKey: ['treatment'] })]);
}

export function useSaveInvoice() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, patientId, ...input }: InvoiceInput & { id?: string }) =>
      id ? api.patch<{ invoice: Invoice }>(`/invoices/${id}`, input) : api.post<{ invoice: Invoice }>('/invoices', { ...input, patientId }),
    onSuccess: invalidate,
  });
}

export function useAddPayment(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { amount: number; method: PaymentMethod; date?: string; reference?: string }) =>
      api.post<{ invoice: Invoice }>(`/invoices/${id}/payments`, input),
    onSuccess: invalidate,
  });
}

export function useRemovePayment(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (paymentId: string) => api.delete<{ invoice: Invoice }>(`/invoices/${id}/payments/${paymentId}`),
    onSuccess: invalidate,
  });
}

export function useCancelInvoice(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (reason: string) => api.post<{ invoice: Invoice }>(`/invoices/${id}/cancel`, { reason: reason || undefined }),
    onSuccess: invalidate,
  });
}

export type ClinicDetailsInput = Pick<ClinicSettings, 'defaultSessionPrice' | 'clinicName' | 'clinicAddress' | 'clinicPhone' | 'clinicEmail' | 'taxId'>;

export function useUpdateClinicDetails() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<ClinicDetailsInput>) => api.put<{ settings: ClinicSettings }>('/settings/clinic', input),
    onSuccess: (r) => {
      qc.setQueryData<ClinicSettings>(['settings'], (old) => ({ ...r.settings, messaging: old?.messaging }));
      void qc.invalidateQueries({ queryKey: invoiceKeys.all });
    },
  });
}
