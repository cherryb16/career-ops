#!/usr/bin/env node
// Move expired URLs from Pending to Processed in data/pipeline.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PIPELINE = resolve(ROOT, 'data', 'pipeline.md');
const EXPIRED_FILE = '/tmp/liveness-output.log';

const expiredUrls = new Set();
const expiredLog = readFileSync(EXPIRED_FILE, 'utf8');
for (const line of expiredLog.split('\n')) {
  if (line.startsWith('❌')) {
    // Extract URL after the status marker
    const match = line.match(/❌\s+expired\s+(?:\(api\)\s+)?\s*(\S+)/);
    if (match) expiredUrls.add(match[1]);
  }
}

if (expiredUrls.size === 0) {
  console.log('No expired URLs to move');
  process.exit(0);
}

const text = readFileSync(PIPELINE, 'utf8');
const lines = text.split('\n');
const output = [];
const movedLines = [];
let inPending = false;

for (const line of lines) {
  const heading = line.match(/^##\s+(.+?)\s*$/);
  if (heading) {
    inPending = /^pending$/i.test(heading[1]);
    output.push(line);
    continue;
  }

  if (inPending) {
    const item = line.match(/^\s*-\s*\[ \]\s+(.+?)\s*$/);
    if (item) {
      const url = item[1].split('|')[0].trim();
      if (expiredUrls.has(url)) {
        movedLines.push(`- [x] ~~${item[1].trim()}~~ — posting expired (scheduled liveness sweep)`);
        continue;
      }
    }
  }
  output.push(line);
}

if (movedLines.length > 0) {
  const processedIndex = output.findIndex((line) => /^##\s+(processed|procesadas)\s*$/i.test(line));
  if (processedIndex >= 0) output.splice(processedIndex + 1, 0, ...movedLines);
  else output.push('', '## Processed', ...movedLines);
}

writeFileSync(PIPELINE, output.join('\n'));
console.log(`Moved ${movedLines.length} expired entries to Processed`);
