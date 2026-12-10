export interface ExternalServiceErrorOptions {
  statusCode?: number;
  retryable?: boolean;
  code?: string;
}

export class ExternalServiceError extends Error {
  readonly statusCode?: number;
  readonly retryable: boolean;
  readonly code?: string;

  constructor(message: string, options: ExternalServiceErrorOptions = {}) {
    super(message);
    this.name = 'ExternalServiceError';
    this.statusCode = options.statusCode;
    this.retryable =
      options.retryable ??
      (options.statusCode === 429 ||
        (options.statusCode !== undefined && options.statusCode >= 500));
    this.code = options.code;
  }
}
