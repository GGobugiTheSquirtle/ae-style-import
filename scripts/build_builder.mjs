import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patchBuilder} from '../builder/install.js';

const input = process.argv[2];
if (!input) throw Error('사용법: node scripts/build_builder.mjs "빌더 원본.html"');
const output = fileURLToPath(new URL('../builder.html', import.meta.url));
if (resolve(input) === output) throw Error('원본 파일을 지정해 주세요.');
const original = await readFile(input, 'utf8');
// A saved artifact can contain a session-specific host script outside the builder.
const standalone = original.replace(/<script\b[^>]*\bsrc=["']https:\/\/[\w-]+\.frame\.claudeusercontent\.com\/[^"']+["'][^>]*>\s*<\/script>/gi, '');
const assets = new URL('../builder/', import.meta.url);
const sourceCredit = '<span class="sub">계산 공식·장비 데이터 출처';
const author = '<a href="https://claude.ai/artifact/YXiENF2bzzCn5SULWJpjTC" target="_blank" rel="noopener noreferrer">빌더 제작 · 이명진</a>';
if (!standalone.includes(sourceCredit) && !standalone.includes(author)) throw Error('빌더 상단의 출처 표기를 확인해 주세요.');
const credited = standalone.replace(sourceCredit, '<span class="sub">' + author + ' · 계산 공식·장비 데이터 출처');
const html = await patchBuilder(credited, (path, binary) =>
  readFile(new URL(path, assets), binary ? undefined : 'utf8'));
await writeFile(output, html);
