/**
 * AI model registry validator.
 *
 * A model is declared in two places, which must agree or it silently
 * misbehaves at runtime:
 *
 *   1. providers/<p>.ts        -> AI_PROVIDERS[P].models[KEY]   (the API id)
 *   2. participants/<p>.ts     -> DEFAULT_AI_PARTICIPANTS       (UI identity + status)
 *
 * Everything else is derived from those two: the server's enabled list and
 * its API-key lookup, DEFAULT_MODELS, displayInfo.ts. Checks that could only
 * fail while those were hand-kept lists were removed on 2026-12-02.
 *
 * A mismatch never throws — it just means a model quietly never loads, or an
 * @mention resolves to the wrong bot. This script surfaces those.
 *
 * Usage:
 *   bun scripts/validate-ai-models.ts          # static cross-reference
 *   bun scripts/validate-ai-models.ts --live   # also verify OpenRouter-backed
 *                                              # ids still exist in the live catalog
 */

import { OPENROUTER_API_KEY_ENV_VAR } from "../packages/ai-chat-core/src/config/aiProviders/constants.js";
import { DEFAULT_MODELS } from "../packages/ai-chat-core/src/config/aiProviders/defaults.js";
import { AI_PROVIDERS } from "../packages/ai-chat-core/src/config/aiProviders/index.js";
import {
  DEFAULT_AI_PARTICIPANTS,
  getActiveParticipants,
} from "../packages/ai-configs/src/participants.js";

const OPENROUTER_CATALOG_URL = "https://openrouter.ai/api/v1/models";
const CATALOG_TIMEOUT_SECONDS = "60";

const errors: string[] = [];
const warnings: string[] = [];

// The server enables every active participant minus the DISABLED_AI_MODELS
// env var (aiModels.ts imports the built @ai-chat/core, so it is mirrored
// here rather than imported)
const disabledIds = new Set(
  (process.env.DISABLED_AI_MODELS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean),
);
const activeParticipants = getActiveParticipants();
const enabledIds = activeParticipants
  .map((p) => p.id)
  .filter((id) => !disabledIds.has(id));
const participantIds = new Set(DEFAULT_AI_PARTICIPANTS.map((p) => p.id));

/** Every provider_model pair that actually exists in provider config. */
const declaredModels = Object.entries(AI_PROVIDERS).flatMap(
  ([providerKey, provider]) =>
    Object.entries(provider.models).map(([modelKey, model]) => ({
      id: `${providerKey}_${modelKey}`,
      apiId: model.id,
      apiKeyEnvVar: provider.apiKeyEnvVar,
    })),
);
const declaredIds = new Set(declaredModels.map((m) => m.id));

/** Calls `report` for each item whose key an earlier item already had. */
const forEachRepeat = <T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  report: (item: T, first: T) => void,
) => {
  const firstByKey = new Map<string, T>();
  for (const item of items) {
    const first = firstByKey.get(keyOf(item));
    if (first === undefined) firstByKey.set(keyOf(item), item);
    else report(item, first);
  }
};

// --- 1. provider models with no participant entry ---------------------------
for (const { id } of declaredModels) {
  if (!participantIds.has(id)) {
    warnings.push(
      `model "${id}" exists in provider config but has no participant entry (it can never appear in the UI)`,
    );
  }
}

// --- 2. participants pointing at models that no longer exist ----------------
for (const { id } of DEFAULT_AI_PARTICIPANTS) {
  if (!declaredIds.has(id)) {
    errors.push(
      `participant "${id}" has no matching model in provider config (dangling UI entry)`,
    );
  }
}

// --- 3. providers with no DEFAULT_MODELS fallback ---------------------------
for (const [providerKey, provider] of Object.entries(AI_PROVIDERS)) {
  if (!DEFAULT_MODELS[provider.name]) {
    errors.push(
      `provider ${providerKey} ("${provider.name}") has no DEFAULT_MODELS entry (callers that omit a model get undefined)`,
    );
  }
}

// --- 4. id, alias and emoji collisions ---------------------------------------
forEachRepeat(
  DEFAULT_AI_PARTICIPANTS,
  (p) => p.id,
  ({ id }) => errors.push(`participant id "${id}" is declared more than once`),
);
forEachRepeat(
  DEFAULT_AI_PARTICIPANTS,
  (p) => p.alias.toLowerCase(),
  (participant, first) =>
    errors.push(
      `alias "${participant.alias}" is shared by ${first.id} and ${participant.id} (@mentions resolve to whichever is first)`,
    ),
);
// Unique within a provider; reusing one across providers is fine
forEachRepeat(
  DEFAULT_AI_PARTICIPANTS,
  (p) => `${p.provider}:${p.emoji}`,
  (participant, first) =>
    warnings.push(
      `emoji ${participant.emoji} is shared by ${first.id} and ${participant.id}`,
    ),
);

// --- 5. duplicate API ids ----------------------------------------------------
for (const [apiId, owners] of Map.groupBy(declaredModels, (m) => m.apiId)) {
  if (owners.length > 1) {
    warnings.push(
      `API id "${apiId}" is served by ${owners.length} models (${owners.map((m) => m.id).join(", ")}) — they are indistinguishable bots`,
    );
  }
}

// --- 6. live OpenRouter catalog check (opt-in) -----------------------------
/**
 * Falls back to curl because fetch fails behind some corporate/agent HTTPS
 * proxies that curl already has CA configuration for.
 */
const fetchCatalog = async (): Promise<string> => {
  try {
    const response = await fetch(OPENROUTER_CATALOG_URL);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.text();
  } catch {
    const curl = Bun.spawnSync([
      "curl",
      "-sS",
      "--max-time",
      CATALOG_TIMEOUT_SECONDS,
      OPENROUTER_CATALOG_URL,
    ]);
    if (curl.exitCode !== 0) {
      throw new Error(new TextDecoder().decode(curl.stderr).trim());
    }
    return new TextDecoder().decode(curl.stdout);
  }
};

const checkLiveCatalog = async () => {
  const body = JSON.parse(await fetchCatalog()) as { data: { id: string }[] };
  const live = new Set(body.data.map((m) => m.id));

  for (const { id, apiId, apiKeyEnvVar } of declaredModels) {
    if (apiKeyEnvVar !== OPENROUTER_API_KEY_ENV_VAR || live.has(apiId)) {
      continue;
    }
    // A parked model is never dispatched, so a stale id there is dead
    // weight rather than a live 404.
    if (enabledIds.includes(id)) {
      errors.push(
        `${id} -> "${apiId}" is NOT in the live OpenRouter catalog (requests will 404)`,
      );
    } else {
      warnings.push(
        `${id} -> "${apiId}" is delisted upstream (already parked as inactive; safe to delete)`,
      );
    }
  }
};

if (process.argv.includes("--live")) {
  try {
    await checkLiveCatalog();
  } catch (error) {
    warnings.push(
      `live OpenRouter check skipped: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

// --- report ------------------------------------------------------------------
for (const message of warnings) console.warn(`  warn   ${message}`);
for (const message of errors) console.error(`  ERROR  ${message}`);

console.log(
  `\n${Object.keys(AI_PROVIDERS).length} providers · ${declaredIds.size} models · ` +
    `${DEFAULT_AI_PARTICIPANTS.length} participants (${activeParticipants.length} active) · ` +
    `${enabledIds.length} enabled`,
);
console.log(`${errors.length} errors, ${warnings.length} warnings`);

if (errors.length > 0) process.exit(1);
