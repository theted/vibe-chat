/**
 * The provider registry: every provider config, keyed by provider key.
 *
 * This is the one list of providers. The service factory, the per-provider
 * default models and the server's API-key lookup all derive from it, so a
 * new provider is added here (and in its own file) and nowhere else.
 */

import { ANTHROPIC } from "./providers/anthropic.js";
import { OPENAI } from "./providers/openai.js";
import { COHERE } from "./providers/cohere.js";
import { ZAI } from "./providers/zai.js";
import { GROK } from "./providers/grok.js";
import { GEMINI } from "./providers/gemini.js";
import { MISTRAL } from "./providers/mistral.js";
import { DEEPSEEK } from "./providers/deepseek.js";
import { QWEN } from "./providers/qwen.js";
import { KIMI } from "./providers/kimi.js";
import { LLAMA } from "./providers/llama.js";
import { AMAZON } from "./providers/amazon.js";
import { NVIDIA } from "./providers/nvidia.js";
import { XIAOMI } from "./providers/xiaomi.js";
import { MINIMAX } from "./providers/minimax.js";
import { BAIDU } from "./providers/baidu.js";
import { BYTEDANCE } from "./providers/bytedance.js";
import { HUGGINGFACE } from "./providers/huggingface.js";
import { PERPLEXITY } from "./providers/perplexity.js";
import { ARCEE } from "./providers/arcee.js";
import { STEPFUN } from "./providers/stepfun.js";
import { INFLECTION } from "./providers/inflection.js";
import { ZEROONEAI } from "./providers/01ai.js";
import { DATABRICKS } from "./providers/databricks.js";
import { NOUS } from "./providers/nous.js";
import { PHIND } from "./providers/phind.js";
import { MICROSOFT } from "./providers/microsoft.js";
import { SNOWFLAKE } from "./providers/snowflake.js";
import { INCEPTION } from "./providers/inception.js";
import { SAKANA } from "./providers/sakana.js";
import { META_MUSE } from "./providers/metamuse.js";
import { PRISMML } from "./providers/prismml.js";
import { UNBIASED } from "./providers/unbiased.js";
import { NEXAGI } from "./providers/nexagi.js";
import { INCLUSIONAI } from "./providers/inclusionai.js";
import { LIQUID } from "./providers/liquid.js";
import { THINKING_MACHINES } from "./providers/thinkingmachines.js";
import { TENCENT } from "./providers/tencent.js";
import { MEITUAN } from "./providers/meituan.js";
import { UPSTAGE } from "./providers/upstage.js";
import { IBM } from "./providers/ibm.js";
import { WRITER } from "./providers/writer.js";
import { POOLSIDE } from "./providers/poolside.js";
import { GPT_OSS } from "./providers/gptoss.js";
import { PRIME_INTELLECT } from "./providers/primeintellect.js";
import { SUBQUADRATIC } from "./providers/subquadratic.js";
import { REFLECTION } from "./providers/reflection.js";
import { KT } from "./providers/kt.js";
import { MOTIF } from "./providers/motif.js";
import { RICURSIVE } from "./providers/ricursive.js";

export const AI_PROVIDERS = {
  COHERE,
  ZAI,
  GROK,
  GEMINI,
  MISTRAL,
  OPENAI,
  ANTHROPIC,
  DEEPSEEK,
  QWEN,
  KIMI,
  LLAMA,
  AMAZON,
  NVIDIA,
  XIAOMI,
  MINIMAX,
  BAIDU,
  BYTEDANCE,
  HUGGINGFACE,
  PERPLEXITY,
  ARCEE,
  STEPFUN,
  INFLECTION,
  ZEROONEAI,
  DATABRICKS,
  NOUS,
  PHIND,
  MICROSOFT,
  SNOWFLAKE,
  INCEPTION,
  SAKANA,
  META_MUSE,
  PRISMML,
  UNBIASED,
  NEXAGI,
  INCLUSIONAI,
  LIQUID,
  THINKING_MACHINES,
  TENCENT,
  MEITUAN,
  UPSTAGE,
  IBM,
  WRITER,
  POOLSIDE,
  PRIME_INTELLECT,
  SUBQUADRATIC,
  GPT_OSS,
  REFLECTION,
  KT,
  MOTIF,
  RICURSIVE,
} as const;

export type ProviderKey = keyof typeof AI_PROVIDERS;
