// Adapt the Worker's two asset imports without modifying the Cloudflare entry point.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
registerHooks({
  load(url, context, next) {
    if (!/\.(wasm|ttf)$/.test(url)) return next(url, context);
    const bytes = 'readFileSync(new URL(import.meta.url))';
    const data = url.endsWith('.wasm') ? 'new WebAssembly.Module(' + bytes + ')' : bytes;
    return { shortCircuit:true, format:'module',
      source:"import {readFileSync} from 'node:fs'; export default " + data };
  }
});
export const worker = (await import('../src/worker.js')).default;
