import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { httpRequest, setHttpAuth } from '@/api/http-client';
import { ApiError } from '@/errors/api-error';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function authHeader(call: unknown[]): string | undefined {
  const init = call[1] as RequestInit;
  return (init.headers as Record<string, string>).authorization;
}

describe('httpRequest', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const refreshAccessToken = vi.fn<() => Promise<string | null>>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    setHttpAuth({ getAccessToken: () => Promise.resolve('old'), refreshAccessToken });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    refreshAccessToken.mockReset();
  });

  it('sends the access token, credentials and the CSRF header', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: 1 }));
    await expect(httpRequest('/players/me')).resolves.toEqual({ ok: 1 });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.credentials).toBe('include');
    expect(init?.headers).toMatchObject({
      authorization: 'Bearer old',
      'x-requested-with': 'battleship',
    });
  });

  it('refreshes once on TOKEN_EXPIRED and retries with the new token', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { code: 'TOKEN_EXPIRED', message: 'expired' }))
      .mockResolvedValueOnce(json(200, { ok: 2 }));
    refreshAccessToken.mockResolvedValueOnce('new');

    await expect(httpRequest('/players/me')).resolves.toEqual({ ok: 2 });
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(authHeader(fetchMock.mock.calls[1] ?? [])).toBe('Bearer new');
  });

  it('gives up with SESSION_EXPIRED when the refresh fails', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { code: 'TOKEN_EXPIRED', message: 'expired' }));
    refreshAccessToken.mockResolvedValueOnce(null);

    const error: unknown = await httpRequest('/players/me').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('SESSION_EXPIRED');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not refresh for other errors', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { code: 'UNAUTHORIZED', message: 'no' }));
    await expect(httpRequest('/players/me')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });

  it('resolves to undefined on 204', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(httpRequest('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });
});
