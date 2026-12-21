/**
 * @name keys.ts
 * @description Credential sanity rules for the model providers Hola ships with.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

/**
 * Credential sanity rules for the model providers Hola ships with.
 *
 * A key entered under the wrong provider is the single most common "the model
 * is broken" report, and the failure mode is opaque: the vendor answers `401`
 * with an English sentence naming only the last four characters of the key.
 * These rules let the Host say *why* before the next turn burns a request.
 *
 * The rules are deliberately prefix-based. Key formats are vendor contracts
 * (DeepSeek keys start with `sk-`, Anthropic keys with `sk-ant-`, OpenRouter
 * keys with `sk-or-v1-`), so a foreign prefix is a reliable signal that the
 * value belongs to a different service rather than to a rotating format.
 */

/** One credential reference and the provider that consumes it. */
export interface CredentialRule {
  /** Environment-style reference the provider resolves per request. */
  readonly ref: string
  /** Human-readable provider name used in diagnostics. */
  readonly provider: string
  /** Prefixes this provider accepts. */
  readonly accepted: readonly string[]
  /** Prefixes owned by a different service, with the provider that owns them. */
  readonly foreign: readonly ForeignPrefix[]
}

/** A prefix and the service it belongs to. */
export interface ForeignPrefix {
  readonly prefix: string
  readonly provider: string
  readonly hint: string
}

/** Provider routes shipped by the Colax profile. */
export const CREDENTIAL_RULES: readonly CredentialRule[] = [
  {
    ref: 'DEEPSEEK_API_KEY',
    provider: 'DeepSeek 官方',
    accepted: ['sk-'],
    foreign: [
      {
        prefix: 'sk-or-v1-',
        provider: 'OpenRouter',
        hint: 'baseURL 改成 https://openrouter.ai/api/v1，模型名用带厂商前缀的 id（如 deepseek/deepseek-chat）',
      },
      {
        prefix: 'sk-ant-',
        provider: 'Anthropic',
        hint: '把它填到 Anthropic 服务商，而不是 DeepSeek 官方',
      },
      {
        prefix: 'sk-proj-',
        provider: 'OpenAI',
        hint: '把它填到 OpenAI 服务商，而不是 DeepSeek 官方',
      },
    ],
  },
  {
    ref: 'OPENAI_API_KEY',
    provider: 'OpenAI',
    accepted: ['sk-'],
    foreign: [
      {
        prefix: 'sk-or-v1-',
        provider: 'OpenRouter',
        hint: 'baseURL 改成 https://openrouter.ai/api/v1，模型名用 openai/… 这类带厂商前缀的 id',
      },
      {
        prefix: 'sk-ant-',
        provider: 'Anthropic',
        hint: '把它填到 Anthropic 服务商',
      },
    ],
  },
  {
    ref: 'ANTHROPIC_API_KEY',
    provider: 'Anthropic',
    accepted: ['sk-ant-'],
    foreign: [
      {
        prefix: 'sk-or-v1-',
        provider: 'OpenRouter',
        hint: 'baseURL 改成 https://openrouter.ai/api/v1，模型名用 anthropic/… 这类带厂商前缀的 id',
      },
      {
        prefix: 'sk-proj-',
        provider: 'OpenAI',
        hint: '把它填到 OpenAI 服务商',
      },
    ],
  },
]

/** One problem found in a configured credential. */
export interface CredentialWarning {
  /** Reference whose value is suspect. */
  readonly ref: string
  /** Provider that consumes the reference. */
  readonly provider: string
  /** First characters of the stored value, enough to recognise the service. */
  readonly prefix: string
  /** Provider the value appears to belong to, when it is a known foreign format. */
  readonly looksLike?: string
  /** Chinese explanation ready for the browser. */
  readonly message: string
}

/**
 * Name the key family instead of echoing the secret. A family prefix
 * (`sk-or-v1-`, `sk-ant-`) is the part that identifies the service; the rest
 * must never leave the Host.
 * @param value - the configured key.
 * @param families - prefixes to match before falling back to four characters.
 * @returns a short, non-secret fragment ending in an ellipsis.
 */
function identify(value: string, families: readonly string[] = []): string {
  const family = families.find((prefix) => value.startsWith(prefix))
  return family !== undefined ? `${family}…` : `${value.slice(0, 4)}…`
}

/**
 * Check one value against its rule.
 * @param rule - the provider rule for the reference.
 * @param value - the resolved key, or empty when unset.
 * @returns a warning when the value clearly belongs to another provider or has
 * no recognisable shape; `undefined` when it looks consistent.
 */
export function inspectCredential(
  rule: CredentialRule,
  value: string,
): CredentialWarning | undefined {
  const trimmed = value.trim()
  if (trimmed === '') {
    return undefined
  }

  for (const foreign of rule.foreign) {
    if (!trimmed.startsWith(foreign.prefix)) {
      continue
    }
    return {
      ref: rule.ref,
      provider: rule.provider,
      prefix: identify(trimmed, [foreign.prefix]),
      looksLike: foreign.provider,
      message:
        `${rule.ref} 看起来是 ${foreign.provider} 的密钥（${foreign.prefix}…），` +
        `${rule.provider} 会以 401 拒绝它。请改用 ${foreign.provider}：${foreign.hint}；` +
        `或者把它换成 ${rule.provider} 自己的密钥。`,
    }
  }

  if (rule.accepted.some((prefix) => trimmed.startsWith(prefix))) {
    return undefined
  }

  return {
    ref: rule.ref,
    provider: rule.provider,
    prefix: identify(trimmed),
    message:
      `${rule.ref} 的前缀（${identify(trimmed)}）不是 ${rule.provider} 常见的密钥格式，` +
      `请求很可能被拒绝（401）。请确认密钥来自 ${rule.provider} 的控制台。`,
  }
}
