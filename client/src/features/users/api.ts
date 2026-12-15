import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Paginated, Permission, Role, User } from '../../lib/types';

export interface ListParams {
  role: Exclude<Role, 'admin'>;
  search?: string;
  status?: 'active' | 'inactive' | 'all';
  page?: number;
  limit?: number;
}

export interface UserInput {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: 'female' | 'male' | null;
  preferredLanguage?: 'fr' | 'ar' | 'en';
  permissions?: Permission[];
}

export const usersKeys = {
  all: ['users'] as const,
  list: (p: ListParams) => ['users', 'list', p] as const,
  detail: (id: string) => ['users', 'detail', id] as const,
};

export function useUsers(params: ListParams, enabled = true) {
  return useQuery({
    queryKey: usersKeys.list(params),
    queryFn: ({ signal }) => api.get<Paginated<User>>('/users', { ...params }, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: usersKeys.detail(id),
    queryFn: () => api.get<{ user: User }>(`/users/${id}`).then((r) => r.user),
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UserInput & { role: 'client' | 'staff' }) =>
      api.post<{ user: User; temporaryPassword?: string }>('/users', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: usersKeys.all }),
  });
}

export function useUpdateUser(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<UserInput> & { isActive?: boolean }) => api.patch<{ user: User }>(`/users/${id}`, input),
    onSuccess: ({ user }) => {
      qc.setQueryData(usersKeys.detail(id), user);
      void qc.invalidateQueries({ queryKey: ['users', 'list'] });
    },
  });
}

export function useResetPassword(id: string) {
  return useMutation({
    mutationFn: () => api.post<{ temporaryPassword: string }>(`/users/${id}/reset-password`),
  });
}
