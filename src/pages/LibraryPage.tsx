import { useState, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import type { KnowledgeSource, SearchResponse } from '../types';
import { splitHighlightSegments } from '../utils/highlight';
import SectionTitle from '../components/common/SectionTitle';
import styles from './LibraryPage.module.css';

type SourceTab = 'all' | KnowledgeSource;

const SOURCE_TABS: SourceTab[] = ['all', 'anime', 'mortal', 'spirit', 'immortal'];
const TOP_OPTIONS = [5, 10, 20] as const;
const HISTORY_KEY = 'tiannan-jade-slip:search-history';
const MAX_HISTORY = 8;

interface FetchState {
  key: string;
  result: SearchResponse | null;
  error: string;
}

function loadHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: string[]) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export default function LibraryPage() {
  const { t, lang } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlQ = searchParams.get('q') ?? '';
  const rawSource = searchParams.get('source') ?? 'all';
  const urlSource: SourceTab = SOURCE_TABS.includes(rawSource as SourceTab) ? (rawSource as SourceTab) : 'all';
  const rawTop = Number.parseInt(searchParams.get('top') ?? '10', 10);
  const urlTop: number = TOP_OPTIONS.includes(rawTop as (typeof TOP_OPTIONS)[number]) ? rawTop : 10;

  const trimmedUrlQ = urlQ.trim();
  const queryKey = trimmedUrlQ ? `${trimmedUrlQ}::${urlSource}::${urlTop}` : '';

  const [draft, setDraft] = useState<{ syncedUrlQ: string; value: string }>({
    syncedUrlQ: urlQ,
    value: urlQ,
  });
  const inputQuery = draft.syncedUrlQ === urlQ ? draft.value : urlQ;

  const [fetchState, setFetchState] = useState<FetchState>({ key: '', result: null, error: '' });
  const [history, setHistory] = useState<string[]>(loadHistory);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const abortRef = useRef<AbortController | null>(null);

  const hotQuestions = Array.from({ length: 8 }, (_, i) => t(`library.hotQ.${i}`));

  const pushHistory = useCallback((term: string) => {
    setHistory((prev) => {
      const next = [term, ...prev.filter((item) => item !== term)].slice(0, MAX_HISTORY);
      saveHistory(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!queryKey) {
      abortRef.current?.abort();
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let active = true;
    fetch(
      `/api/search?q=${encodeURIComponent(trimmedUrlQ)}&top=${urlTop}&source=${encodeURIComponent(urlSource)}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<SearchResponse>;
      })
      .then((data) => {
        if (!active) return;
        setFetchState({ key: queryKey, result: data, error: '' });
        setExpandedIds(new Set());
        pushHistory(trimmedUrlQ);
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        if (!active) return;
        console.error('Search error:', e);
        setFetchState({ key: queryKey, result: null, error: t('library.error') });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [queryKey, trimmedUrlQ, urlSource, urlTop, t, pushHistory]);

  const navigateSearch = (q: string, source: SourceTab = urlSource, top: number = urlTop) => {
    const trimmed = q.trim();
    setDraft({ syncedUrlQ: trimmed, value: q });
    if (!trimmed) {
      setSearchParams({});
      return;
    }
    const next = new URLSearchParams();
    next.set('q', trimmed);
    if (source !== 'all') next.set('source', source);
    if (top !== 10) next.set('top', String(top));
    setSearchParams(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateSearch(inputQuery);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setDraft({ syncedUrlQ: '', value: '' });
    setSearchParams({});
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const activeLoading = Boolean(queryKey) && fetchState.key !== queryKey;
  const activeResult = queryKey && fetchState.key === queryKey ? fetchState.result : null;
  const activeError = queryKey && fetchState.key === queryKey ? fetchState.error : '';

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <SectionTitle title={t('library.title')} subtitle={t('library.subtitle')} />

        {/* Search Bar */}
        <form className={styles.searchForm} onSubmit={handleSubmit}>
          <div className={styles.searchBar}>
            <svg className={styles.searchIcon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              className={styles.searchInput}
              placeholder={t('library.placeholder')}
              value={inputQuery}
              onChange={(e) => setDraft({ syncedUrlQ: urlQ, value: e.target.value })}
            />
            {(inputQuery || activeResult || activeError) && (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={handleClear}
                aria-label={t('library.clear')}
              >
                ×
              </button>
            )}
            <button type="submit" className={styles.searchBtn} disabled={activeLoading || !inputQuery.trim()}>
              {activeLoading ? t('library.searching') : t('library.search')}
            </button>
          </div>

          {/* Source Filter Tabs & Result Limit */}
          <div className={styles.controlsRow}>
            <div className={styles.sourceTabs} role="tablist" aria-label="Knowledge source filter">
              {SOURCE_TABS.map((src) => (
                <button
                  key={src}
                  type="button"
                  role="tab"
                  aria-selected={urlSource === src}
                  className={`${styles.sourceTab} ${urlSource === src ? styles.sourceTabActive : ''}`}
                  onClick={() => {
                    if (inputQuery.trim()) {
                      navigateSearch(inputQuery, src, urlTop);
                    } else {
                      const next = new URLSearchParams(searchParams);
                      if (src === 'all') next.delete('source');
                      else next.set('source', src);
                      setSearchParams(next);
                    }
                  }}
                >
                  {t(`library.source.${src}`)}
                </button>
              ))}
            </div>

            <div className={styles.topSelector}>
              <span className={styles.topLabel}>{t('library.topLabel')}:</span>
              {TOP_OPTIONS.map((num) => (
                <button
                  key={num}
                  type="button"
                  className={`${styles.topBtn} ${urlTop === num ? styles.topBtnActive : ''}`}
                  onClick={() => {
                    if (inputQuery.trim()) {
                      navigateSearch(inputQuery, urlSource, num);
                    } else {
                      const next = new URLSearchParams(searchParams);
                      if (num === 10) next.delete('top');
                      else next.set('top', String(num));
                      setSearchParams(next);
                    }
                  }}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>
        </form>

        {/* Recent Search History */}
        {!activeResult && !activeLoading && !activeError && history.length > 0 && (
          <div className={styles.historySection}>
            <div className={styles.historyHeader}>
              <h3 className={styles.hotTitle}>{t('library.historyTitle')}</h3>
              <button type="button" className={styles.clearHistoryBtn} onClick={handleClearHistory}>
                {t('library.clearHistory')}
              </button>
            </div>
            <div className={styles.hotGrid}>
              {history.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={styles.historyTag}
                  onClick={() => navigateSearch(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Hot Questions */}
        {!activeResult && !activeLoading && !activeError && (
          <div className={styles.hotSection}>
            <h3 className={styles.hotTitle}>{t('library.hotQuestions')}</h3>
            <div className={styles.hotGrid}>
              {hotQuestions.map((q, i) => (
                <button key={i} type="button" className={styles.hotTag} onClick={() => navigateSearch(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Loading */}
        {activeLoading && (
          <div className={styles.statusBox}>
            <div className={styles.spinner} />
            <p className={styles.statusText}>{t('library.searching')}</p>
          </div>
        )}

        {/* Error */}
        {activeError && (
          <div className={styles.statusBox}>
            <p className={styles.statusText} style={{ color: 'var(--vermillion)' }}>{activeError}</p>
          </div>
        )}

        {/* Results */}
        {activeResult && (
          <div className={styles.results}>
            <p className={styles.resultMeta}>
              &ldquo;{activeResult.query}&rdquo; — {t('library.results')}{' '}
              <strong>{activeResult.total_matches}</strong> {t('library.resultUnit')}
              {activeResult.total_matches > activeResult.results.length && (
                <span>
                  {lang === 'zh' ? '，' : ', '}
                  {t('library.showingPrefix')} {activeResult.results.length} {t('library.showingSuffix')}
                </span>
              )}
              <span className={styles.time}>({activeResult.time_ms}ms)</span>
            </p>

            {activeResult.results.length === 0 ? (
              <div className={styles.statusBox}>
                <p className={styles.statusText}>{t('library.noResults')}</p>
              </div>
            ) : (
              <div className={styles.resultList}>
                {activeResult.results.map((item, i) => {
                  const isExpanded = expandedIds.has(item.id);
                  const segments = splitHighlightSegments(item.text, activeResult.query);
                  const srcKey = item.src ?? 'mortal';

                  return (
                    <article
                      key={item.id}
                      className={`${styles.passageCard} ${srcKey === 'anime' ? styles.animeCard : ''}`}
                    >
                      <div className={styles.passageHeader}>
                        <span className={styles.passageIndex}>#{i + 1}</span>
                        <span className={`${styles.sourceBadge} ${styles[`src_${srcKey}`]}`}>
                          {t(`library.badge.${srcKey}`)}
                        </span>
                        <span className={styles.passageChapter}>
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ marginRight: 4, flexShrink: 0 }}>
                            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                          </svg>
                          {item.chapter}
                        </span>
                        {item.arc && <span className={styles.passageArc}>{item.arc}</span>}
                        <span className={styles.passageScore}>
                          {t('library.score')}: {item.score.toFixed(1)}
                        </span>
                      </div>
                      <p className={`${styles.passageText} ${isExpanded ? styles.passageExpanded : ''}`}>
                        {segments.map((seg, idx) =>
                          seg.match ? (
                            <mark key={idx} className={styles.highlight}>{seg.text}</mark>
                          ) : (
                            <span key={idx}>{seg.text}</span>
                          )
                        )}
                      </p>
                      {item.text.length > 260 && (
                        <button
                          type="button"
                          className={styles.expandBtn}
                          onClick={() => toggleExpand(item.id)}
                        >
                          {isExpanded ? t('library.collapse') : t('library.expand')}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
