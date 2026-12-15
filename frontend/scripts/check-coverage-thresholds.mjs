import {readFileSync} from 'node:fs';
import {relative, resolve} from 'node:path';

// Thresholds previously enforced by karma.conf.js. Angular templates are reported
// as synthetic *_Template functions by V8 coverage, but were not instrumented by
// Karma, so they are excluded here to keep the comparison equivalent.
const GLOBAL_THRESHOLDS = {
  statements: 50,
  branches: 50,
  functions: 50,
  lines: 50
};
const PER_FILE_THRESHOLDS = {
  statements: 30,
  branches: 15,
  functions: 10,
  lines: 30
};

const reportPath = resolve(process.cwd(), 'coverage/frontend/coverage-final.json');
const coverage = JSON.parse(readFileSync(reportPath, 'utf8'));

const percent = (covered, total) => total === 0 ? 100 : (covered / total) * 100;

function summarize(fileCoverage) {
  const statements = Object.values(fileCoverage.s ?? {});
  const functions = Object.entries(fileCoverage.f ?? {}).filter(
    ([id]) => !/_Template$/.test(fileCoverage.fnMap?.[id]?.name ?? '')
  );
  const branches = Object.values(fileCoverage.b ?? {}).flat();
  const lines = Object.create(null);

  for (const [id, hits] of Object.entries(fileCoverage.s ?? {})) {
    const line = fileCoverage.statementMap?.[id]?.start?.line;
    if (line === undefined) {
      continue;
    }
    if (lines[line] === undefined || lines[line] < hits) {
      lines[line] = hits;
    }
  }

  const lineHits = Object.values(lines);

  return {
    statements: {covered: statements.filter(hits => hits > 0).length, total: statements.length},
    functions: {covered: functions.filter(([, hits]) => hits > 0).length, total: functions.length},
    branches: {covered: branches.filter(hits => hits > 0).length, total: branches.length},
    lines: {covered: lineHits.filter(hits => hits > 0).length, total: lineHits.length}
  };
}

const files = Object.entries(coverage)
  .filter(([file]) => file.split('?')[0].endsWith('.ts'))
  .map(([file, fileCoverage]) => [relative(process.cwd(), file), summarize(fileCoverage)]);

if (files.length === 0) {
  console.error('No TypeScript coverage entries found in ' + reportPath);
  process.exit(1);
}

const global = {};
for (const metrics of Object.keys(GLOBAL_THRESHOLDS)) {
  global[metrics] = files.reduce(
    (totals, [, summary]) => ({
      covered: totals.covered + summary[metrics].covered,
      total: totals.total + summary[metrics].total
    }),
    {covered: 0, total: 0}
  );
}

const failures = [];
function check(label, summary, thresholds) {
  for (const [metric, minimum] of Object.entries(thresholds)) {
    const value = percent(summary[metric].covered, summary[metric].total);
    if (value < minimum) {
      failures.push(`${label}: ${metric} ${value.toFixed(2)}% is below ${minimum}%`);
    }
  }
}

check('global', global, GLOBAL_THRESHOLDS);
for (const [file, summary] of files) {
  check(file, summary, PER_FILE_THRESHOLDS);
}

if (failures.length > 0) {
  console.error('Coverage thresholds not met:');
  console.error(failures.join('\n'));
  process.exit(1);
}

console.log(`Coverage thresholds met across ${files.length} TypeScript files.`);
