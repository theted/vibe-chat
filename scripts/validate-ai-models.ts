/**
 * AI model registry validator.
 *
 * A model is declared in two places, which must agree or it silently
 * misbehaves at runtime:
 *
 *   1. providers/<p>.ts        -> AI_PROVIDERS[P].models[KEY]   (the API id)
 *   2. participants.ts         -> DEFAULT_AI_PARTICIPANTS       (UI identity + status)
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

import { AI_PROVIDERS } from "../packages/ai-chat-core/src/config/aiProviders/index.js";
import { DEFAULT_MODELS } from "../packages/ai-chat-core/src/config/aiProviders/defaults.js";
import { DEFAULT_AI_PARTICIPANTS } from "../packages/ai-configs/src/participants.js";

const OPENROUTER_CATALOG_URL = "https://openrouter.ai/api/v1/models";
const OPENROUTER_ENV_VAR = "OPENROUTER_API_KEY";

type Problem = { severity: "error" | "warn"; message: string };

const problems: Problem[] = [];
const err = (message: string) => problems.push({ severity: "error", message });
const warn = (message: string) => problems.push({ severity: "warn", message });

// The server enables every active participant minus the DISABLED_AI_MODELS
// env var (aiModels.ts imports the built @ai-chat/core, so it is mirrored
// here rather than imported)
const disabledIds = new Set(
  (process.env.DISABLED_AI_MODELS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean),
);
const ENABLED_AI_MODELS = DEFAULT_AI_PARTICIPANTS.filter(
  (p) => p.status === "active" && !disabledIds.has(p.id),
).map((p) => p.id);

const enabledSet = new Set(ENABLED_AI_MODELS);
const participantsById = new Map(DEFAULT_AI_PARTICIPANTS.map((p) => [p.id, p]));

/** Every provider_model pair that actually exists in provider config. */
const declaredIds = new Set<string>();
/** apiId -> list of participant ids serving it, to catch accidental twins. */
const apiIdOwners = new Map<string, string[]>();

for (const [providerKey, provider] of Object.entries(AI_PROVIDERS)) {
  for (const [modelKey, model] of Object.entries(provider.models)) {
    const id = `${providerKey}_${modelKey}`;
    declaredIds.add(id);
    const apiId = (model as { id: string }).id;
    apiIdOwners.set(apiId, [...(apiIdOwners.get(apiId) ?? []), id]);
  }
}

// --- 1. provider models with no participant entry ---------------------------
for (const id of declaredIds) {
  if (!participantsById.has(id)) {
    warn(
      `model "${id}" exists in provider config but has no participants.ts entry (it can never appear in the UI)`,
    );
  }
}

// --- 2. participants pointing at models that no longer exist ----------------
for (const participant of DEFAULT_AI_PARTICIPANTS) {
  if (!declaredIds.has(participant.id)) {
    err(
      `participant "${participant.id}" has no matching model in provider config (dangling UI entry)`,
    );
  }
}

// --- 3. providers with no DEFAULT_MODELS fallback ---------------------------
for (const [providerKey, provider] of Object.entries(AI_PROVIDERS)) {
  if (!DEFAULT_MODELS[provider.name]) {
    err(
      `provider ${providerKey} ("${provider.name}") has no DEFAULT_MODELS entry (callers that omit a model get undefined)`,
    );
  }
}

// --- 4. id, alias and emoji collisions ---------------------------------------
// participantsById keeps the last of two entries with one id, so a
// duplicate would otherwise pass every check above
const seenIds = new Set<string>();
for (const { id } of DEFAULT_AI_PARTICIPANTS) {
  if (seenIds.has(id)) err(`participant id "${id}" is declared more than once`);
  seenIds.add(id);
}

const seenAliases = new Map<string, string>();
const seenEmoji = new Map<string, string>();
for (const participant of DEFAULT_AI_PARTICIPANTS) {
  const alias = participant.alias.toLowerCase();
  const previousAlias = seenAliases.get(alias);
  if (previousAlias) {
    err(
      `alias "${participant.alias}" is shared by ${previousAlias} and ${participant.id} (@mentions resolve to whichever is first)`,
    );
  } else {
    seenAliases.set(alias, participant.id);
  }

  // Unique within a provider; reusing one across providers is fine
  const emojiKey = `${participant.provider}:${participant.emoji}`;
  const previousEmoji = seenEmoji.get(emojiKey);
  if (previousEmoji) {
    warn(
      `emoji ${participant.emoji} is shared by ${previousEmoji} and ${participant.id}`,
    );
  } else {
    seenEmoji.set(emojiKey, participant.id);
  }
}

// --- 5. duplicate API ids ----------------------------------------------------
for (const [apiId, owners] of apiIdOwners) {
  if (owners.length > 1) {
    warn(
      `API id "${apiId}" is served by ${owners.length} models (${owners.join(", ")}) — they are indistinguishable bots`,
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
      "60",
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

  for (const [providerKey, provider] of Object.entries(AI_PROVIDERS)) {
    if (provider.apiKeyEnvVar !== OPENROUTER_ENV_VAR) continue;
    for (const [modelKey, model] of Object.entries(provider.models)) {
      const id = `${providerKey}_${modelKey}`;
      const apiId = (model as { id: string }).id;
      if (live.has(apiId)) continue;

      // A parked model is never dispatched, so a stale id there is dead
      // weight rather than a live 404.
      if (enabledSet.has(id)) {
        err(
          `${id} -> "${apiId}" is NOT in the live OpenRouter catalog (requests will 404)`,
        );
      } else {
        warn(
          `${id} -> "${apiId}" is delisted upstream (already parked as inactive; safe to delete)`,
        );
      }
    }
  }
};

if (process.argv.includes("--live")) {
  try {
    await checkLiveCatalog();
  } catch (error) {
    warn(
      `live OpenRouter check skipped: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

// --- report ------------------------------------------------------------------
const errors = problems.filter((p) => p.severity === "error");
const warnings = problems.filter((p) => p.severity === "warn");

for (const { message } of warnings) console.warn(`  warn   ${message}`);
for (const { message } of errors) console.error(`  ERROR  ${message}`);

const activeCount = DEFAULT_AI_PARTICIPANTS.filter(
  (p) => p.status === "active",
).length;

console.log(
  `\n${Object.keys(AI_PROVIDERS).length} providers · ${declaredIds.size} models · ` +
    `${DEFAULT_AI_PARTICIPANTS.length} participants (${activeCount} active) · ` +
    `${ENABLED_AI_MODELS.length} enabled`,
);
console.log(`${errors.length} errors, ${warnings.length} warnings`);

if (errors.length > 0) process.exit(1);
