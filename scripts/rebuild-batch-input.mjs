#!/usr/bin/env node
// Rebuild batch/batch-input.tsv from current pending pipeline entries.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PIPELINE = resolve(ROOT, 'data', 'pipeline.md');
const OUTPUT = resolve(ROOT, 'batch', 'batch-input.tsv');

const text = readFileSync(PIPELINE, 'utf8');
const lines = text.split('\n');
const pending = [];
let inPending = false;

for (const line of lines) {
  const heading = line.match(/^##\s+(.+?)\s*$/);
  if (heading) {
    inPending = /^pending$/i.test(heading[1]);
    continue;
  }
  if (!inPending) continue;
  const item = line.match(/^\s*-\s*\[ \]\s+(.+?)\s*$/);
  if (!item) continue;
  const cells = item[1].split('|').map(s => s.trim());
  const url = cells[0];
  if (!url || url.startsWith('~~')) continue;
  // Skip already-evaluated entries (marked [x] with report links)
  if (/^\[x\]/.test(line)) continue;
  pending.push({
    url,
    company: cells[1] || '',
    title: cells[2] || '',
    location: cells[3] || '',
  });
}

const rows = ['id\turl\tsource\ttnotes'];
pending.forEach((p, i) => {
  const notes = [p.company, p.title, p.location].join(' | ');
  rows.push(`${i + 1}\t${p.url}\tscheduled-pipeline\t${notes}`);
});

writeFileSync(OUTPUT, rows.join('\n') + '\n');
console.log(`Rebuilt batch-input.tsv: ${pending.length} pending entries`);
