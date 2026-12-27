import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useI18n } from '../i18n';
import { artifacts } from '../data/artifacts';
import type { Artifact } from '../types';
import SectionTitle from '../components/common/SectionTitle';
import styles from './ArtifactsPage.module.css';

type CategoryFilter = 'all' | 'weapon' | 'supreme' | 'art' | 'misc';

const CATEGORY_TABS: Array<{ id: CategoryFilter; labelKey: string }> = [
  { id: 'all', labelKey: 'artifacts.filterAll' },
  { id: 'supreme', labelKey: 'artifacts.filterSupreme' },
  { id: 'weapon', labelKey: 'artifacts.filterWeapon' },
  { id: 'art', labelKey: 'artifacts.filterArt' },
  { id: 'misc', labelKey: 'artifacts.filterMisc' },
];

function classifyArtifact(item: Artifact): Exclude<CategoryFilter, 'all'> {
  if (/至宝|通天灵宝|遁速/.test(item.type)) return 'supreme';
  if (/飞剑|神雷|防御/.test(item.type)) return 'weapon';
  if (/功法|秘术|真功/.test(item.type)) return 'art';
  return 'misc';
}

export default function ArtifactsPage() {
  const { t, lang } = useI18n();
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [selected, setSelected] = useState<Artifact | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return artifacts.filter((item) => {
      if (category !== 'all' && classifyArtifact(item) !== category) return false;
      if (!q) return true;
      const hay = [
        item.name,
        item.nameEn,
        item.type,
        item.typeEn ?? '',
        item.grade ?? '',
        item.gradeEn ?? '',
        item.description,
        item.descriptionEn,
        ...item.abilities,
        ...item.abilitiesEn,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [keyword, category]);

  const resetFilters = () => {
    setKeyword('');
    setCategory('all');
  };

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <SectionTitle title={t('artifacts.title')} subtitle={t('artifacts.subtitle')} />

        {/* Filter Bar */}
        <div className={styles.filterPanel}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder={t('artifacts.searchPlaceholder')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <div className={styles.chipGroup}>
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`${styles.chip} ${category === tab.id ? styles.chipActive : ''}`}
                onClick={() => setCategory(tab.id)}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className={styles.emptyBox}>
            <p className={styles.emptyText}>{t('artifacts.noMatch')}</p>
            <button type="button" className={styles.resetBtn} onClick={resetFilters}>
              {t('artifacts.resetFilter')}
            </button>
          </div>
        ) : (
          <div className={styles.grid}>
            {filtered.map((item) => (
              <div key={item.id} className={styles.card}>
                <div className={styles.cardImage}>
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={lang === 'zh' ? item.name : item.nameEn} loading="lazy" />
                  ) : (
                    <div className={styles.imagePlaceholder}>{item.name[0]}</div>
                  )}
                </div>
                <div className={styles.cardBody}>
                  <div className={styles.cardHeader}>
                    <h3 className={styles.cardName}>{lang === 'zh' ? item.name : item.nameEn}</h3>
                    {item.grade && (
                      <span className={styles.gradeBadge}>
                        {lang === 'zh' ? item.grade : (item.gradeEn ?? item.grade)}
                      </span>
                    )}
                  </div>
                  <p className={styles.cardType}>
                    <span className={styles.label}>{t('artifacts.type')}:</span>{' '}
                    {lang === 'zh' ? item.type : (item.typeEn ?? item.type)}
                  </p>
                  <p className={styles.cardOwner}>
                    <span className={styles.label}>{t('artifacts.owner')}:</span>{' '}
                    {item.ownerId ? (
                      <Link to={`/characters/${item.ownerId}`} className={styles.ownerLink}>
                        {lang === 'zh' ? item.ownerName : (item.ownerNameEn ?? item.ownerName)}
                      </Link>
                    ) : (
                      lang === 'zh' ? item.ownerName : (item.ownerNameEn ?? item.ownerName)
                    )}
                  </p>
                  <p className={styles.cardDesc}>{lang === 'zh' ? item.description : item.descriptionEn}</p>
                  <div className={styles.abilities}>
                    <span className={styles.label}>{t('artifacts.abilities')}:</span>
                    <div className={styles.tagList}>
                      {(lang === 'zh' ? item.abilities : item.abilitiesEn).map((a, i) => (
                        <span key={i} className={styles.tag}>{a}</span>
                      ))}
                    </div>
                  </div>
                  <div className={styles.cardFooter}>
                    <button
                      type="button"
                      className={styles.detailBtn}
                      onClick={() => setSelected(item)}
                    >
                      {t('artifacts.viewDetail')}
                    </button>
                    <Link
                      to={`/library?q=${encodeURIComponent(item.name)}`}
                      className={styles.libraryLink}
                    >
                      {t('artifacts.searchInLibrary')}
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Artifact Detail Modal */}
      <AnimatePresence>
        {selected && (
          <motion.div
            className={styles.modalOverlay}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'zh' ? selected.name : selected.nameEn}
          >
            <motion.div
              className={styles.modalCard}
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className={styles.modalClose}
                onClick={() => setSelected(null)}
                aria-label="Close"
              >
                ×
              </button>
              <div className={styles.modalTop}>
                <h2 className={styles.modalTitle}>{lang === 'zh' ? selected.name : selected.nameEn}</h2>
                {selected.grade && (
                  <span className={styles.gradeBadge}>
                    {lang === 'zh' ? selected.grade : (selected.gradeEn ?? selected.grade)}
                  </span>
                )}
              </div>
              <p className={styles.modalDesc}>
                {lang === 'zh' ? selected.description : selected.descriptionEn}
              </p>

              <div className={styles.modalMeta}>
                <div>
                  <span className={styles.label}>{t('artifacts.type')}</span>
                  <p>{lang === 'zh' ? selected.type : (selected.typeEn ?? selected.type)}</p>
                </div>
                <div>
                  <span className={styles.label}>{t('artifacts.firstAppear')}</span>
                  <p>{lang === 'zh' ? selected.firstAppearChapter : selected.firstAppearChapterEn}</p>
                </div>
                {selected.acquisition && (
                  <div>
                    <span className={styles.label}>{t('artifacts.acquisition')}</span>
                    <p>{lang === 'zh' ? selected.acquisition : (selected.acquisitionEn ?? selected.acquisition)}</p>
                  </div>
                )}
              </div>

              {selected.notableUsage && (
                <div className={styles.modalBlock}>
                  <span className={styles.label}>{t('artifacts.notableUsage')}</span>
                  <p className={styles.modalBlockText}>
                    {lang === 'zh' ? selected.notableUsage : (selected.notableUsageEn ?? selected.notableUsage)}
                  </p>
                </div>
              )}

              {selected.animeNote && (
                <div className={styles.animeNoteBox}>
                  <span className={styles.animeNoteLabel}>{t('artifacts.animeNote')}</span>
                  <p className={styles.animeNoteText}>
                    {lang === 'zh' ? selected.animeNote : (selected.animeNoteEn ?? selected.animeNote)}
                  </p>
                </div>
              )}

              <div className={styles.modalActions}>
                {selected.ownerId && (
                  <Link
                    to={`/characters/${selected.ownerId}`}
                    className={styles.modalSecondaryBtn}
                    onClick={() => setSelected(null)}
                  >
                    {t('artifacts.owner')}: {lang === 'zh' ? selected.ownerName : (selected.ownerNameEn ?? selected.ownerName)}
                  </Link>
                )}
                <Link
                  to={`/library?q=${encodeURIComponent(selected.name)}`}
                  className={styles.modalPrimaryBtn}
                  onClick={() => setSelected(null)}
                >
                  {t('artifacts.searchInLibrary')}
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
