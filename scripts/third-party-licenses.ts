import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Models the app downloads at run time. They are not npm packages, so the bundle can't list them itself. */
const MODELS = `Modelle, die die App zur Laufzeit lädt
--------------------------------------

IS-Net (isnet_fp16), Freistell-Modell aus @imgly/background-removal
  Quelle: IMG.LY (https://img.ly/), geladen von deren CDN
  Lizenz: AGPL-3.0, siehe die Lizenz von @imgly/background-removal unten

Marqo/marqo-fashionSigLIP, Erkennungsmodell für Art und Farbe
  Quelle: https://huggingface.co/Marqo/marqo-fashionSigLIP
  Lizenz: Apache-2.0 (https://www.apache.org/licenses/LICENSE-2.0)
`;

/**
 * Packages whose published build already contains other packages, so those never show up as modules of their own.
 * Their dependencies (and theirs, recursively) are listed too. Don't do this for every package: some, like
 * @huggingface/transformers, depend on Node-only packages (sharp, onnxruntime-node) that never reach the browser.
 */
const PREBUNDLED = ['@imgly/background-removal'];

/** License texts for packages that publish none, so the attribution the license asks for is still there. */
const MISSING_TEXT: Record<string, string> = {
  'onnxruntime-web': 'MIT License\n\nCopyright (c) Microsoft Corporation',
  'onnxruntime-common': 'MIT License\n\nCopyright (c) Microsoft Corporation',
};

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

/** Directory of dependency `name` as Node would resolve it from package `from`. */
function resolveDep(from: string, name: string, top: string): string | undefined {
  for (const dir of [join(from, 'node_modules', name), join(top, name)]) {
    if (existsSync(join(dir, 'package.json'))) return dir;
  }
  return undefined;
}

/** Add the dependencies of `root` to `roots`, recursively. */
function addDeps(root: string, roots: Set<string>, top: string) {
  const deps = Object.keys(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).dependencies ?? {});
  for (const dep of deps) {
    const dir = resolveDep(root, dep, top);
    if (dir && !roots.has(dir)) {
      roots.add(dir);
      addDeps(dir, roots, top);
    }
  }
}

/** Package root of a module id inside node_modules, e.g. …/node_modules/@scope/name. */
function packageRoot(id: string): string | undefined {
  const path = id.split('?')[0];
  const at = path.lastIndexOf('/node_modules/');
  if (at < 0) return undefined;
  const rest = path.slice(at + '/node_modules/'.length).split('/');
  const name = rest[0].startsWith('@') ? rest.slice(0, 2).join('/') : rest[0];
  return path.slice(0, at + '/node_modules/'.length) + name;
}

function licenseText(dir: string): string | undefined {
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  return file ? readFileSync(join(dir, file), 'utf8').trim() : undefined;
}

/**
 * Writes THIRD_PARTY_LICENSES.txt into the build: name, version and license text of every npm package
 * that ends up in the bundle, plus the models loaded at run time. Needed for the AGPL and for the
 * attribution clauses of MIT, Apache, BSD and OFL.
 */
export const thirdPartyLicenses = (): Plugin => ({
  name: 'third-party-licenses',
  apply: 'build',
  generateBundle() {
    const roots = new Set<string>();
    for (const id of this.getModuleIds()) {
      const root = packageRoot(id);
      if (root && existsSync(join(root, 'package.json'))) roots.add(root);
    }
    const top = join(process.cwd(), 'node_modules');
    for (const root of [...roots]) {
      const { name } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      if (PREBUNDLED.includes(name)) addDeps(root, roots, top);
    }
    const seen = new Set<string>();
    const entries: string[] = [];
    for (const root of [...roots].sort()) {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      const key = `${pkg.name}@${pkg.version}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const missing = MISSING_TEXT[pkg.name];
      const text = licenseText(root) ?? (missing && `${missing}\n\n${MIT}`);
      if (!text) this.warn(`${key}: keine Lizenzdatei gefunden, nur „${pkg.license}“ wird genannt.`);
      entries.push(`${key}\nLizenz: ${pkg.license ?? 'unbekannt'}\n\n${text ?? ''}`.trim());
    }
    const sep = `\n\n${'='.repeat(78)}\n\n`;
    const source = [
      'schraenk: Lizenzen von Drittsoftware',
      '====================================',
      '',
      'schraenk selbst steht unter der GNU Affero General Public License 3.0.',
      'Quellcode: https://github.com/gschwesig/schraenk',
      '',
      'Die App enthält die folgenden Pakete und lädt die folgenden Modelle.',
      '',
      MODELS,
    ].join('\n') + sep + entries.join(sep) + '\n';
    this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_LICENSES.txt', source });
  },
});
