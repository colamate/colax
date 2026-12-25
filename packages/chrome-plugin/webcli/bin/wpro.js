#!/usr/bin/env node
import { runtime } from '../src/config.js';
import { runCli, printError } from '../src/router.js';
import { printJson } from '../src/format.js';

try {
  await runCli(process.argv.slice(2));
} catch (err) {
  const message = err?.message || String(err);
  const code = err?.code || (err?.name === 'BrowserCommandError' ? 'BROWSER_ERROR' : 'ERROR');
  const hint = err?.hint || '';
  if (runtime.json) {
    printJson({ ok: false, error: message, code, ...(hint ? { hint } : {}) });
  } else {
    printError(err);
  }
  if (code === 'AUTH_REQUIRED') process.exitCode = 2;
  else if (code === 'ARGUMENT_ERROR' || code === 'USAGE_ERROR') process.exitCode = 64;
  else process.exitCode = 1;
}
