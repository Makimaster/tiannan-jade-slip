import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import handler from '../api/search.ts';
import { characters } from '../src/data/characters.ts';
import { artifacts } from '../src/data/artifacts.ts';
import { timelineEvents } from '../src/data/timeline.ts';
import { splitHighlightSegments } from '../src/utils/highlight.ts';
import { zh } from '../src/i18n/zh.ts';
import { en } from '../src/i18n/en.ts';

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(p, out);
    else out.push(p);
  }
  return out;
}

function verifyStaticData() {
  const charIds = new Set(characters.map((c) => c.id));
  const artIds = new Set(artifacts.map((a) => a.id));
  const errors = [];

  for (const c of characters) {
    if (c.imageUrl) {
      const fullPath = path.join('public', c.imageUrl);
      if (!fs.existsSync(fullPath)) {
        errors.push(`Missing character image: ${c.id} -> ${c.imageUrl}`);
      }
    }
    for (const r of c.relations) {
      if (!charIds.has(r.targetId)) {
        errors.push(`Broken character relation: ${c.id} -> ${r.targetId}`);
      }
    }
  }

  for (const a of artifacts) {
    if (a.ownerId && !charIds.has(a.ownerId)) {
      errors.push(`Broken artifact ownerId: ${a.id} -> ${a.ownerId}`);
    }
    if (!a.typeEn) {
      errors.push(`Missing artifact typeEn: ${a.id}`);
    }
  }

  for (const e of timelineEvents) {
    if (e.phase !== 'anime' && e.phase !== 'novel') {
      errors.push(`Invalid timeline phase: ${e.id} -> ${e.phase}`);
    }
    for (const cid of e.relatedCharacterIds) {
      if (!charIds.has(cid)) {
        errors.push(`Broken timeline relatedCharacterId: ${e.id} -> ${cid}`);
      }
    }
    for (const aid of e.relatedArtifactIds) {
      if (!artIds.has(aid)) {
        errors.push(`Broken timeline relatedArtifactId: ${e.id} -> ${aid}`);
      }
    }
  }

  if (errors.length > 0) {
    console.error('[verify] Static data integrity errors:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log(
    `[verify] Static data OK (${characters.length} characters, ${artifacts.length} artifacts, ${timelineEvents.length} timeline events)`
  );
}

function verifyNoOrphanPublicAssets() {
  const codeFiles = [
    ...walkFiles('src'),
    ...walkFiles('api'),
    ...walkFiles('scripts'),
    'index.html',
    'vercel.json',
  ].filter((f) => fs.existsSync(f));

  const codeBlob = codeFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const publicFiles = walkFiles('public');
  const orphans = [];

  for (const pf of publicFiles) {
    const relUrl = '/' + path.relative('public', pf).split(path.sep).join('/');
    const baseName = path.basename(pf);
    if (!codeBlob.includes(relUrl) && !codeBlob.includes(baseName)) {
      orphans.push(relUrl);
    }
  }

  if (orphans.length > 0) {
    console.error('[verify] Unreferenced public assets found:', orphans);
    process.exit(1);
  }
  console.log(`[verify] Public assets OK (${publicFiles.length} files, 0 unreferenced)`);
}

function verifyNoPrivateLeaks() {
  const filesToScan = [
    ...walkFiles('src'),
    ...walkFiles('api'),
    ...walkFiles('scripts').filter((f) => path.basename(f) !== 'verify.mjs'),
    ...walkFiles('.github'),
    'README.md',
    'CHANGELOG.md',
    '.gitignore',
    'package.json',
    'index.html',
    'vercel.json',
  ].filter((f) => fs.existsSync(f));

  const forbiddenRe =
    /(?:[A-Za-z]:\\|(?:^|[\s"'`(])\/(?:Users|home)\/[^/\s"'`]+\/|PythonWorkspace|fan-ren-library|cartoon_zimu|ebook_rag|subtitle_scraper|chroma_data|ghp_[A-Za-z0-9]{10,}|gho_[A-Za-z0-9]{10,}|SESSDATA)/i;

  const hits = [];
  for (const file of filesToScan) {
    const text = fs.readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (forbiddenRe.test(lines[i])) {
        hits.push(`${file}:${i + 1}`);
      }
    }
  }

  if (hits.length > 0) {
    console.error('[verify] Potential private path or secret leak detected:', hits);
    process.exit(1);
  }
  console.log(`[verify] Open-source hygiene OK (${filesToScan.length} files scanned, 0 leaks)`);
}

function verifyI18nIntegrity() {
  const zhKeys = new Set(Object.keys(zh));
  const enKeys = new Set(Object.keys(en));
  const missingInEn = [...zhKeys].filter((k) => !enKeys.has(k));
  const missingInZh = [...enKeys].filter((k) => !zhKeys.has(k));
  if (missingInEn.length > 0 || missingInZh.length > 0) {
    console.error('[verify] i18n key mismatch:', { missingInEn, missingInZh });
    process.exit(1);
  }

  const unknown = [];
  for (const file of walkFiles('src').filter((f) => /\.(ts|tsx)$/.test(f))) {
    const content = fs.readFileSync(file, 'utf8');
    for (const m of content.matchAll(/\bt\(\s*'([a-zA-Z0-9._-]+)'\s*\)/g)) {
      if (!zhKeys.has(m[1])) unknown.push(`${file}: ${m[1]}`);
    }
  }
  if (unknown.length > 0) {
    console.error('[verify] Undefined i18n keys referenced in src/:', unknown);
    process.exit(1);
  }
  console.log(`[verify] i18n OK (${zhKeys.size} symmetric ZH/EN keys, 0 undefined refs)`);
}

function verifyHighlightUtility() {
  const segs = splitHighlightSegments('韩立祭出青竹蜂云剑斩向强敌', '韩立 青竹蜂云剑');
  const matched = segs.filter((s) => s.match).map((s) => s.text);
  const plain = segs.filter((s) => !s.match).map((s) => s.text);
  if (!matched.includes('韩立') || !matched.includes('青竹蜂云剑') || plain.includes('韩立')) {
    console.error('[verify] Highlight segmentation failed:', segs);
    process.exit(1);
  }
  console.log('[verify] Highlight utility OK');
}

function verifyKnowledgeBaseIntegrity() {
  const kbPath = path.join('public', 'knowledge', 'knowledge-base.json.gz');
  const kb = JSON.parse(zlib.gunzipSync(fs.readFileSync(kbPath)).toString('utf8'));
  const dirtyRe = /发[贴帖表]人[：:]|吧主[：:]|<div\b|<span\b|凡人必备手册|读书札记/;
  const dirty = kb.chunks.filter((c) => dirtyRe.test(c.text));

  if (dirty.length > 0) {
    console.error(`[verify] Found ${dirty.length} dirty commentary/HTML chunks in KB`);
    process.exit(1);
  }
  if (!kb.sources || !kb.sources.anime || !kb.sources.mortal) {
    console.error('[verify] KB V7 sources metadata missing');
    process.exit(1);
  }
  console.log(
    `[verify] KB v${kb.version} purity OK (${kb.total_docs} chunks, 0 dirty, sources=${JSON.stringify(kb.sources)})`
  );
}

async function verifySearchApi() {
  const cases = [
    { q: '韩立是什么境界？', source: 'all', expectResults: true },
    { q: '南宫婉和韩立的关系？', source: 'all', expectResults: true },
    { q: '慕兰之战', source: 'anime', expectResults: true },
    { q: '掌天瓶的作用是什么？', source: 'mortal', expectResults: true },
    { q: "What is Han Li's cultivation level?", source: 'all', expectResults: true },
    { q: "What is Nangong Wan's relationship with Han Li?", source: 'all', expectResults: true },
    { q: '', source: 'all', expectResults: false },
  ];

  for (const tc of cases) {
    let status = 200;
    let body = null;
    const res = {
      setHeader() {},
      status(code) {
        status = code;
        return this;
      },
      json(payload) {
        body = payload;
        return this;
      },
      end() {},
    };

    await handler({ method: 'GET', query: { q: tc.q, top: '5', source: tc.source } }, res);

    if (status !== 200 || !body) {
      console.error(`[verify] Search API failed for "${tc.q}": HTTP ${status}`);
      process.exit(1);
    }
    if (tc.expectResults && body.results.length === 0) {
      console.error(`[verify] Expected results for "${tc.q}" (source=${tc.source}), got 0`);
      process.exit(1);
    }
    if (!tc.expectResults && (body.results.length !== 0 || body.total_matches !== 0)) {
      console.error('[verify] Expected empty result for empty query');
      process.exit(1);
    }
    if (tc.source !== 'all' && tc.expectResults) {
      const wrongSrc = body.results.find((r) => r.src !== tc.source);
      if (wrongSrc) {
        console.error(`[verify] Source filter mismatch: expected ${tc.source}, got ${wrongSrc.src}`);
        process.exit(1);
      }
    }
    if (body.total_matches < body.results.length) {
      console.error(`[verify] Invalid total_matches (${body.total_matches}) < returned (${body.results.length})`);
      process.exit(1);
    }

    console.log(
      `[verify] API "${tc.q}" [${tc.source}] -> ${body.total_matches} matches, returned ${body.results.length} in ${body.time_ms}ms (top1=${body.results[0]?.chapter ?? '-'})`
    );
  }
}

verifyStaticData();
verifyNoOrphanPublicAssets();
verifyNoPrivateLeaks();
verifyI18nIntegrity();
verifyHighlightUtility();
verifyKnowledgeBaseIntegrity();
await verifySearchApi();
console.log('[verify] All checks passed.');
