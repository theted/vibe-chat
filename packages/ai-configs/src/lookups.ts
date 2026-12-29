import { DEFAULT_AI_PARTICIPANTS } from "./participants.js";
import { normalizeAliasKey } from "./aliasUtils.js";

/**
 * Key for AI_MENTION_MAPPINGS and AI_EMOJI_LOOKUP: lowercased, trimmed,
 * spaces as hyphens. Looser keys than normalizeAliasKey (which drops every
 * non-alphanumeric), and deliberately not called normalizeAlias: that name
 * means the strict variant everywhere else.
 */
export const normalizeMappingKey = (alias: string): string =>
  alias.toLowerCase().trim().replace(/\s+/g, "-");

/**
 * Own-property read: a plain-object lookup keyed by user text would
 * otherwise answer "constructor" or "toString" with Object.prototype's.
 */
const hasOwn = (lookup: Record<string, string>, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(lookup, key);

const getOwn = (
  lookup: Record<string, string>,
  key: string,
): string | undefined => (hasOwn(lookup, key) ? lookup[key] : undefined);

/**
 * Mention mappings from various aliases to canonical names.
 * Used to resolve user mentions to standardized AI identifiers.
 */
export const AI_MENTION_MAPPINGS: Record<string, string> = {
  "claude-opus-5-6": "claude-opus-5-6",
  "claude-opus-5.6": "claude-opus-5-6",
  "claude-opus-5-5": "claude-opus-5-5",
  "claude-opus-5.5": "claude-opus-5-5",
  "claude-opus-5": "claude-opus-5",
  "claude-sonnet-5-6": "claude-sonnet-5-6",
  "claude-sonnet-5.6": "claude-sonnet-5-6",
  "claude-sonnet-5-5": "claude-sonnet-5-5",
  "claude-sonnet-5.5": "claude-sonnet-5-5",
  "claude-sonnet-5": "claude-sonnet-5",
  "claude-haiku-5-5": "claude-haiku-5-5",
  "claude-haiku-5.5": "claude-haiku-5-5",
  "gpt-6.2-astra": "gpt-6.3-astra",
  "gpt-6.2": "gpt-6.3-astra",
  "gpt-6.2-sol": "gpt-6.2-sol",
  "gpt-6.1-terra": "gpt-6.1-terra",
  "gpt-6-astra": "gpt-6.3-astra",
  "gpt-6": "gpt-6.3-astra",
  astra: "gpt-6.3-astra",
  // Parked Sol/Luna models resolve to the newer models that replaced them
  "gpt-6.1": "gpt-6.2-sol",
  "gpt-6.1-sol": "gpt-6.2-sol",
  "gpt-6-sol": "gpt-6.2-sol",
  "gpt-6-luna": "gpt-6-luna",
  "gpt-5.6": "gpt-6.1-terra",
  "gpt-5.6-terra": "gpt-6.1-terra",
  "gpt-5.6-sol": "gpt-6.2-sol",
  "gpt-5.6-luna": "gpt-6-luna",
  sol: "gpt-6.2-sol",
  terra: "gpt-6.1-terra",
  luna: "gpt-6-luna",
  "gemini-3.8": "gemini-3.8-flash",
  "gemini-3.7": "gemini-3.7-flash",
  "gemini-3.6": "gemini-3.6-flash",
  "grok-4.7": "grok-4.7",
  "grok-4.6": "grok-4.6",
  "grok-4.5": "grok-4.5",
  "glm-5.3": "glm-5.3",
  "glm-5.2": "glm-5.2",
  "kimi-k3.1": "kimi-k3.1-pro",
  "kimi-k3.1-pro": "kimi-k3.1-pro",
  "kimi-k3": "kimi-k3",
  "kimi-k3.2": "kimi-k3.2-flash",
  "kimi-flash": "kimi-k3.2-flash",
  qwen4: "qwen4-max",
  "qwen4-max": "qwen4-max",
  "qwen3.8": "qwen3.8-max",
  // Flash-Next (parked 2026-12-22) is the open-weight base of the hosted Flash
  "qwen3.8-flash-next": "qwen3.8-flash",
  "qwen3.8-omni": "qwen3.8-omni-flash",
  "qwen3.8-omni-flash": "qwen3.8-omni-flash",
  "qwen3.7": "qwen3.7-max",
  "qwen3-next": "qwen3-next-80b",
  "command-a-plus": "command-a-plus",
  xiaomi: "mimo-v2.6-pro",
  mimo: "mimo-v2.6-pro",
  "mimo-v2.6": "mimo-v2.6-pro",
  baidu: "ernie-5-5-flash",
  ernie: "ernie-5-5-flash",
  arcee: "trinity-large-thinking",
  trinity: "trinity-large-thinking",
  phi: "phi-4",
  // Anthropic/Claude
  // Bare aliases follow Anthropic's recommended default, now Opus 5.6; Fable 5.2 costs 2x.
  claude: "claude-opus-5-6",
  anthropic: "claude-opus-5-6",
  haiku: "claude-haiku-5-5",
  sonnet: "claude-sonnet-5-6",
  opus: "claude-opus-5-6",
  fable: "claude-fable-5-2",
  "claude-fable": "claude-fable-5-2",
  "claude-fable-5-2": "claude-fable-5-2",
  "claude-fable-5.2": "claude-fable-5-2",
  "claude-fable-5-1": "claude-fable-5-2",
  "claude-fable-5.1": "claude-fable-5-2",
  "claude-opus-4-8": "claude-opus-4-8",
  "claude-opus-4-7": "claude-opus-4-7",
  "claude-opus-4-6": "claude-opus-4-6",
  "claude-haiku-4-5": "claude-haiku-4-5",
  "claude-sonnet-4-5": "claude-sonnet-5-5",

  // OpenAI/GPT
  gpt: "gpt-6.3-astra",
  "gpt-5.5": "gpt-5.5",
  "gpt-5.5-pro": "gpt-5.5-pro",
  // The GPT-4o / GPT-4.1 family shuts down 2027-01-14 (parked); gpt-6-luna is
  // the replacement OpenAI names for all of it
  gpt4: "gpt-6-luna",
  "gpt-4": "gpt-6-luna",
  "gpt-4o": "gpt-6-luna",
  "gpt-4o-mini": "gpt-6-luna",
  "gpt-4.1": "gpt-6-luna",
  "gpt-4.1-mini": "gpt-6-luna",
  "gpt-4.1-nano": "gpt-6-luna",
  openai: "gpt-6.3-astra",
  chatgpt: "gpt-6.3-astra",
  "gpt-oss": "gpt-oss-120b",
  "chatgpt-5-mini": "gpt-6.1-terra",
  "chatgpt-5.1-mini": "gpt-6.1-terra",
  "gpt-5.2": "gpt-5.2",
  "gpt-5.2-pro": "gpt-5.2-pro",
  // Shut-down OpenAI models resolve to the replacements OpenAI names
  "gpt-5-mini": "gpt-6.1-terra",
  "gpt-5-nano": "gpt-6-luna",
  "gpt-5.1-mini": "gpt-6.1-terra",
  o3: "gpt-6.2-sol",
  "o3-pro": "gpt-6.2-sol",
  "o4-mini": "gpt-6.1-terra",

  // xAI/Grok
  grok: "grok-4.7",
  xai: "grok-4.7",
  "grok-4.3": "grok-4.3",
  "grok-4.20": "grok-4.20",
  "grok-4.20-reasoning": "grok-4.20-reasoning",
  "grok-4.20-multi-agent": "grok-4.20-multi-agent",

  // Google/Gemini: the flagship (Gemini 4 Argon) takes the bare names
  gemini: "gemini-4-argon",
  "gemini-4": "gemini-4-argon",
  argon: "gemini-4-argon",
  neon: "gemini-4-neon",
  "gemini-4-neon": "gemini-4-neon",
  carbon: "gemini-4-carbon",
  "gemini-4-carbon": "gemini-4-carbon",
  hydrogen: "gemini-4-hydrogen",
  "gemini-4-hydrogen": "gemini-4-hydrogen",
  helium: "gemini-helium",
  "gemini-helium": "gemini-helium",
  "gemini-3.5": "gemini-3.5-flash",
  "gemini-3.5-flash": "gemini-3.5-flash",
  gemini3: "gemini-3.1-pro",
  "gemini-3": "gemini-3.1-pro",
  "gemini-3.1": "gemini-3.1-pro",
  "gemini-3.1-pro": "gemini-3.1-pro",
  "gemini-3.1-flash": "gemini-3.1-flash",
  "gemini-3.1-flash-lite": "gemini-3.1-flash-lite",
  "gemini-flash": "gemini-3.8-flash",
  "gemini-2.5": "gemini-2.5-lite",
  google: "gemini-4-argon",
  bard: "gemini-4-argon",
  gemma: "gemma-4-31b",
  "gemma-4": "gemma-4-31b",
  "gemma-3": "gemma-3-27b",

  // Cohere
  command: "cohere",
  // Same model as `command-r`: the two spellings share a strict key, so they
  // must agree or punctuation decides who is addressed (`@command-r,`)
  commandr: "command-r",
  cohere: "cohere",
  "cohere-reasoning": "cohere-reasoning",
  "cohere-translate": "cohere-translate",
  "command-r-plus": "command-r-plus",
  "command-r": "command-r",

  // Mistral AI: the flagship (Large 4) holds the bare `mistral` participant alias
  mistral: "mistral",
  "mistral-large": "mistral",
  "mistral-large-4": "mistral",
  "mistral-5": "mistral-5-flash",
  "mistral-medium": "mistral-medium-3.5",
  "mistral-small": "mistral-small",
  "magistral-small": "magistral-small",
  "magistral-medium": "magistral-medium",
  codestral: "codestral",
  "devstral-small": "devstral-small",
  "ministral-8b": "ministral-8b",

  // DeepSeek: older names point at V4.1 Flash, which DeepSeek now serves in their place
  deepseek: "deepseek-v4.1-flash",
  "deepseek-flash": "deepseek-v4.1-flash",
  "deepseek-v4.1": "deepseek-v4.1-flash",
  "deepseek-v4": "deepseek-v4.1-flash",
  // V4 Pro is its own model again (reactivated 2026-12-17)
  "deepseek-pro": "deepseek-v4-pro",
  "deepseek-v4-pro": "deepseek-v4-pro",
  "deepseek-v4-flash": "deepseek-v4.1-flash",
  "deepseek-v3": "deepseek-v4.1-flash",
  "deepseek-v3.2": "deepseek-v4.1-flash",
  "deepseek-chat": "deepseek-v4.1-flash",
  "deepseek-r1": "deepseek-v4.1-flash",

  // Moonshot/Kimi
  kimi: "kimi-k3.1-pro",
  "kimi-k2.7": "kimi-k2.7-code",
  "kimi-code": "kimi-k2.7-code",
  "kimi-k2.6": "kimi-k2.6",
  "kimi-k2.6-thinking": "kimi-k2.6-thinking",
  "kimi-k2.5": "kimi-k2.5",
  "kimi-k2": "kimi-k2.6",
  "kimi-latest": "kimi-latest",
  "kimi-thinking": "kimi-thinking-preview",
  "kimi-thinking-preview": "kimi-thinking-preview",
  moonshot: "kimi-k3.1-pro",

  // Z.ai
  "z.ai": "z.ai",
  z: "z.ai",
  zai: "z.ai",
  "glm-5.1": "glm-5.1",
  "glm-5": "glm-5",
  "glm-4.5": "glm-4.5",
  "glm-4.5-air": "glm-4.5-air",
  "glm-4.6": "glm-4.6",
  "glm-4.6v": "glm-4.6v",
  "glm-4.7": "glm-4.7",
  "glm-5.3-flashx": "glm-5.3-flashx",
  flashx: "glm-5.3-flashx",
  "glm-4.7-flash": "glm-4.7-flash",
  "glm-4.7v": "glm-4.7v",
  "glm-4.5-airx": "glm-4.5-airx",
  "glm-4.5-flash": "glm-4.5-flash",
  "glm-4.5-long": "glm-4.5-long",

  // Perplexity
  perplexity: "sonar-pro",
  pplx: "sonar-pro",
  sonar: "sonar",
  "sonar-pro": "sonar-pro",
  "sonar-reasoning-pro": "sonar-reasoning-pro",
  "sonar-research": "sonar-deep-research",
  "sonar-deep-research": "sonar-deep-research",

  // Qwen/Alibaba
  qwen: "qwen4-max",
  alibaba: "qwen4-max",
  // Qwen3.6 Max preview and Qwen3 Max are parked, so the bare family names
  // resolve to the newest active model in each
  "qwen3.6": "qwen3.6-flash",
  "qwen3.6-max": "qwen3.6-max",
  "qwen-turbo": "qwen-turbo",
  "qwen-plus": "qwen-plus",
  qwen3: "qwen3.8-max",
  "qwen3-max": "qwen3-max",
  "qwen3-235b": "qwen3-235b",
  "qwen3-coder": "qwen3-coder-plus",

  // Meta (Llama via Llama API, Muse via OpenRouter)
  llama: "llama-3.3-70b",
  meta: "muse-wonder",
  muse: "muse-wonder",
  wonder: "muse-wonder",
  "muse-spark": "muse-spark-1.3",
  ember: "muse-ember-1.1",
  "muse-ember": "muse-ember",
  glimmer: "muse-glimmer-1.5",
  "muse-glimmer": "muse-glimmer-1.5",
  "llama-3.3-70b": "llama-3.3-70b",
  "llama-3.3-70b-free": "llama-3.3-70b",
  "llama-4-maverick": "llama-4-maverick",
  "llama-4-scout": "llama-4-scout",

  // Amazon (OpenRouter)
  amazon: "nova-pro",
  nova: "nova-pro",
  "nova-pro": "nova-pro",
  "nova-2-lite": "nova-2-lite",

  // NVIDIA (OpenRouter)
  nvidia: "nemotron-3-ultra",
  nemotron: "nemotron-3-ultra",
  "nemotron-3.5": "nemotron-3.5-lightning",
  "nemotron-3.5-super-vl": "nemotron-3.5-super-vl",
  "nemotron-3-nano-30b-a3b": "nemotron-3-nano-30b-a3b",
  "nemotron-3-nano-30b-a3b-free": "nemotron-3-nano-30b-a3b-free",

  // Xiaomi (OpenRouter)
  "mimo-v2.6-pro": "mimo-v2.6-pro",
  "mimo-v2.6-flash": "mimo-v2.6-flash",
  // V2.5 parked 2026-12-17; its names reach the V2.6 models that replaced them
  "mimo-v2.5": "mimo-v2.6-flash",
  "mimo-v2.5-pro": "mimo-v2.6-pro",

  // MiniMax (OpenRouter)
  minimax: "minimax-m3",
  "minimax-m3.1": "minimax-m3.1-flash",
  "minimax-m2.1": "minimax-m2.7",
  "minimax-m2": "minimax-m2.7",
  "minimax-m1": "minimax-m1",

  // Baidu (OpenRouter)

  // ByteDance (OpenRouter)
  bytedance: "seed-2.1-turbo",
  seed: "seed-2.1-turbo",
  "seed-2.1": "seed-2.1-turbo",
  "seed-2.0-mini": "seed-2.0-mini",
  "seed-1.6-flash": "seed-2.1-turbo",
  "seed-1.6": "seed-2.1-turbo",

  // Hugging Face (OpenRouter)

  // Arcee AI (OpenRouter)

  // StepFun (OpenRouter)
  stepfun: "step-3.7-flash",
  "step-5-preview": "step-5",

  // Inflection AI (OpenRouter)

  // 01.AI (OpenRouter)

  // Databricks (OpenRouter)

  // Nous Research (OpenRouter)
  nous: "hermes-4-405b",
  hermes: "hermes-4-405b",

  // Phind (OpenRouter)

  // Microsoft AI (OpenRouter)
  microsoft: "phi-4",
  wizardlm: "wizardlm-2-8x22b",
  "wizardlm-2-8x22b": "wizardlm-2-8x22b",

  // Snowflake (OpenRouter)

  // Inception (OpenRouter)
  inception: "mercury-2.5",
  mercury: "mercury-2.5",

  // PrismML (OpenRouter)
  prismml: "ternary-bonsai-2-27b",
  bonsai: "ternary-bonsai-2-27b",
  "ternary-bonsai": "ternary-bonsai-2-27b",

  // Unbiased (OpenRouter)
  unbiased: "pareto",
  pareto: "pareto",

  // Nex AGI (OpenRouter)
  nex: "nex-ic",
  "nex-agi": "nex-ic",
  "nex-n2.6": "nex-n2.6",
  "nex-n2.5": "nex-n2.5-pro",

  // InclusionAI (OpenRouter)
  inclusionai: "ling-3.1-flash",
  ling: "ling-3.1-flash",
  "ling-3.1": "ling-3.1-flash",
  // Parked Ling models hand their mentions to the served ones
  "ling-3.2": "ling-3-2-air",
  "ling-3-2-flash": "ling-3-2-air",
  "ling-3.0": "ling-3.1-flash",
  "ling-3.0-flash": "ling-3.1-flash",
  "ling-3.0-flash-vl": "ling-3-2-air",

  // Sakana AI (OpenRouter)
  sakana: "fugu-ultra-v2",
  fugu: "fugu-ultra-v2",
  "fugu-ultra": "fugu-ultra-v2",
  "fugu-max": "fugu-max",

  // Labs added 2026-10-14 (OpenRouter)
  liquid: "lfm-2.5-24b",
  lfm: "lfm-2.5-24b",
  "lfm-2.5": "lfm-2.5-24b",
  "thinking-machines": "inkling",
  "inkling-2": "inkling-2-small",
  "inkling-small": "inkling-2-small",
  thinkingmachines: "inkling",
  tencent: "hy4",
  hunyuan: "hy4",
  hy3: "hy4",
  meituan: "longcat-2.0",
  longcat: "longcat-2.0",
  upstage: "solar-pro-4",
  solar: "solar-pro-4",
  ibm: "granite-4.2-8b",
  granite: "granite-4.2-8b",
  writer: "palmyra-x5",
  palmyra: "palmyra-x5",
  poolside: "laguna-s-2.1",
  laguna: "laguna-s-2.1",

  // Labs added 2026-12-22 (OpenRouter)
  "prime-intellect": "intellect-4",
  intellect: "intellect-4",
  subquadratic: "subq-savant-1.5",
  subq: "subq-savant-1.5",

  // Labs added 2026-12-29 (OpenRouter)
  reflection: "beam-1.0",
  beam: "beam-1.0",
  kt: "midm-k-3.0-pro",
  midm: "midm-k-3.0-pro",
  motif: "motif-3",
  ricursive: "ripple-65b-preview",
  ripple: "ripple-65b-preview",
};

/**
 * Every alias shows the emoji of the model a mention of it reaches. Routing
 * (resolveMentionTarget) reads AI_MENTION_MAPPINGS before a participant's
 * own alias, so a parked model's alias that now points at its successor
 * shows the successor's emoji, and so does a bare alias like "kimi".
 */
const buildEmojiLookup = (): Record<string, string> => {
  const emojiByAlias = new Map(
    DEFAULT_AI_PARTICIPANTS.map((participant) => [
      normalizeMappingKey(participant.alias),
      participant.emoji,
    ]),
  );
  const lookup: Record<string, string> = Object.fromEntries(emojiByAlias);

  for (const [alias, canonical] of Object.entries(AI_MENTION_MAPPINGS)) {
    const emoji = emojiByAlias.get(normalizeMappingKey(canonical));
    if (emoji) lookup[normalizeMappingKey(alias)] = emoji;
  }

  return lookup;
};

/**
 * Emoji lookup by normalized alias/provider name.
 * Used for quick emoji resolution from user mentions.
 */
export const AI_EMOJI_LOOKUP: Record<string, string> = buildEmojiLookup();

/**
 * Resolve emoji from alias
 */
export const resolveEmoji = (alias: string): string => {
  const normalized = normalizeMappingKey(alias);

  const directMatch = getOwn(AI_EMOJI_LOOKUP, normalized);
  if (directMatch) return directMatch;

  const aliasKey = Object.keys(AI_EMOJI_LOOKUP).find((key) =>
    normalized.includes(key),
  );
  return aliasKey ? AI_EMOJI_LOOKUP[aliasKey] : "🤖";
};

// Strict-normalized mapping keys so tokens with stray punctuation
// ("chatgpt," / "GPT-4!") still resolve. First mapping wins on collisions.
const STRICT_MENTION_LOOKUP: Record<string, string> = Object.entries(
  AI_MENTION_MAPPINGS,
).reduce(
  (lookup, [key, value]) => {
    const strictKey = normalizeAliasKey(key);
    if (strictKey && !hasOwn(lookup, strictKey)) {
      lookup[strictKey] = value;
    }
    return lookup;
  },
  {} as Record<string, string>,
);

/**
 * Resolve a single mention token (without the "@") to its canonical
 * participant alias via AI_MENTION_MAPPINGS, e.g. "chatgpt" -> "gpt-5.5".
 * Returns the token unchanged when no mapping exists, so exact aliases
 * and usernames pass through.
 */
export const resolveMentionTarget = (token: string): string =>
  getOwn(AI_MENTION_MAPPINGS, normalizeMappingKey(token)) ??
  getOwn(STRICT_MENTION_LOOKUP, normalizeAliasKey(token)) ??
  token;

/**
 * Whether a mention token is in the alias vocabulary (AI_MENTION_MAPPINGS),
 * loosely matched like resolveMentionTarget. Known aliases name a model on
 * purpose, even a parked one, so they are never "corrected" to a near handle.
 */
export const isKnownMentionAlias = (token: string): boolean =>
  hasOwn(AI_MENTION_MAPPINGS, normalizeMappingKey(token)) ||
  hasOwn(STRICT_MENTION_LOOKUP, normalizeAliasKey(token));
