import { createRequire } from 'module';
import fs from 'fs';

const require = createRequire(import.meta.url);
const temml = require('temml');

const input = fs.readFileSync(0, 'utf8');
const items = JSON.parse(input);

let passed = 0;
let failed = 0;
const failures = [];

for (const item of items) {
  try {
    const mathml = temml.renderToString(item.latex, {
      displayMode: Boolean(item.displayMode),
      throwOnError: true,
      xml: true,
      annotate: true,
    });
    if (!mathml || !mathml.includes('<math')) {
      throw new Error('Temml produced empty or invalid MathML output');
    }
    passed += 1;
  } catch (err) {
    failed += 1;
    failures.push({
      id: item.id,
      latex: item.latex,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

const total = items.length;
const pass_rate = total > 0 ? Number(((passed / total) * 100).toFixed(2)) : 100.0;

console.log(JSON.stringify({
  total,
  passed,
  failed,
  pass_rate,
  failures,
}, null, 2));
