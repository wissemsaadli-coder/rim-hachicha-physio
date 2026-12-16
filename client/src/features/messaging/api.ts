import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Role } from '../../lib/types';

export const MESSAGE_EVENTS = [
  'appointment.reminder',
  'appointment.approved',
  'appointment.declined',
  'appointment.booked',
  'appointment.cancelled_by_clinic',
  'appointment.requested',
  'appointment.cancelled_by_patient',
] as const;
export type MessageEvent = (typeof MESSAGE_EVENTS)[number];
export type PatientEvent = Exclude<MessageEvent, 'appointment.requested' | 'appointment.cancelled_by_patient'>;
export const PATIENT_EVENTS = MESSAGE_EVENTS.slice(0, 5) as readonly PatientEvent[];

export type Channel = 'email' | 'whatsapp';
export type MessageStatus = 'queued' | 'sending' | 'sent' | 'failed' | 'skipped';
export const MESSAGE_STATUSES: readonly MessageStatus[] = ['queued', 'sending', 'sent', 'failed', 'skipped'];
export type MessageLang = 'fr' | 'ar' | 'en';

export interface MessagingSettings {
  email: { enabled: boolean; gmailAddress: string; senderName: string; appPasswordSet: boolean };
  whatsapp: {
    enabled: boolean;
    phoneNumberId: string;
    accessTokenSet: boolean;
    apiVersion: string;
    defaultCountryCode: string;
    templates: Partial<Record<PatientEvent, string>>;
    languages: Record<MessageLang, string>;
  };
  reminders: { enabled: boolean; hoursBefore: number };
  events: MessageEvent[];
  ready: Record<Channel, boolean>;
}

export interface MessagingSettingsResponse {
  settings: MessagingSettings;
  suggestedTemplates: Record<MessageLang, Partial<Record<PatientEvent, string>>>;
  patientEvents: PatientEvent[];
  appUrl: string;
}

/** What the page sends: secrets are a new value, null to remove, or left out to keep. */
export interface MessagingUpdate {
  email?: Partial<Omit<MessagingSettings['email'], 'appPasswordSet'>> & { appPassword?: string | null };
  whatsapp?: Partial<Omit<MessagingSettings['whatsapp'], 'accessTokenSet'>> & { accessToken?: string | null };
  reminders?: MessagingSettings['reminders'];
  events?: MessageEvent[];
}

export interface OutboundMessage {
  id: string;
  channel: Channel;
  event: MessageEvent | 'test';
  to: string;
  status: MessageStatus;
  attempts: number;
  lastError: string | null;
  subject: string | null;
  template: string | null;
  recipient: { id: string; firstName: string; lastName: string; role: Role } | null;
  createdAt: string;
  sentAt: string | null;
  nextAttemptAt: string | null;
}

export interface MessageLog {
  items: OutboundMessage[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  last30Days: Partial<Record<MessageStatus, number>>;
  maxAttempts: number;
}

export const messagingKeys = {
  all: ['messaging'] as const,
  settings: ['messaging', 'settings'] as const,
  log: (params: object) => ['messaging', 'log', params] as const,
};

export function useMessagingSettings() {
  return useQuery({
    queryKey: messagingKeys.settings,
    queryFn: () => api.get<MessagingSettingsResponse>('/messaging/settings'),
  });
}

export function useSaveMessaging() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: MessagingUpdate) => api.put<{ settings: MessagingSettings }>('/messaging/settings', input),
    onSuccess: (r) => {
      qc.setQueryData<MessagingSettingsResponse>(messagingKeys.settings, (old) => (old ? { ...old, settings: r.settings } : old));
      // The account page offers only the channels that are switched on.
      void qc.invalidateQueries({ queryKey: ['settings'] });
    },
  });
}

export function useSendTest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { channel: Channel; to: string; language: MessageLang }) => api.post<{ ok: true }>('/messaging/test', input),
    onSettled: () => qc.invalidateQueries({ queryKey: ['messaging', 'log'] }),
  });
}

export function useMessageLog(params: { page: number; limit: number; status?: MessageStatus | ''; channel?: Channel | '' }) {
  return useQuery({
    queryKey: messagingKeys.log(params),
    queryFn: () =>
      api.get<MessageLog>('/messaging/log', {
        page: params.page,
        limit: params.limit,
        status: params.status || undefined,
        channel: params.channel || undefined,
      }),
    placeholderData: keepPreviousData,
    // Queued messages move on their own: keep the list fresh while the page is open.
    refetchInterval: 30_000,
  });
}

export function useRetryMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/messaging/log/${id}/retry`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['messaging', 'log'] }),
  });
}

/** i18next reads dots as nesting, so event names become keys with underscores. */
export function eventKey(event: string) {
  return event.replace(/\./g, '_');
}

/** Template names the clinic can create in WhatsApp Manager; any name works as long as it matches. */
export const SUGGESTED_TEMPLATE_NAMES: Record<PatientEvent, string> = {
  'appointment.reminder': 'rappel_seance',
  'appointment.approved': 'rdv_confirme',
  'appointment.declined': 'rdv_refuse',
  'appointment.booked': 'rdv_reserve',
  'appointment.cancelled_by_clinic': 'rdv_annule',
};
