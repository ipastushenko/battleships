import type { Socket } from 'socket.io';

import { ErrorCode } from '../../errors/error-codes.js';
import type { Logger } from '../../logger.js';
import { representError, type ErrorBody } from '../../representers/error.representer.js';
import type { Representation } from '../../representers/representation.js';

/** Every client request gets exactly one acknowledgement of this shape. */
export type AckBody<T> = { ok: true; data: T } | { ok: false; error: ErrorBody };

type Handler = (payload: unknown) => Promise<Representation<object>>;
type Respond = (body: AckBody<unknown>) => void;

/** Requests without input may be sent as `emit(event, ack)`, others as `emit(event, payload, ack)`. */
function splitArgs(first: unknown, second: unknown): { input: unknown; respond: Respond | null } {
  if (typeof first === 'function') return { input: undefined, respond: first as Respond };
  return { input: first, respond: typeof second === 'function' ? (second as Respond) : null };
}

/**
 * Registers a request/response event: runs the handler and answers through the ack callback.
 * Known errors go back to the client; unknown ones are logged and answered as INTERNAL.
 */
export function onRequest(socket: Socket, logger: Logger, event: string, handler: Handler): void {
  socket.on(event, (first: unknown, second: unknown) => {
    const { input, respond } = splitArgs(first, second);
    if (!respond) return; // a request nobody waits for is ignored
    handler(input)
      .then((data) => {
        respond({ ok: true, data });
      })
      .catch((error: unknown) => {
        const { body } = representError(error);
        if (body.code === ErrorCode.INTERNAL) {
          logger.error({ err: error, event, socketId: socket.id }, 'Socket request failed');
        }
        respond({ ok: false, error: body });
      });
  });
}
