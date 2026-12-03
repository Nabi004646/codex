import {prepareWindow} from './seo-performance.mjs';
import {backlinkEvent} from './seo-backlinks.mjs';

let input = '';
for await (const chunk of process.stdin) input += chunk;

try {
  const record = JSON.parse(input);
  const operation = process.argv[2];
  if (operation !== 'performance' && operation !== 'backlink') {
    throw new Error('Usage: node scripts/seo-record.mjs performance|backlink');
  }
  const query = operation === 'performance' ? prepareWindow(record) : backlinkEvent(record);
  console.log(JSON.stringify(query));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
