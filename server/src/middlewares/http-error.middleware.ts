import type { ErrorRequestHandler, RequestHandler } from 'express';

import { AppError, isAppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { Logger } from '../logger.js';
import { representError } from '../representers/error.representer.js';

export function notFoundHandler(): RequestHandler {
  return (_req, _res, next) => {
    next(new AppError(ErrorCode.NOT_FOUND, 'Route not found'));
  };
}

export function httpErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, _next) => {
    if (!isAppError(error)) {
      logger.error(
        { err: error, method: req.method, url: req.originalUrl },
        'Unhandled HTTP error',
      );
    }
    const { status, body } = representError(error);
    res.status(status).json(body);
  };
}
