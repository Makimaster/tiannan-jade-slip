/**
 * Cang Jing Ge Search API - Vercel Serverless Function (V6.1 - Dual-Source Anime-First)
 * Hybrid search: BM25 + semantic query expansion + EN->ZH keyword mapping
 *              + question-word relaxation + chapter-title boost + Anime-first weighting
 * Zero external dependencies, zero cost.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createReadStream } from 'fs';
import { createGunzip } from 'zlib';
import { resolve } from 'path';

// ─── Types ───
type KnowledgeSource = 'anime' | 'mortal' | 'spirit' | 'immortal';
type SourceFilter = 'all' | 'anime' | 'novel' | KnowledgeSource;

interface Chunk {
  id: number;
  chapter: string;
  arc?: string;
  src?: KnowledgeSource;
  text: string;
  tc: number;
  cs: string;
}

interface KnowledgeBase {
  version?: number;
  chunks: Chunk[];
  total_docs: number;
  avg_tc: number;
  sources?: Record<string, number>;
}

interface SearchResult {
  id: number;
  chapter: string;
  arc?: string;
  src?: KnowledgeSource;
  text: string;
  score: number;
}

interface SearchOutcome {
  results: SearchResult[];
  totalMatches: number;
}

// ─── BM25 params ───
const K1 = 1.5;
const B = 0.75;
const MAX_TOP = 20;
const DEFAULT_TOP = 5;

const VALID_SOURCES = new Set<SourceFilter>(['all', 'anime', 'novel', 'mortal', 'spirit', 'immortal']);

// Module-level cache & deduplicated loader for Vercel warm instances
let kbCache: KnowledgeBase | null = null;
let kbLoadPromise: Promise<KnowledgeBase> | null = null;

// ─── English-to-Chinese Cultivation Keyword Mapping ───
const EN_TO_ZH_MAP: Array<[RegExp, string]> = [
  [/han\s*li/gi, '韩立'],
  [/nangong\s*wan/gi, '南宫婉'],
  [/yin\s*yue|silver\s*moon/gi, '银月'],
  [/doctor\s*mo|mo\s*juren/gi, '墨大夫'],
  [/mo\s*caihuan/gi, '墨彩环'],
  [/li\s*feiyu/gi, '厉飞雨'],
  [/li\s*huayuan/gi, '李化元'],
  [/zi\s*ling/gi, '紫灵'],
  [/yuan\s*yao/gi, '元瑶'],
  [/wang\s*chan/gi, '王蝉'],
  [/wen\s*tianren/gi, '温天仁'],
  [/feng\s*xi/gi, '风希'],
  [/jiyin/gi, '极阴老祖'],
  [/heaven[- ]?(holding|opening)\s*(vase|bottle)/gi, '掌天瓶'],
  [/void\s*heaven\s*(cauldron|temple)/gi, '虚天鼎'],
  [/azure\s*(bamboo\s*)?bee\s*cloud\s*swords?/gi, '青竹蜂云剑'],
  [/wind[- ]?thunder\s*wings?/gi, '风雷翅'],
  [/evil[- ]?repelling\s*divine\s*thunder/gi, '辟邪神雷'],
  [/gold[- ]?devouring\s*beetles?/gi, '噬金虫'],
  [/great\s*development\s*art|dayan\s*arts?/gi, '大衍诀'],
  [/evergreen\s*arts?/gi, '长春功'],
  [/azure\s*origin\s*sword/gi, '青元剑诀'],
  [/qi\s*condensation/gi, '练气期'],
  [/foundation\s*establishment/gi, '筑基期'],
  [/core\s*formation/gi, '结丹期'],
  [/nascent\s*soul/gi, '元婴期'],
  [/deity\s*transformation/gi, '化神期'],
  [/scattered\s*star\s*sea|star\s*sea/gi, '乱星海'],
  [/seven\s*mysteries\s*sect/gi, '七玄门'],
  [/yellow\s*maple\s*valley/gi, '黄枫谷'],
  [/fallen\s*cloud\s*sect/gi, '落云宗'],
  [/mulan\s*(war|plains)?/gi, '慕兰之战'],
  [/tiannan/gi, '天南'],
  [/great\s*jin/gi, '大晋'],
  [/spirit\s*realm/gi, '灵界'],
  [/cultivation\s*(level|realm|stage)/gi, '境界'],
  [/magical\s*treasures?|artifacts?|treasures?/gi, '法宝'],
  [/relationship/gi, '道侣'],
  [/factions?|sects?/gi, '势力'],
  [/power|effect|function/gi, '作用'],
  [/pills?|elixirs?/gi, '丹药'],
  [/spirit\s*stones?/gi, '灵石'],
  [/ascend|ascension/gi, '飞升'],
  [/spiritual\s*sense|divine\s*sense/gi, '神识'],
];

// ─── Cultivation Synonym Dictionary ───
const SYNONYM_MAP: Record<string, string[]> = {
  // 境界
  '境界': ['境界', '元婴', '元婴期', '结婴', '结丹', '筑基', '化神'],
  '练气': ['练气', '练气期', '炼气', '炼气期', '气感'],
  '筑基': ['筑基', '筑基期', '筑基丹', '筑基修士'],
  '结丹': ['结丹', '结丹期', '金丹', '金丹期', '结丹修士', '金丹修士'],
  '元婴': ['元婴', '元婴期', '结婴', '元婴修士', '元婴老怪'],
  '结婴': ['结婴', '元婴', '元婴期', '凝结元婴', '落云宗'],
  '化神': ['化神', '化神期', '化神修士'],
  '炼虚': ['炼虚', '炼虚期'],
  '合体': ['合体', '合体期', '合体修士'],
  '大乘': ['大乘', '大乘期', '大乘修士', '渡劫'],
  // 人物
  '韩立': ['韩立', '韩老魔', '韩跑跑'],
  '南宫婉': ['南宫婉', '南宫', '南宫仙子', '掩月宗'],
  '墨大夫': ['墨大夫', '墨居仁', '墨师'],
  '墨彩环': ['墨彩环', '彩环', '墨府', '嘉元城'],
  // 关系与问答概念
  '关系': ['道侣', '双修', '重逢', '师徒', '挚友', '情缘'],
  '作用': ['催熟', '灵药', '绿液', '功效', '神通'],
  '获得': ['夺得', '智取', '炼制', '偶得', '得到'],
  '结局': ['终老', '陨落', '飞升', '重逢', '永隔'],
  // 功法
  '长春功': ['长春功', '长春功法'],
  '青元剑诀': ['青元剑诀', '青元剑气', '剑诀'],
  '大衍诀': ['大衍诀', '大衍', '大衍神念', '大衍神君'],
  // 法宝
  '掌天瓶': ['掌天瓶', '掌天', '天瓶', '翠绿小瓶', '小绿瓶', '绿液'],
  '虚天鼎': ['虚天鼎', '虚天', '乾蓝冰焰', '虚天殿'],
  '青竹蜂云剑': ['青竹蜂云剑', '青竹剑', '蜂云剑', '本命法宝'],
  '风雷翅': ['风雷翅', '雷遁', '风希'],
  '噬金虫': ['噬金虫', '噬金', '金虫', '灵虫'],
  '辟邪神雷': ['辟邪神雷', '辟邪', '神雷'],
  // 法术
  '搜魂': ['搜魂', '搜魂术', '搜魂大法'],
  '夺舍': ['夺舍', '夺舍大法', '附身', '占据肉身'],
  '双修': ['双修', '双修之术', '合欢'],
  // 丹药
  '丹药': ['丹药', '灵丹', '仙丹', '灵药', '丹药之道'],
  '筑基丹': ['筑基丹', '筑基金丹', '筑基灵丹'],
  // 宗门与篇目
  '七玄门': ['七玄门', '七玄', '神手谷'],
  '黄枫谷': ['黄枫谷', '黄枫'],
  '落云宗': ['落云宗', '落云'],
  '慕兰': ['慕兰', '慕兰之战', '慕兰法士', '慕兰草原'],
  // 地点
  '乱星海': ['乱星海', '星海', '外星海', '内星海'],
  '天南': ['天南', '天南修仙界', '天南大陆'],
  '大晋': ['大晋', '大晋国', '大晋皇朝'],
  // 概念
  '法宝': ['法宝', '法器', '灵器', '灵宝', '古宝', '宝物'],
  '灵石': ['灵石', '灵石矿', '仙玉', '元石'],
  '飞升': ['飞升', '飞升灵界', '破碎虚空', '升仙'],
  '修仙': ['修仙', '修真', '修道', '修炼', '修行'],
  '神识': ['神识', '神念', '神魂', '精神力'],
  '灵根': ['灵根', '灵根资质', '仙根'],
};

const STOP_WORDS = new Set([
  '的', '了', '是', '在', '和', '与', '有', '什', '么', '哪', '些',
  '吗', '呢', '吧', '啊', '呀', '这', '那', '个', '中', '里', '上',
  '下', '谁', '怎', '样', '为', '何', '真', '实', '动', '漫', '画',
  '发', '生', '过', '到', '得',
]);

// Soft question words: used for scoring/expansion, not hard AND pre-filter barriers
const SOFT_QUESTION_WORDS = ['关系', '作用', '怎么', '获得', '结局', '发生', '身份', '实力', '功法', '大战'];

// ─── Helpers ───
function extractChineseChars(text: string): string[] {
  const chars: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x4e00 && code <= 0x9fff) {
      chars.push(text[i]);
    }
  }
  return chars;
}

function normalizeQuery(rawQuery: string): string {
  const chineseChars = extractChineseChars(rawQuery);
  if (chineseChars.length > 0) {
    return rawQuery;
  }

  const mapped: string[] = [];
  for (const [pattern, zhTerm] of EN_TO_ZH_MAP) {
    if (pattern.test(rawQuery) && !mapped.includes(zhTerm)) {
      mapped.push(zhTerm);
    }
  }
  return mapped.join(' ');
}

function stripSoftQuestionWords(query: string): string {
  let out = query;
  for (const w of SOFT_QUESTION_WORDS) {
    out = out.replaceAll(w, '');
  }
  return out;
}

function expandQuery(query: string): string[] {
  const expandedTerms: string[] = [query];

  for (const [key, synonyms] of Object.entries(SYNONYM_MAP)) {
    if (query.includes(key)) {
      for (const syn of synonyms) {
        if (!expandedTerms.includes(syn)) {
          expandedTerms.push(syn);
        }
      }
    }
  }

  return expandedTerms;
}

function tokenize(text: string): string[] {
  const chars = extractChineseChars(text);
  const terms: string[] = [];
  for (let i = 0; i < chars.length - 1; i++) {
    terms.push(chars[i] + chars[i + 1]);
  }
  for (let i = 0; i < chars.length; i++) {
    terms.push(chars[i]);
  }
  return terms;
}

function matchesSource(chunk: Chunk, filter: SourceFilter): boolean {
  if (filter === 'all') return true;
  const src = chunk.src ?? 'mortal';
  if (filter === 'novel') return src !== 'anime';
  return src === filter;
}

// ─── Load knowledge base ───
async function loadKB(): Promise<KnowledgeBase> {
  if (kbCache) return kbCache;
  if (kbLoadPromise) return kbLoadPromise;

  const kbPath = resolve(process.cwd(), 'public', 'knowledge', 'knowledge-base.json.gz');
  console.log('[CangJingGe] Loading knowledge base...');

  kbLoadPromise = new Promise<KnowledgeBase>((resolvePromise, reject) => {
    const bufs: Buffer[] = [];
    const fileStream = createReadStream(kbPath);
    const gunzip = createGunzip();

    const onError = (err: Error) => {
      kbLoadPromise = null;
      reject(err);
    };

    fileStream.on('error', onError);
    gunzip.on('error', onError);

    fileStream
      .pipe(gunzip)
      .on('data', (chunk: Buffer) => bufs.push(chunk))
      .on('end', () => {
        try {
          const json = Buffer.concat(bufs).toString('utf-8');
          kbCache = JSON.parse(json) as KnowledgeBase;
          console.log(`[CangJingGe] KB v${kbCache.version ?? 6} ready: ${kbCache.total_docs} chunks`);
          resolvePromise(kbCache);
        } catch (e) {
          kbLoadPromise = null;
          reject(e);
        }
      });
  });

  return kbLoadPromise;
}

// ─── Hybrid search: BM25 + semantic expansion + phrase/title boost + anime-first weighting ───
function search(
  rawQuery: string,
  topN: number,
  sourceFilter: SourceFilter,
  kb: KnowledgeBase
): SearchOutcome {
  const effectiveQuery = normalizeQuery(rawQuery).trim();
  if (!effectiveQuery) return { results: [], totalMatches: 0 };

  const queryTerms = tokenize(effectiveQuery);
  if (queryTerms.length === 0) return { results: [], totalMatches: 0 };

  const expandedQueries = expandQuery(effectiveQuery);
  const uniqueQueryTermSet = new Set<string>();
  for (const eq of expandedQueries) {
    for (const term of tokenize(eq)) {
      if (term.length > 1 || !STOP_WORDS.has(term)) {
        uniqueQueryTermSet.add(term);
      }
    }
  }
  const uniqueQueryTerms = [...uniqueQueryTermSet];
  if (uniqueQueryTerms.length === 0) return { results: [], totalMatches: 0 };

  // Extract entity-focused chars for pre-filter (excluding abstract question words like 关系/作用/结局)
  const entityText = stripSoftQuestionWords(effectiveQuery);
  const entityChars = [...new Set(extractChineseChars(entityText))].filter((ch) => !STOP_WORDS.has(ch));
  const fallbackChars = [...new Set(extractChineseChars(effectiveQuery))].filter((ch) => !STOP_WORDS.has(ch));
  const filterChars = entityChars.length >= 2 ? entityChars : (fallbackChars.length > 0 ? fallbackChars : extractChineseChars(effectiveQuery));

  // Extract core entity phrases (keys from SYNONYM_MAP appearing in query) for title & precision boost
  const matchedEntityKeys = Object.keys(SYNONYM_MAP).filter(
    (k) => !SOFT_QUESTION_WORDS.includes(k) && effectiveQuery.includes(k)
  );

  // Phase 1: Source filter + character set fast pre-filter
  const candidates: Chunk[] = [];
  for (const chunk of kb.chunks) {
    if (!matchesSource(chunk, sourceFilter)) continue;
    let allMatch = true;
    for (const qc of filterChars) {
      if (chunk.cs.indexOf(qc) === -1) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) candidates.push(chunk);
  }

  // Fallback for long natural queries where not all characters co-occur in one chunk
  if (candidates.length === 0 && filterChars.length >= 2) {
    const minRequired = Math.max(2, Math.ceil(filterChars.length * 0.5));
    for (const chunk of kb.chunks) {
      if (!matchesSource(chunk, sourceFilter)) continue;
      let hitCount = 0;
      for (const qc of filterChars) {
        if (chunk.cs.indexOf(qc) !== -1) hitCount++;
      }
      if (hitCount >= minRequired) candidates.push(chunk);
    }
  }

  if (candidates.length === 0) return { results: [], totalMatches: 0 };

  // Phase 2: Build TF maps & global DF map in a single O(N) pass
  const candidateCount = candidates.length;
  const candidateTfMaps: Array<{ chunk: Chunk; docLen: number; tfMap: Map<string, number> }> = [];
  const dfMap = new Map<string, number>();

  for (const chunk of candidates) {
    const terms = tokenize(chunk.text);
    const tfMap = new Map<string, number>();

    for (const t of terms) {
      if (!uniqueQueryTermSet.has(t)) continue;
      const prev = tfMap.get(t);
      if (prev === undefined) {
        tfMap.set(t, 1);
        dfMap.set(t, (dfMap.get(t) ?? 0) + 1);
      } else {
        tfMap.set(t, prev + 1);
      }
    }

    candidateTfMaps.push({ chunk, docLen: terms.length || 1, tfMap });
  }

  // Phase 3: BM25 scoring + phrase/title boost + anime-first weighting
  const avgLen = kb.avg_tc || 500;
  const scored: Array<{ chunk: Chunk; score: number }> = [];

  for (const { chunk, docLen, tfMap } of candidateTfMaps) {
    let score = 0;

    for (const term of uniqueQueryTerms) {
      const tf = tfMap.get(term);
      if (!tf) continue;

      const df = dfMap.get(term) ?? 0;
      if (df === 0) continue;

      const idf = Math.log((candidateCount - df + 0.5) / (df + 0.5) + 1);
      const numerator = tf * (K1 + 1);
      const denominator = tf + K1 * (1 - B + B * (docLen / avgLen));
      score += idf * (numerator / denominator);
    }

    let phraseBoost = 0;
    let entityHits = 0;
    for (const eq of expandedQueries) {
      if (eq.length >= 2 && chunk.text.indexOf(eq) !== -1) {
        phraseBoost += 0.6;
      }
    }

    for (const key of matchedEntityKeys) {
      if (chunk.text.indexOf(key) !== -1) entityHits++;
      if (chunk.chapter.indexOf(key) !== -1) phraseBoost += 1.5;
    }

    if (effectiveQuery.length >= 2 && chunk.text.indexOf(effectiveQuery) !== -1) {
      phraseBoost += 1.5;
    }

    const baseScore = score + phraseBoost;
    // Anime-first weighting in mixed search when chunk genuinely matches the query's entities
    const allEntitiesPresent = matchedEntityKeys.length === 0 || entityHits >= Math.min(2, matchedEntityKeys.length);
    const finalScore =
      sourceFilter === 'all' && chunk.src === 'anime' && baseScore > 0 && allEntitiesPresent
        ? baseScore * 1.45 + 3.0
        : baseScore;

    if (finalScore > 0) {
      scored.push({ chunk, score: finalScore });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, topN);

  const results: SearchResult[] = top.map(({ chunk, score }) => ({
    id: chunk.id,
    chapter: chunk.chapter || 'Unknown',
    arc: chunk.arc,
    src: chunk.src,
    text: chunk.text.length > 600 ? chunk.text.slice(0, 600) + '...' : chunk.text,
    score: Math.round(score * 100) / 100,
  }));

  return {
    results,
    totalMatches: scored.length,
  };
}

// ─── Vercel Handler ───
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const start = Date.now();

  try {
    const rawQ = Array.isArray(req.query.q) ? req.query.q[0] : (req.query.q ?? '');
    const rawTop = Array.isArray(req.query.top) ? req.query.top[0] : req.query.top;
    const rawSource = Array.isArray(req.query.source) ? req.query.source[0] : (req.query.source ?? 'all');

    const parsedTop = Number.parseInt(rawTop ?? '', 10);
    const top = Math.max(1, Math.min(Number.isNaN(parsedTop) ? DEFAULT_TOP : parsedTop, MAX_TOP));
    const sourceFilter: SourceFilter = VALID_SOURCES.has(rawSource as SourceFilter)
      ? (rawSource as SourceFilter)
      : 'all';

    const trimmedQ = rawQ.trim();
    if (!trimmedQ) {
      res.json({
        query: rawQ,
        source: sourceFilter,
        total_matches: 0,
        results: [],
        time_ms: Date.now() - start,
      });
      return;
    }

    const kb = await loadKB();
    const { results, totalMatches } = search(trimmedQ, top, sourceFilter, kb);

    res.json({
      query: trimmedQ,
      source: sourceFilter,
      total_matches: totalMatches,
      results,
      time_ms: Date.now() - start,
      sources: kb.sources,
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('[CangJingGe] Search error:', e);
    res.status(500).json({
      error: 'Cang Jing Ge spiritual veins unstable',
      detail: message,
    });
  }
}
