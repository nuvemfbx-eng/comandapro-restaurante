import { auth } from './firebase';

export function createIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

const CLOUD_RUN_API_ORIGIN = 'https://comandapro-restaurante-1044641365232.us-east1.run.app';
let forceCloudRunFallback =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'pda.app.br' || window.location.hostname === 'www.pda.app.br');

export async function apiRequest<T = unknown>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    publicRoute?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (!options.publicRoute) {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Faça login para executar esta operação.');
    }
    const token = await user.getIdToken();
    headers['Authorization'] = `Bearer ${token}`;
  }

  const fetchInit: RequestInit = {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  };

  const canFallback =
    typeof window !== 'undefined' &&
    path.startsWith('/api/') &&
    window.location.origin !== CLOUD_RUN_API_ORIGIN;

  let res: Response;
  if (canFallback && forceCloudRunFallback) {
    res = await fetch(`${CLOUD_RUN_API_ORIGIN}${path}`, fetchInit);
  } else {
    try {
      res = await fetch(path, fetchInit);
      if (canFallback && (res.status >= 500 || res.status === 404)) {
        forceCloudRunFallback = true;
        res = await fetch(`${CLOUD_RUN_API_ORIGIN}${path}`, fetchInit);
      }
    } catch (err) {
      if (canFallback) {
        forceCloudRunFallback = true;
        res = await fetch(`${CLOUD_RUN_API_ORIGIN}${path}`, fetchInit);
      } else {
        throw err;
      }
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Erro na operação (${res.status})`);
  }
  return data as T;
}
