/**
 * The dashboard and `/api/metrics` are public, so they never carry a
 * provider's raw error text: it can echo key prefixes, account or billing
 * state and upstream URLs. They get a coarse kind instead. The raw text stays
 * in the server log (ResponseGenerator logs every failure) and in the
 * persisted Redis copy, for operators only.
 */
import type {
  ProviderErrorKind,
  ProviderErrorLogEntry,
  PublicErrorLogEntry,
} from "@/types.js";

// First match wins, so the more specific kinds come first: a 402 "quota"
// message is billing, a 429 "quota" message is a rate limit.
const ERROR_KIND_PATTERNS: ReadonlyArray<[ProviderErrorKind, RegExp]> = [
  ["timeout", /timed? ?out|timeout|ETIMEDOUT|aborted/i],
  ["billing", /\b402\b|billing|payment|insufficient (?:credit|balance|fund)/i],
  ["rate-limit", /\b429\b|rate.?limit|too many requests|quota|throttl/i],
  [
    "auth",
    /\b40[13]\b|unauthori[sz]ed|forbidden|api.?key|authenticat|permission/i,
  ],
  ["unavailable", /\b404\b|not.?found|does not exist|deprecat|retired/i],
  [
    "provider",
    /\b5\d\d\b|overloaded|internal server error|bad gateway|unavailable/i,
  ],
  ["bad-response", /pars(?:e|ing)|unexpected response|empty response/i],
];

/** Coarse, fixed-vocabulary kind for a provider error message. */
export const classifyProviderError = (message: string): ProviderErrorKind =>
  ERROR_KIND_PATTERNS.find(([, pattern]) => pattern.test(message))?.[0] ??
  "other";

/** An error log entry with its raw message replaced by its kind. */
export const toPublicErrorLog = ({
  provider,
  model,
  message,
  timestamp,
}: ProviderErrorLogEntry): PublicErrorLogEntry => ({
  provider,
  model,
  kind: classifyProviderError(message),
  timestamp,
});
