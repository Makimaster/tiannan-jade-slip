import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useVideoBackground } from '../hooks/useVideoBackground';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { characters } from '../data/characters';
import type { Character } from '../types';
import SectionTitle from '../components/common/SectionTitle';
import styles from './CharactersPage.module.css';

type FactionFilter = 'all' | 'protagonist' | 'yue' | 'starSea' | 'fallenCloud' | 'demonic' | 'other';
type StatusFilter = 'all' | Character['status'];

const FACTION_TABS: Array<{ id: FactionFilter; labelKey: string; matchTags: string[] }> = [
  { id: 'all', labelKey: 'characters.filterAll', matchTags: [] },
  { id: 'protagonist', labelKey: 'characters.filterProtagonist', matchTags: ['主角阵营'] },
  { id: 'yue', labelKey: 'characters.filterYue', matchTags: ['越国七派', '七玄门', '早期人脉'] },
  { id: 'starSea', labelKey: 'characters.filterStarSea', matchTags: ['乱星海'] },
  { id: 'fallenCloud', labelKey: 'characters.filterFallenCloud', matchTags: ['落云宗'] },
  { id: 'demonic', labelKey: 'characters.filterDemonic', matchTags: ['魔道六宗', '魔道'] },
  { id: 'other', labelKey: 'characters.filterOther', matchTags: ['大晋', '天澜草原'] },
];

const STATUS_TABS: Array<{ id: StatusFilter; labelKey: string }> = [
  { id: 'all', labelKey: 'characters.filterAll' },
  { id: 'alive', labelKey: 'characters.status.alive' },
  { id: 'deceased', labelKey: 'characters.status.deceased' },
  { id: 'departed', labelKey: 'characters.status.departed' },
];

export default function CharactersPage() {
  const { t, lang } = useI18n();
  const reducedMotion = useReducedMotion();
  useVideoBackground(true);

  const [keyword, setKeyword] = useState('');
  const [faction, setFaction] = useState<FactionFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const factionDef = FACTION_TABS.find((f) => f.id === faction);

    return characters.filter((ch) => {
      if (status !== 'all' && ch.status !== status) return false;
      if (faction !== 'all' && factionDef) {
        const hitFaction = ch.tags.some((tag) => factionDef.matchTags.includes(tag));
        if (!hitFaction) return false;
      }
      if (!q) return true;
      const hay = [
        ch.name,
        ch.nameEn,
        ...ch.aliases,
        ...ch.aliasesEn,
        ch.realm,
        ch.realmEn,
        ch.affiliation,
        ch.affiliationEn,
        ...ch.tags,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [keyword, faction, status]);

  const video = createPortal(
    reducedMotion ? (
      <img
        className={styles.videoBg}
        src="/images/bg/characters-poster.webp"
        alt=""
        aria-hidden="true"
      />
    ) : (
      <video
        className={styles.videoBg}
        src="/videos/characters-bg.mp4"
        poster="/images/bg/characters-poster.webp"
        preload="metadata"
        autoPlay
        loop
        muted
        playsInline
      />
    ),
    document.body
  );

  const resetFilters = () => {
    setKeyword('');
    setFaction('all');
    setStatus('all');
  };

  return (
    <div className={styles.page}>
      {video}
      <div className={styles.inner}>
        <SectionTitle title={t('characters.title')} subtitle={t('characters.subtitle')} />

        {/* Filter Bar */}
        <div className={styles.filterPanel}>
          <div className={styles.searchRow}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder={t('characters.searchPlaceholder')}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <span className={styles.countText}>
              {filtered.length} {t('characters.countUnit')}
            </span>
          </div>

          <div className={styles.tagRow}>
            <div className={styles.chipGroup}>
              {FACTION_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`${styles.chip} ${faction === tab.id ? styles.chipActive : ''}`}
                  onClick={() => setFaction(tab.id)}
                >
                  {t(tab.labelKey)}
                </button>
              ))}
            </div>

            <div className={styles.statusGroup}>
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`${styles.statusChip} ${status === tab.id ? styles.statusChipActive : ''}`}
                  onClick={() => setStatus(tab.id)}
                >
                  {t(tab.labelKey)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className={styles.emptyBox}>
            <p className={styles.emptyText}>{t('characters.noMatch')}</p>
            <button type="button" className={styles.resetBtn} onClick={resetFilters}>
              {t('characters.resetFilter')}
            </button>
          </div>
        ) : (
          <div className={styles.grid}>
            {filtered.map((ch) => (
              <Link to={`/characters/${ch.id}`} key={ch.id} className={styles.card}>
                <div className={styles.cardImage}>
                  {ch.imageUrl ? (
                    <img src={ch.imageUrl} alt={lang === 'zh' ? ch.name : ch.nameEn} loading="lazy" />
                  ) : (
                    <div className={styles.imagePlaceholder}>{ch.name[0]}</div>
                  )}
                  {ch.debutEpisode && (
                    <span className={styles.debutBadge}>
                      {lang === 'zh' ? ch.debutEpisode.split('·')[0].trim() : (ch.debutEpisodeEn ?? ch.debutEpisode).split('·')[0].trim()}
                    </span>
                  )}
                </div>
                <div className={styles.cardBody}>
                  <h3 className={styles.cardName}>{lang === 'zh' ? ch.name : ch.nameEn}</h3>
                  <p className={styles.cardRealm}>
                    <span className={styles.label}>{t('characters.realm')}:</span> {lang === 'zh' ? ch.realm : ch.realmEn}
                  </p>
                  <p className={styles.cardAffiliation}>
                    <span className={styles.label}>{t('characters.affiliation')}:</span> {lang === 'zh' ? ch.affiliation : ch.affiliationEn}
                  </p>
                  {ch.status !== 'alive' && (
                    <span className={`${styles.statusBadge} ${styles[ch.status]}`}>
                      {t(`characters.status.${ch.status}`)}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
