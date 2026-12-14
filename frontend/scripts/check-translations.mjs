import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const languages = ['en', 'es', 'ca', 'de', 'fr', 'it', 'nl'];
const scopes = ['', 'navigation', 'validation'];
const root = resolve('src/assets/i18n');
const dependencyRoot = resolve('node_modules/@biit-solutions/wizardry-theme/assets/i18n');
const errors = [];

function flatten(value, prefix = '', result = {}) {
  for (const [key, entry] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
      flatten(entry, path, result);
    } else {
      result[path] = entry;
    }
  }
  return result;
}

function matches(text, expression) {
  return [...text.matchAll(expression)].map(match => match[0]).sort();
}

const catalogsToCheck = [
  ...scopes.map(scope => ({root, scope, label: scope || 'root'})),
  ...['utils', 'login-welcome'].map(scope => ({root: dependencyRoot, scope, label: `wizardry-theme/${scope}`}))
];

for (const {root: catalogRoot, scope, label: scopeLabel} of catalogsToCheck) {
  const catalogs = {};
  for (const language of languages) {
    const path = resolve(catalogRoot, scope, `${language}.json`);
    try {
      catalogs[language] = flatten(JSON.parse(readFileSync(path, 'utf8')));
    } catch (error) {
      errors.push(`${path}: ${error.message}`);
    }
  }
  const reference = catalogs.en;
  if (!reference) continue;

  for (const language of languages) {
    const catalog = catalogs[language];
    if (!catalog) continue;
    for (const key of Object.keys(catalog)) {
      if (!(key in reference)) errors.push(`${scopeLabel}/${language}: extra key ${key}`);
    }
    for (const [key, source] of Object.entries(reference)) {
      const target = catalog[key];
      const label = `${scopeLabel}/${language}: ${key}`;
      if (typeof source !== 'string' || typeof target !== 'string' || !target.trim()) {
        errors.push(`${label}: missing, empty or non-string translation`);
        continue;
      }
      const parameters = text => matches(text, /{{\s*[^{}]+?\s*}}/g)
        .map(parameter => parameter.replace(/\s+/g, ''));
      const tags = text => matches(text, /<\/?[a-zA-Z][\w-]*\b[^>]*>/g);
      if (JSON.stringify(parameters(source)) !== JSON.stringify(parameters(target))) {
        errors.push(`${label}: interpolation parameters differ`);
      }
      if (JSON.stringify(tags(source)) !== JSON.stringify(tags(target))) {
        errors.push(`${label}: HTML tags differ`);
      }
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Translation catalogs verified: ${catalogsToCheck.length} scopes, ${languages.length} languages.`);
}
