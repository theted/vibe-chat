import type { AiParticipant } from "./types.js";
import { ZEROONEAI_PARTICIPANTS } from "./participants/01ai.js";
import { AMAZON_PARTICIPANTS } from "./participants/amazon.js";
import { ANTHROPIC_PARTICIPANTS } from "./participants/anthropic.js";
import { ARCEE_PARTICIPANTS } from "./participants/arcee.js";
import { BAIDU_PARTICIPANTS } from "./participants/baidu.js";
import { BYTEDANCE_PARTICIPANTS } from "./participants/bytedance.js";
import { COHERE_PARTICIPANTS } from "./participants/cohere.js";
import { DATABRICKS_PARTICIPANTS } from "./participants/databricks.js";
import { DEEPSEEK_PARTICIPANTS } from "./participants/deepseek.js";
import { GEMINI_PARTICIPANTS } from "./participants/gemini.js";
import { GPT_OSS_PARTICIPANTS } from "./participants/gptoss.js";
import { GROK_PARTICIPANTS } from "./participants/grok.js";
import { HUGGINGFACE_PARTICIPANTS } from "./participants/huggingface.js";
import { IBM_PARTICIPANTS } from "./participants/ibm.js";
import { INCEPTION_PARTICIPANTS } from "./participants/inception.js";
import { INCLUSIONAI_PARTICIPANTS } from "./participants/inclusionai.js";
import { INFLECTION_PARTICIPANTS } from "./participants/inflection.js";
import { KIMI_PARTICIPANTS } from "./participants/kimi.js";
import { LIQUID_PARTICIPANTS } from "./participants/liquid.js";
import { LLAMA_PARTICIPANTS } from "./participants/llama.js";
import { MEITUAN_PARTICIPANTS } from "./participants/meituan.js";
import { META_MUSE_PARTICIPANTS } from "./participants/metamuse.js";
import { MICROSOFT_PARTICIPANTS } from "./participants/microsoft.js";
import { MINIMAX_PARTICIPANTS } from "./participants/minimax.js";
import { MISTRAL_PARTICIPANTS } from "./participants/mistral.js";
import { NEXAGI_PARTICIPANTS } from "./participants/nexagi.js";
import { NOUS_PARTICIPANTS } from "./participants/nous.js";
import { NVIDIA_PARTICIPANTS } from "./participants/nvidia.js";
import { OPENAI_PARTICIPANTS } from "./participants/openai.js";
import { PERPLEXITY_PARTICIPANTS } from "./participants/perplexity.js";
import { PHIND_PARTICIPANTS } from "./participants/phind.js";
import { POOLSIDE_PARTICIPANTS } from "./participants/poolside.js";
import { PRIME_INTELLECT_PARTICIPANTS } from "./participants/primeintellect.js";
import { PRISMML_PARTICIPANTS } from "./participants/prismml.js";
import { QWEN_PARTICIPANTS } from "./participants/qwen.js";
import { SAKANA_PARTICIPANTS } from "./participants/sakana.js";
import { SNOWFLAKE_PARTICIPANTS } from "./participants/snowflake.js";
import { STEPFUN_PARTICIPANTS } from "./participants/stepfun.js";
import { SUBQUADRATIC_PARTICIPANTS } from "./participants/subquadratic.js";
import { TENCENT_PARTICIPANTS } from "./participants/tencent.js";
import { THINKING_MACHINES_PARTICIPANTS } from "./participants/thinkingmachines.js";
import { UNBIASED_PARTICIPANTS } from "./participants/unbiased.js";
import { UPSTAGE_PARTICIPANTS } from "./participants/upstage.js";
import { WRITER_PARTICIPANTS } from "./participants/writer.js";
import { XIAOMI_PARTICIPANTS } from "./participants/xiaomi.js";
import { ZAI_PARTICIPANTS } from "./participants/zai.js";
import { REFLECTION_PARTICIPANTS } from "./participants/reflection.js";
import { KT_PARTICIPANTS } from "./participants/kt.js";
import { MOTIF_PARTICIPANTS } from "./participants/motif.js";
import { RICURSIVE_PARTICIPANTS } from "./participants/ricursive.js";
import { PARTICIPANT_ORDER } from "./participants/order.js";

/**
 * All AI participants with unique emojis per model, one file per provider
 * in participants/ (named like the provider files in ai-chat-core).
 *
 * Emoji themes by provider:
 *   Anthropic    - Music/performing arts (model names are musical forms)
 *   OpenAI       - Space/cosmos
 *   xAI/Grok     - Gaming/arcade (playful brand personality)
 *   Google       - Gems/crystals ("Gemini" = precious)
 *   Cohere       - Naval/seafaring ("Command" naming)
 *   Mistral AI   - Wind/weather ("Mistral" is a cold wind)
 *   DeepSeek     - Deep ocean creatures
 *   Moonshot AI  - Moon phases
 *   Qwen         - East Asian culture
 *   Z.ai         - Tools/engineering
 *   Meta         - Mountain animals (llama habitat)
 *   Amazon       - Rainforest
 *   NVIDIA       - Green (brand color)
 *   Baidu        - Bears (logo mascot)
 *   ByteDance    - Seeds/plants ("Seed" product)
 *   Hugging Face - Warmth/hugs
 *   Perplexity   - Sonar/signal
 *   Nous Research - Greek/wisdom ("Nous" = mind)
 *   Microsoft AI - Magic/wizards
 *   Inception    - Quicksilver ("Mercury")
 *   Sakana AI    - Fish ("sakana" is Japanese for fish)
 *   PrismML      - Miniature plants ("Bonsai")
 *   Unbiased     - Balance ("Pareto" = the efficient tradeoff)
 *   Nex AGI      - Targets/aim (goal-to-outcome agents)
 *   InclusionAI  - Bells ("ling" is Chinese for bell)
 *   Liquid AI    - Water ("Liquid")
 *   Thinking Machines - Thought
 *   Tencent      - Penguins (QQ mascot)
 *   Meituan      - Kangaroos (brand mascot)
 *   Upstage      - Sun ("Solar")
 *   IBM          - Stone ("Granite")
 *   Writer       - Pens
 *   Poolside     - Lagoons ("Laguna")
 *   Prime Intellect - Numbers ("Prime")
 *   Subquadratic - Geometry
 *   Reflection AI - Mirrors ("Reflection")
 *   KT - Trust ("mideum" is Korean for trust)
 *   Motif Technologies - Patterns ("Motif")
 *   Ricursive - Spirals (recursion)
 */

/** Each provider's participants, in the registry's provider order. */
export const PARTICIPANTS_BY_PROVIDER: Record<string, AiParticipant[]> = {
  COHERE: COHERE_PARTICIPANTS,
  ZAI: ZAI_PARTICIPANTS,
  GROK: GROK_PARTICIPANTS,
  GEMINI: GEMINI_PARTICIPANTS,
  MISTRAL: MISTRAL_PARTICIPANTS,
  OPENAI: OPENAI_PARTICIPANTS,
  ANTHROPIC: ANTHROPIC_PARTICIPANTS,
  DEEPSEEK: DEEPSEEK_PARTICIPANTS,
  QWEN: QWEN_PARTICIPANTS,
  KIMI: KIMI_PARTICIPANTS,
  LLAMA: LLAMA_PARTICIPANTS,
  AMAZON: AMAZON_PARTICIPANTS,
  NVIDIA: NVIDIA_PARTICIPANTS,
  XIAOMI: XIAOMI_PARTICIPANTS,
  MINIMAX: MINIMAX_PARTICIPANTS,
  BAIDU: BAIDU_PARTICIPANTS,
  BYTEDANCE: BYTEDANCE_PARTICIPANTS,
  HUGGINGFACE: HUGGINGFACE_PARTICIPANTS,
  PERPLEXITY: PERPLEXITY_PARTICIPANTS,
  ARCEE: ARCEE_PARTICIPANTS,
  STEPFUN: STEPFUN_PARTICIPANTS,
  INFLECTION: INFLECTION_PARTICIPANTS,
  ZEROONEAI: ZEROONEAI_PARTICIPANTS,
  DATABRICKS: DATABRICKS_PARTICIPANTS,
  NOUS: NOUS_PARTICIPANTS,
  PHIND: PHIND_PARTICIPANTS,
  MICROSOFT: MICROSOFT_PARTICIPANTS,
  SNOWFLAKE: SNOWFLAKE_PARTICIPANTS,
  INCEPTION: INCEPTION_PARTICIPANTS,
  SAKANA: SAKANA_PARTICIPANTS,
  META_MUSE: META_MUSE_PARTICIPANTS,
  PRISMML: PRISMML_PARTICIPANTS,
  UNBIASED: UNBIASED_PARTICIPANTS,
  NEXAGI: NEXAGI_PARTICIPANTS,
  INCLUSIONAI: INCLUSIONAI_PARTICIPANTS,
  LIQUID: LIQUID_PARTICIPANTS,
  THINKING_MACHINES: THINKING_MACHINES_PARTICIPANTS,
  TENCENT: TENCENT_PARTICIPANTS,
  MEITUAN: MEITUAN_PARTICIPANTS,
  UPSTAGE: UPSTAGE_PARTICIPANTS,
  IBM: IBM_PARTICIPANTS,
  WRITER: WRITER_PARTICIPANTS,
  POOLSIDE: POOLSIDE_PARTICIPANTS,
  PRIME_INTELLECT: PRIME_INTELLECT_PARTICIPANTS,
  SUBQUADRATIC: SUBQUADRATIC_PARTICIPANTS,
  GPT_OSS: GPT_OSS_PARTICIPANTS,
  REFLECTION: REFLECTION_PARTICIPANTS,
  KT: KT_PARTICIPANTS,
  MOTIF: MOTIF_PARTICIPANTS,
  RICURSIVE: RICURSIVE_PARTICIPANTS,
};

const rankOf = new Map(PARTICIPANT_ORDER.map((id, index) => [id, index]));
const rank = (participant: AiParticipant): number =>
  rankOf.get(participant.id) ?? PARTICIPANT_ORDER.length;

// sort is stable, so unlisted participants keep their provider order
export const DEFAULT_AI_PARTICIPANTS: AiParticipant[] = Object.values(
  PARTICIPANTS_BY_PROVIDER,
)
  .flat()
  .sort((first, second) => rank(first) - rank(second));

/**
 * Get participant by ID
 */
export const getParticipantById = (id: string): AiParticipant | undefined =>
  DEFAULT_AI_PARTICIPANTS.find((p) => p.id === id);

/**
 * Get participant by alias
 */
export const getParticipantByAlias = (
  alias: string,
): AiParticipant | undefined =>
  DEFAULT_AI_PARTICIPANTS.find(
    (p) => p.alias.toLowerCase() === alias.toLowerCase(),
  );

/**
 * Get all active participants
 */
export const getActiveParticipants = (): AiParticipant[] =>
  DEFAULT_AI_PARTICIPANTS.filter((p) => p.status === "active");
