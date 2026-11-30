const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const excluded = new Set(['.git', 'node_modules', 'public', '.firebase']);
function sourceFiles(directory) {
  return fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return excluded.has(entry.name) ? [] : sourceFiles(file);
    return /\.(?:js|mjs|cjs|gs)$/.test(entry.name) ? [file] : [];
  });
}

const files = sourceFiles(root).sort();
let failures = 0;
for (const file of files) {
  // Browser modules have no package.json; parse them explicitly as ES modules.
  const args = /\.(?:js|mjs)$/.test(file) ? ['--input-type=module', '--check'] : ['--check'];
  const result = spawnSync(process.execPath, args, {
    input: fs.readFileSync(file, 'utf8'), encoding: 'utf8', cwd: root
  });
  if (result.error || result.status !== 0) {
    failures++;
    process.stderr.write(`Syntax failed: ${path.relative(root, file)}\n${result.error || result.stderr}`);
  }
}
if (failures) process.exit(1);
console.log(`Syntax OK: ${files.length} JavaScript / Apps Script files`);

const tests = files.filter(file => /\.test\.(?:cjs|mjs|js)$/.test(file));
if (!tests.length) throw new Error('No test files found');
const result = spawnSync(process.execPath, ['--test', ...tests], {cwd: root, stdio: 'inherit'});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
