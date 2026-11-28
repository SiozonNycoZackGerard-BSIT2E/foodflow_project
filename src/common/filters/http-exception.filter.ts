import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'Bad request.',
  401: 'Unauthorized.',
  403: 'Forbidden.',
  404: 'Resource not found.',
  409: 'Conflict.',
  429: 'Too many requests. Please try again later.',
  500: 'Internal server error.',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = DEFAULT_MESSAGES[500];
    let errors: string[] = [];

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const raw = (body as { message?: string | string[] }).message;
        if (Array.isArray(raw)) {
          message = DEFAULT_MESSAGES[statusCode] ?? 'Request failed.';
          errors = raw;
        } else if (raw) {
          message = raw;
        }
      }
      if (statusCode === HttpStatus.TOO_MANY_REQUESTS) {
        message = DEFAULT_MESSAGES[429];
      }
      if (statusCode === 400 && errors.length > 0) {
        message = 'Validation failed.';
      }
    } else if (exception instanceof QueryFailedError) {
      const code = (exception as QueryFailedError & { code?: string }).code;
      if (code === 'ER_DUP_ENTRY') {
        statusCode = HttpStatus.CONFLICT;
        message = 'A record with the same unique value already exists.';
      } else if (code === 'ER_ROW_IS_REFERENCED_2' || code === 'ER_ROW_IS_REFERENCED') {
        statusCode = HttpStatus.CONFLICT;
        message = 'The record is referenced by other records and cannot be removed.';
      } else if (code === 'ER_CHECK_CONSTRAINT_VIOLATED' || code === 'ER_CONSTRAINT_FAILED') {
        statusCode = HttpStatus.BAD_REQUEST;
        message = 'A database constraint was violated.';
      } else {
        this.logger.error(exception.message);
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    if (errors.length === 0) {
      errors = [message];
    }

    response.status(statusCode).json({
      success: false,
      statusCode,
      message,
      errors,
      timestamp: new Date().toISOString(),
    });
  }
}
