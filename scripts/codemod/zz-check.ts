import { execFileSync } from 'node:child_process';
import { loadMoves } from './moves';

const moves = loadMoves('scripts/package-moves.json');
const names = Object.keys(moves).map((n) => n.replace('@vp/', ''));
const re = new RegExp(`@vp/(${names.join('|')})(?![\\w-])`);
const files = execFileSync('git', ['diff', 'HEAD', '--name-only', '-z']).toString().split('\0').filter(Boolean);
const foreign: string[] = [];
for (const file of files) {
  let before: string;
  try { before = execFileSync('git', ['show', `HEAD:${file}`], { maxBuffer: 1 << 28 }).toString(); } catch { foreign.push(`${file} (new)`); continue; }
  if (!re.test(before) && !/packages\/(universal|client|server)\//.test(before)) foreign.push(file);
}
console.log(foreign.join('\n'));
