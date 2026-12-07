export class HttpError extends Error {
  statusCode: number;
  code: string;
  details?: Record<string, string>;

  constructor(
    statusCode: number,
    message: string,
    code = 'HTTP_ERROR',
    details?: Record<string, string>
  ) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

