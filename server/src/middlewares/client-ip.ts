import type { Socket } from 'socket.io';

/**
 * The client's IP address. `X-Forwarded-For` is only trusted behind a known proxy
 * (TRUST_PROXY=true), otherwise anyone could fake it to dodge the rate limit.
 */
export function socketClientIp(socket: Socket, trustProxy: boolean): string {
  if (trustProxy) {
    const header = socket.handshake.headers['x-forwarded-for'];
    const first = (Array.isArray(header) ? header[0] : header)?.split(',')[0]?.trim();
    if (first) return first;
  }
  return socket.handshake.address;
}
