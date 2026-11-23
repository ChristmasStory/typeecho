import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type HistoryItem = {
  id: string;
  ts: number;
  text: string;
  raw: string;
  app: string;
  title: string;
  ms: number;
  mode: 'dictation' | 'command';
  inserted: boolean;
};

let file = '';
let cache: HistoryItem[] = [];
let max = 200;

export function initHistory(limit: number, dir: string) {
  max = limit;
  file = path.join(dir, 'history.json');
  try {
    cache = JSON.parse(fs.readFileSync(file, 'utf8')) as HistoryItem[];
  } catch {
    cache = [];
  }
}

export function listHistory(): HistoryItem[] {
  return cache;
}

export function addHistory(item: Omit<HistoryItem, 'id' | 'ts'>): HistoryItem {
  const full: HistoryItem = { ...item, id: crypto.randomUUID(), ts: Date.now() };
  cache.unshift(full);
  if (cache.length > max) cache.length = max;
  persist();
  return full;
}

export function clearHistory() {
  cache = [];
  persist();
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(cache, null, 2));
  } catch {
    /* ignore */
  }
}
