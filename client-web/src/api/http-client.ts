import { env } from '@/config/env';
import { ApiError } from '@/errors/api-error';
import type { ApiErrorBody } from '@/models/error.model';

/** How requests get a valid access token; provided by the auth service. */
export interface HttpAuth {
  getAccessToken: () => Promise<string | null>;
  refreshAccessToken: () => Promise<string | null>;
}

let auth: HttpAuth | null = null;

export function setHttpAuth(provider: HttpAuth): void {
  auth = provider;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT';
  body?: unknown;
  /** Attach the session's access token (default). Auth endpoints turn this off. */
  authenticated?: boolean;
  /** An explicit token instead of the session's (e.g. a guest upgrading to an account). */
  token?: string | null;
}

async function send(
  path: string,
  options: RequestOptions,
  token: string | null,
): Promise<Response> {
  const headers: Record<string, string> = { 'x-requested-with': 'battleship' };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  try {
    return await fetch(`${env.serverUrl}/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      // the refresh token lives in an httpOnly cookie for /api/auth
      credentials: 'include',
      body: options.body === undefined ? null : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError({ code: 'NETWORK', message: 'Cannot reach the server' });
  }
}

async function readError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as Partial<ApiErrorBody> | null;
  return new ApiError({
    code: body?.code ?? 'INTERNAL',
    message: body?.message ?? `Request failed (${String(response.status)})`,
    ...(body?.details ? { details: body.details } : {}),
  });
}

/**
 * JSON request to the game server. Throws ApiError with the server's code on failure.
 * An expired access token is refreshed once and the request retried.
 */
export async function httpRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useSession = (options.authenticated ?? true) && options.token === undefined;
  let token = useSession ? ((await auth?.getAccessToken()) ?? null) : (options.token ?? null);
  let response = await send(path, options, token);

  if (!response.ok && response.status === 401 && useSession && auth) {
    const error = await readError(response.clone());
    if (error.code === 'TOKEN_EXPIRED') {
      token = await auth.refreshAccessToken();
      if (!token) throw new ApiError({ code: 'SESSION_EXPIRED', message: 'Please sign in again' });
      response = await send(path, options, token);
    }
  }
  if (!response.ok) throw await readError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
