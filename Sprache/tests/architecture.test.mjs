import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Análisis estático de la app sin dependencias externas: capas, ciclos e imports sin usar.
 * Capas (de abajo arriba): theme/data → services → context → components → screens → App.
 */
const root = fileURLToPath(new URL('..', import.meta.url));
const LAYERS = ['data', 'services', 'context', 'components', 'screens'];
const files = (directory) => readdirSync(join(root, directory)).flatMap((name) => {
  const path = join(directory, name);
  return statSync(join(root, path)).isDirectory() ? files(path) : /\.js$/.test(name) ? [path] : [];
});
const sources = [...LAYERS.flatMap(files), 'App.js', 'theme.js'];

function parseImports(path) {
  const source = readFileSync(join(root, path), 'utf8');
  const code = source.replace(/\/\/[^\n]*/g, '');
  return [...code.matchAll(/^import\s+(?:([\s\S]*?)\s+from\s+)?['"]([^'"]+)['"];?/gm)].map(([, clause, target]) => {
    const names = [];
    if (clause) {
      const named = clause.match(/\{([\s\S]*)\}/);
      if (named) {
        named[1].split(',').map((part) => part.trim().split(/\s+as\s+/).pop()).filter(Boolean).forEach((name) => names.push(name));
      }
      const rest = clause.replace(/\{[\s\S]*\}/, '').replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean);
      rest.forEach((token, index) => {
        if (token === '*' || token === 'as') return;
        if (rest[index - 1] === 'as' || !rest.includes('as')) names.push(token);
      });
    }
    let resolved = null;
    if (target.startsWith('.')) {
      const base = resolve(root, dirname(path), target);
      const found = [base, `${base}.js`, join(base, 'index.js')].find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
      resolved = found ? relative(root, found) : `NO EXISTE: ${target}`;
    }
    return { names, target, resolved, source };
  });
}

const graph = new Map(sources.map((path) => [path, parseImports(path)]));
// La navegación compone pantallas: es la raíz de composición, por encima de ellas.
const layerOf = (path) => (path.startsWith('components/navigation/') ? LAYERS.length : LAYERS.findIndex((layer) => path.startsWith(`${layer}/`)));

test('todos los imports locales apuntan a archivos que existen', () => {
  const broken = [...graph].flatMap(([path, imports]) => imports
    .filter((item) => item.resolved?.startsWith('NO EXISTE'))
    .map((item) => `${path} → ${item.target}`));
  assert.deepEqual(broken, []);
});

test('las capas solo dependen de las inferiores (RNF-069–075)', () => {
  const violations = [...graph].flatMap(([path, imports]) => imports
    .filter((item) => item.resolved && layerOf(path) >= 0 && layerOf(item.resolved) > layerOf(path))
    .map((item) => `${path} (${LAYERS[layerOf(path)]}) importa ${item.resolved} (${LAYERS[layerOf(item.resolved)]})`));
  assert.deepEqual(violations, []);
});

test('la lógica de negocio no depende de React ni de la interfaz', () => {
  // Estos módulos se prueban sin arrancar la app; solo los adaptadores de plataforma pueden importar Expo/React Native.
  const platformAdapters = new Set(['authService', 'germanVoiceService', 'hapticFeedback']);
  const impure = files('services')
    .filter((path) => !platformAdapters.has(path.split('/').pop().replace(/\.js$/, '')))
    .flatMap((path) => graph.get(path).filter((item) => !item.resolved).map((item) => `${path} importa ${item.target}`));
  assert.deepEqual(impure, []);
});

test('no hay dependencias circulares entre módulos (RNF-076)', () => {
  const cycles = [];
  const state = new Map();
  const visit = (path, trail) => {
    if (state.get(path) === 'done') return;
    if (state.get(path) === 'visiting') {
      cycles.push([...trail.slice(trail.indexOf(path)), path].join(' → '));
      return;
    }
    state.set(path, 'visiting');
    (graph.get(path) || [])
      .filter((item) => item.resolved && graph.has(item.resolved))
      .forEach((item) => visit(item.resolved, [...trail, path]));
    state.set(path, 'done');
  };
  sources.forEach((path) => visit(path, []));
  assert.deepEqual(cycles, []);
});

test('no quedan imports sin usar (RNF-076)', () => {
  const unused = [...graph].flatMap(([path, imports]) => imports.flatMap((item) => {
    const body = item.source.replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?/gm, '');
    return item.names
      .filter((name) => name !== 'React' && !new RegExp(`(^|[^\\w$.]|\\.\\.\\.)${name}\\b`).test(body))
      .map((name) => `${path}: ${name} (de ${item.target})`);
  }));
  assert.deepEqual(unused, []);
});

test('el código sigue las convenciones de nombres y formato del proyecto (RNF-077–079)', () => {
  const problems = [];
  sources.forEach((path) => {
    const name = path.split('/').pop().replace(/\.js$/, '');
    const source = readFileSync(join(root, path), 'utf8');
    if (/^(components|screens)\//.test(path)) {
      if (!/^[A-Z][A-Za-z0-9]*$/.test(name)) problems.push(`${path}: los componentes van en PascalCase`);
      if (source.trim() && !/export default function [A-Z]/.test(source)) problems.push(`${path}: falta el componente por defecto`);
    }
    if (/^(services|context)\//.test(path) && !/^[a-zA-Z][A-Za-z0-9]*$/.test(name)) problems.push(`${path}: nombre de módulo no válido`);
    // Los validadores de data/ son scripts de consola (npm run validate:activities).
    if (/^data\/validate/.test(path)) return;
    source.split('\n').forEach((line, index) => {
      if (/\bdebugger\b|console\.log\(/.test(line)) problems.push(`${path}:${index + 1}: depuración olvidada`);
    });
  });
  assert.deepEqual(problems, []);
});
