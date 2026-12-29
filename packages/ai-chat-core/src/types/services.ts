/**
 * Errors the AI services throw. Each names the service it came from.
 */

export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly service: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ServiceError";
  }
}

/** A request the provider refused, or a response without a usable reply. */
export class ServiceAPIError extends ServiceError {
  constructor(
    message: string,
    service: string,
    public readonly statusCode?: number,
    /** The SDK error or the response body behind this error. */
    public readonly apiError?: unknown,
  ) {
    super(message, service);
    this.name = "ServiceAPIError";
  }
}

export class ServiceTimeoutError extends ServiceError {
  constructor(
    message: string,
    service: string,
    public readonly timeoutMs: number,
  ) {
    super(message, service);
    this.name = "ServiceTimeoutError";
  }
}
