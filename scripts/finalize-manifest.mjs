// Writes dist/manifest.json. By default it adds the Subresource Integrity hash of the built
// bundle, so BBB refuses to run the plugin if the JS file on the server is changed.
//
// BBB loads the bundle without a `crossorigin` attribute, and browsers only check SRI on
// cross-origin scripts that use CORS. So the hash works when the files are served from the
// BBB server's own origin (the recommended setup). If you serve them from another origin
// (a CDN), build with PLUGIN_SRI=off, otherwise the plugin will not load.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const bundle = readFileSync(path.join(root, 'dist', manifest.javascriptEntrypointUrl));
const sri = String(process.env.PLUGIN_SRI || 'on').toLowerCase() !== 'off';

const out = { ...manifest };
if (sri) out.javascriptEntrypointIntegrity = `sha384-${createHash('sha384').update(bundle).digest('base64')}`;
writeFileSync(path.join(root, 'dist', 'manifest.json'), `${JSON.stringify(out, null, 2)}\n`);

const sha256 = createHash('sha256').update(bundle).digest('hex');
writeFileSync(path.join(root, 'dist', 'SHA256SUMS'), `${sha256}  ${manifest.javascriptEntrypointUrl}\n`);
console.log(sri
  ? `dist/manifest.json written with ${out.javascriptEntrypointIntegrity}`
  : 'dist/manifest.json written without SRI (PLUGIN_SRI=off)');
