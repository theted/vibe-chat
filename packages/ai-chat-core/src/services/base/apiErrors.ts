/**
 * Turning provider failures into errors that say what went wrong.
 *
 * SDK errors keep the provider's explanation in different places (OpenAI's
 * `error.error.message`, a raw `body`, an axios-style `response.data`), and a
 * wrapped ServiceAPIError keeps the original in `apiError`. Every request
 * path and the health check go through here, so a wrong model id or an empty
 * account balance shows up as the provider's own words, not "status 404".
 */

import { ServiceAPIError, ServiceTimeoutError } from "@/types/services.js";

type ErrorRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is ErrorRecord =>
  Boolean(value) && typeof value === "object";

const readMessage = (value: unknown): string | null => {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (isRecord(value) && typeof value.message === "string") {
    return value.message.trim() || null;
  }
  return null;
};

/** The provider's own explanation of a failure, as far as it can be found. */
export const describeAPIError = (error: unknown): string => {
  if (!error) return "Unknown error";
  if (!isRecord(error)) return String(error);

  // A ServiceAPIError wraps the SDK error. Its message has the status; the
  // provider's words are in the original unless toServiceAPIError already
  // copied them into the message.
  if (error instanceof ServiceAPIError) {
    const inner = error.apiError ? describeAPIError(error.apiError) : null;
    if (!inner || inner === "Unknown error" || error.message.includes(inner)) {
      return error.message;
    }
    return `${error.message}: ${inner}`;
  }

  const fromBody =
    readMessage(error.error) ??
    (isRecord(error.body)
      ? (readMessage(error.body.error) ?? readMessage(error.body))
      : null) ??
    (isRecord(error.response) && isRecord(error.response.data)
      ? (readMessage(error.response.data.error) ??
        readMessage(error.response.data))
      : null);
  if (fromBody) return fromBody;

  const message = readMessage(error);
  if (message) return message;
  if (typeof error.status === "number") return `HTTP ${error.status}`;
  // A response body kept in apiError can be a plain object that explains
  // nothing; String() would make it "[object Object]"
  return error instanceof Error ? String(error) : "Unknown error";
};

const readStatus = (error: unknown): number | undefined =>
  isRecord(error) && typeof error.status === "number"
    ? error.status
    : undefined;

/**
 * Wrap any request failure as a ServiceAPIError whose message carries the
 * status and the provider's explanation. Timeouts and errors that are
 * already ServiceAPIErrors pass through unchanged.
 */
export const toServiceAPIError = (
  error: unknown,
  serviceName: string,
): Error => {
  if (error instanceof ServiceTimeoutError) return error;
  if (error instanceof ServiceAPIError) return error;

  const status = readStatus(error);
  const detail = describeAPIError(error);
  const prefix =
    status === undefined
      ? "API request failed"
      : `API request failed with status ${status}`;
  // The SDK's own message often already starts with the status ("404 ...")
  const message = detail === `HTTP ${status}` ? prefix : `${prefix}: ${detail}`;
  return new ServiceAPIError(message, serviceName, status, error);
};
