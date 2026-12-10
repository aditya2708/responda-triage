import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from './client';
import type {
  IncidentFilters,
  UpdateIncidentPayload,
} from './types';

export function useMetrics() {
  return useQuery({
    queryKey: ['metrics'],
    queryFn: () => api.getMetrics(),
    refetchInterval: 10_000,
  });
}

export function useIncidents(filters: IncidentFilters) {
  return useQuery({
    queryKey: ['incidents', filters],
    queryFn: () => api.getIncidents(filters),
    refetchInterval: 10_000,
    placeholderData: keepPreviousData,
  });
}

export function useUpdateIncidentCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { id: number; payload: UpdateIncidentPayload }) =>
      api.updateIncidentCategory(input.id, input.payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['incidents'] }),
        queryClient.invalidateQueries({ queryKey: ['metrics'] }),
      ]);
    },
  });
}

export function useRetryIncidentSync() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => api.retryIncidentSync(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['incidents'] });
      window.setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ['incidents'] });
      }, 1500);
    },
  });
}
