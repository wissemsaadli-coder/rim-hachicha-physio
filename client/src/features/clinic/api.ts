import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { BrandColor, ClinicSettings } from '../../lib/types';
import { contentKeys } from '../content/api';
import { scheduleKeys } from '../schedule/api';

export interface ClinicIdentityInput {
  clinicName: string;
  clinicNameAr: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicEmail: string;
  brandColor: BrandColor;
  logoId: string | null;
  allowSignup: boolean;
}

export function useSaveClinicIdentity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ClinicIdentityInput) => api.put<{ settings: ClinicSettings }>('/settings/identity', input),
    onSuccess: async (r) => {
      qc.setQueryData<ClinicSettings>(scheduleKeys.settings, (old) => ({ ...r.settings, messaging: old?.messaging }));
      await qc.invalidateQueries({ queryKey: contentKeys.clinic });
    },
  });
}

export interface DemoInfo {
  password: string;
  accounts: { key: 'admin' | 'secretary' | 'assistant' | 'patient'; email: string }[];
}

/** Accounts to try; the API only has them on a demo installation. */
export function useDemoAccounts(enabled: boolean) {
  return useQuery({ queryKey: ['demo'], queryFn: () => api.get<DemoInfo>('/demo'), enabled, staleTime: Infinity });
}
