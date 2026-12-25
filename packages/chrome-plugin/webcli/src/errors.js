export class CliError extends Error {
  constructor(message, code = 'CLI_ERROR', hint = '') {
    super(message);
    this.name = 'CliError';
    this.code = code;
    this.hint = hint;
  }
}

export class ArgumentError extends CliError {
  constructor(message, hint = '') {
    super(message, 'ARGUMENT_ERROR', hint);
    this.name = 'ArgumentError';
  }
}

export class UsageError extends CliError {
  constructor(message, hint = '') {
    super(message, 'USAGE_ERROR', hint);
    this.name = 'UsageError';
  }
}

export class AuthRequiredError extends CliError {
  constructor(site, message, hint = '') {
    super(message || `登录态缺失：${site} 需要先在浏览器中完成登录`, 'AUTH_REQUIRED', hint || `在浏览器中打开 ${site} 完成登录后重试（适配器标签页在 "WebCLI Adapter" 标签组中）`);
    this.name = 'AuthRequiredError';
    this.site = site;
  }
}

export class EmptyResultError extends CliError {
  constructor(command, message, hint = '') {
    super(message || `${command} 未返回任何结果`, 'EMPTY_RESULT', hint);
    this.name = 'EmptyResultError';
  }
}

export class CommandExecutionError extends CliError {
  constructor(message, hint = '') {
    super(message, 'COMMAND_FAILED', hint);
    this.name = 'CommandExecutionError';
  }
}

/** 来自 bridge / daemon 的命令错误 */
export class BrowserCommandError extends Error {
  constructor(message, code = '', hint = '') {
    super(message);
    this.name = 'BrowserCommandError';
    this.code = code || '';
    this.hint = hint || '';
  }
}

/** 浏览器层瞬时错误分类：决定是否重试以及重试等待 */
export function classifyBrowserError(err) {
  const msg = String(err?.message ?? err ?? '');
  if (/Inspected target navigated|Target closed|Execution context was destroyed|Navigation rejected/i.test(msg)) {
    return { kind: 'target-navigation', retryable: true, delayMs: 500 };
  }
  if (/attach failed|Debugger is not attached|chrome-extension:\/\//i.test(msg)) {
    return { kind: 'attach', retryable: true, delayMs: 600 };
  }
  if (/stale page identity|Page not found: .* stale/i.test(msg)) {
    return { kind: 'stale-page', retryable: false, delayMs: 0 };
  }
  if (/Cannot debug tab|not debuggable/i.test(msg)) {
    return { kind: 'not-debuggable', retryable: false, delayMs: 0 };
  }
  if (/Profile .* disconnected|Extension .*disconnected|No daemon|ECONNREFUSED|fetch failed/i.test(msg)) {
    return { kind: 'bridge-down', retryable: false, delayMs: 0 };
  }
  return { kind: 'unknown', retryable: false, delayMs: 0 };
}
