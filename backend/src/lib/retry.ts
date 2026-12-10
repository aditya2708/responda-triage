import { ExternalServiceError } from './external-service.error.js';
import { logger } from './logger.js';

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs: number;
  timeoutMs: number;
  /** Jitter maksimum (ms) yang ditambahkan ke delay backoff. Set 0 di test. */
  jitterMs?: number;
}

export interface AttemptRecord {
  attempt: number;
  success: boolean;
  durationMs: number;
  error?: unknown;
}

export interface RetryResult<T> {
  result: T;
  attempts: AttemptRecord[];
}

export class RetryExhaustedError extends Error {
  constructor(
    public readonly attempts: AttemptRecord[],
    public readonly lastError?: unknown,
  ) {
    const lastMessage =
      lastError instanceof Error ? lastError.message : 'unknown error';
    super(`Semua percobaan gagal setelah ${attempts.length} attempt: ${lastMessage}`);
    this.name = 'RetryExhaustedError';
  }
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function isRetryableError(error: unknown): boolean {
  if (error instanceof ExternalServiceError) {
    return error.retryable;
  }

  if (typeof error === 'object' && error !== null) {
    const status =
      'status' in error
        ? (error as { status?: unknown }).status
        : 'statusCode' in error
          ? (error as { statusCode?: unknown }).statusCode
          : undefined;

    if (typeof status === 'number') {
      return status === 429 || status >= 500;
    }

    if ('code' in error) {
      const code = (error as { code?: unknown }).code;
      if (typeof code === 'string') {
        return ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN'].includes(
          code,
        );
      }
    }
  }

  return false;
}

export async function withTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  if (timeoutMs <= 0) {
    return operation();
  }

  let timer: NodeJS.Timeout | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(
        new ExternalServiceError(
          `Request timeout setelah ${timeoutMs}ms`,
          { code: 'TIMEOUT', retryable: true },
        ),
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([operation(), timeoutPromise]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function withRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions,
): Promise<RetryResult<T>> {
  const attempts: AttemptRecord[] = [];
  let lastError: unknown;

  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    const startedAt = Date.now();

    try {
      const result = await withTimeout(
        () => operation(attempt),
        options.timeoutMs,
      );
      attempts.push({
        attempt,
        success: true,
        durationMs: Date.now() - startedAt,
      });
      return { result, attempts };
    } catch (error) {
      lastError = error;
      attempts.push({
        attempt,
        success: false,
        durationMs: Date.now() - startedAt,
        error,
      });

      if (attempt >= options.maxAttempts || !isRetryableError(error)) {
        break;
      }

      const jitter =
        options.jitterMs && options.jitterMs > 0
          ? Math.floor(Math.random() * (options.jitterMs + 1))
          : 0;
      const delay = options.baseDelayMs * 2 ** (attempt - 1) + jitter;

      logger.warn(
        {
          attempt,
          maxAttempts: options.maxAttempts,
          delayMs: delay,
          err: error,
        },
        'Percobaan layanan eksternal gagal, akan retry',
      );
      await sleep(delay);
    }
  }

  throw new RetryExhaustedError(attempts, lastError);
}
