import type {
  IncidentFilters,
  IncidentListResponse,
  Metrics,
  RetrySyncResponse,
  UpdateIncidentPayload,
  UpdateIncidentResponse,
} from './types';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ??
  '/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const errorBody = payload as {
      error?: { message?: string; code?: string };
    } | null;

    throw new ApiError(
      response.status,
      errorBody?.error?.message ?? 'Permintaan gagal diproses.',
      errorBody?.error?.code,
    );
  }

  return payload as T;
}

export const api = {
  getMetrics(): Promise<Metrics> {
    return request<Metrics>('/metrics');
  },

  getIncidents(filters: IncidentFilters): Promise<IncidentListResponse> {
    const params = new URLSearchParams({
      page: String(filters.page),
      limit: String(filters.limit),
    });

    if (filters.urgency) {
      params.set('urgency', filters.urgency);
    }
    if (filters.category) {
      params.set('category', filters.category);
    }
    if (filters.syncStatus) {
      params.set('syncStatus', filters.syncStatus);
    }
    if (filters.search) {
      params.set('search', filters.search);
    }

    return request<IncidentListResponse>(
      `/incidents?${params.toString()}`,
    );
  },

  updateIncidentCategory(
    id: number,
    payload: UpdateIncidentPayload,
  ): Promise<UpdateIncidentResponse> {
    return request<UpdateIncidentResponse>(`/incidents/${id}/category`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  retryIncidentSync(id: number): Promise<RetrySyncResponse> {
    return request<RetrySyncResponse>(`/incidents/${id}/retry-sync`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
};
