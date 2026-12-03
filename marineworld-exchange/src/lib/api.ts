import type {
  AppState,
  AuditEvent,
  InviteCodeItem,
  RoleName,
  SessionPayload,
  UserInfo,
} from '../types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  csrf = ''
): Promise<T> {
  const method = options.method || 'GET';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(method !== 'GET' && csrf ? { 'X-CSRF-Token': csrf } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const response = await fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(
      response.status === 200 ? 404 : response.status,
      'Sunucu JSON yanıtı vermedi.'
    );
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      String(payload.error || 'İşlem başarısız.')
    );
  }

  return payload as T;
}

export const api = {
  getStatus: () => request<{ setupRequired: boolean }>('/api/status'),

  register: (body: {
    name: string;
    email: string;
    password: string;
    code?: string;
  }) =>
    request<{ ok: boolean; user?: UserInfo }>('/api/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  setupFirstAdmin: (body: {
    token: string;
    name: string;
    email: string;
    password: string;
  }) =>
    request<{ ok: boolean }>('/api/setup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    request<{ ok: boolean }>('/api/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  activate: (body: { token: string; password: string }) =>
    request<{ ok: boolean }>('/api/activate', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getMe: () => request<SessionPayload>('/api/me'),

  logout: (csrf: string) =>
    request<{ ok: boolean }>(
      '/api/logout',
      { method: 'POST', body: '{}' },
      csrf
    ),

  getState: () =>
    request<{ revision: number; data: AppState }>('/api/state'),

  putState: (revision: number, data: AppState, csrf: string) =>
    request<{ revision: number }>(
      '/api/state',
      {
        method: 'PUT',
        body: JSON.stringify({ revision, data }),
      },
      csrf
    ),

  getUsers: () => request<{ users: UserInfo[] }>('/api/users'),

  createUser: (
    body: { name: string; email: string; role: RoleName },
    csrf: string
  ) =>
    request<{ activationUrl: string }>(
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      csrf
    ),

  updateUser: (
    id: string,
    body: { role: RoleName; status: 'active' | 'pending' | 'disabled' },
    csrf: string
  ) =>
    request<{ ok: boolean }>(
      `/api/users/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
      csrf
    ),

  resetUser: (id: string, csrf: string) =>
    request<{ activationUrl: string }>(
      `/api/users/${id}/reset`,
      {
        method: 'POST',
        body: '{}',
      },
      csrf
    ),

  deleteUser: (id: string, csrf: string) =>
    request<{ ok: boolean }>(
      `/api/users/${id}`,
      {
        method: 'DELETE',
      },
      csrf
    ),

  getAudit: () => request<{ events: AuditEvent[] }>('/api/audit'),

  getInviteCodes: () =>
    request<{ codes: InviteCodeItem[] }>('/api/invite-codes'),

  createInviteCode: (
    body: { role: RoleName; note?: string; customCode?: string },
    csrf: string
  ) =>
    request<{ ok: boolean; code: InviteCodeItem }>(
      '/api/invite-codes',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      csrf
    ),

  deleteInviteCode: (code: string, csrf: string) =>
    request<{ ok: boolean }>(
      `/api/invite-codes/${encodeURIComponent(code)}`,
      {
        method: 'DELETE',
      },
      csrf
    ),
};
