#!/usr/bin/env node
// Reset non-terminal rows in batch/batch-state.tsv to pending so they can be retried.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STATE = resolve(ROOT, 'batch', 'batch-state.tsv');

const text = readFileSync(STATE, 'utf8');
const lines = text.split('\n');
const reset = lines.map((line, i) => {
  if (i === 0 || !line.trim()) return line;
  const cells = line.split('\t');
  if (cells.length < 9) return line;
  if (cells[2] === 'completed' || cells[2] === 'skipped') return line;
  return [cells[0], cells[1], 'pending', '-', '-', '-', '-', '-', '0'].join('\t');
});

writeFileSync(STATE, reset.join('\n'));
console.log('Reset non-terminal batch rows to pending');
