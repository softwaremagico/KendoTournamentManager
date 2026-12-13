#!/usr/bin/env node
/*
 * Validates the translation catalogues used by the frontend.
 *
 * The application loads ./assets/i18n/<lang>.json, so the root folder is the
 * source of truth for the supported locales. The navigation and validation
 * scopes belong to the application as well. The wizardry-theme folder is
 * generated from node_modules during the build, so it is not reviewed here.
 *
 * Fails when a supported locale misses a key, has extra keys, has an empty
 * value or loses a {{placeholder}} that exists in the English catalogue.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const LOCALES = ['es', 'en', 'ca', 'de', 'fr', 'it', 'nl'];
const REFERENCE_LOCALE = 'en';
const I18N_DIRECTORY = path.resolve(__dirname, '..', 'src', 'assets', 'i18n');
const GENERATED_DIRECTORIES = new Set(['wizardry-theme']);
const PLACEHOLDER = /\{\{\s*[^}]+?\s*\}\}/g;

let errors = 0;
let warnings = 0;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    errors += 1;
    console.error(`ERROR  ${path.relative(I18N_DIRECTORY, file)}: ${error.message}`);
    return null;
  }
}

function flatten(value, prefix = '', result = new Map()) {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, result);
    }
  } else {
    result.set(prefix, value);
  }
  return result;
}

function placeholders(value) {
  return new Set(String(value).match(PLACEHOLDER) || []);
}

function missingPlaceholders(reference, translation) {
  const expected = placeholders(reference);
  const actual = placeholders(translation);
  return [...expected].filter(placeholder => !actual.has(placeholder));
}

function checkCatalogue(directory, strict) {
  const referenceFile = path.join(directory, REFERENCE_LOCALE + '.json');
  if (!fs.existsSync(referenceFile)) {
    warnings += 1;
    console.warn(`WARN   ${path.relative(I18N_DIRECTORY, directory)}: no ${REFERENCE_LOCALE}.json reference file`);
    return;
  }
  const reference = flatten(readJson(referenceFile));
  for (const locale of LOCALES) {
    const file = path.join(directory, locale + '.json');
    const relative = path.relative(I18N_DIRECTORY, file);
    if (!fs.existsSync(file)) {
      if (strict) {
        errors += 1;
        console.error(`ERROR  ${relative}: missing locale file`);
      } else {
        warnings += 1;
        console.warn(`WARN   ${relative}: missing locale file (falls back to the library default)`);
      }
      continue;
    }
    const translation = flatten(readJson(file));
    for (const [key, value] of reference) {
      if (!translation.has(key)) {
        errors += 1;
        console.error(`ERROR  ${relative}: missing key '${key}'`);
        continue;
      }
      const translated = translation.get(key);
      if (translated === null || String(translated).trim() === '') {
        errors += 1;
        console.error(`ERROR  ${relative}: empty value for '${key}'`);
        continue;
      }
      const lost = missingPlaceholders(value, translated);
      if (lost.length > 0) {
        errors += 1;
        console.error(`ERROR  ${relative}: '${key}' is missing placeholder(s) ${lost.join(', ')}`);
      }
    }
    for (const key of translation.keys()) {
      if (!reference.has(key)) {
        errors += 1;
        console.error(`ERROR  ${relative}: orphan key '${key}'`);
      }
    }
  }
}

function localeDirectories(root) {
  const directories = [root];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory() && !GENERATED_DIRECTORIES.has(entry.name)) {
      const child = path.join(root, entry.name);
      if (fs.existsSync(path.join(child, REFERENCE_LOCALE + '.json'))) {
        directories.push(child);
        directories.push(...localeDirectories(child).slice(1));
      }
    }
  }
  return directories;
}

const rootDirectories = localeDirectories(I18N_DIRECTORY);
checkCatalogue(I18N_DIRECTORY, true);
for (const directory of rootDirectories.slice(1)) {
  checkCatalogue(directory, false);
}

if (errors > 0) {
  console.error(`\ni18n check failed: ${errors} error(s), ${warnings} warning(s).`);
  process.exit(1);
}
console.log(`i18n check passed: ${LOCALES.length} locales, 0 errors, ${warnings} warning(s).`);
