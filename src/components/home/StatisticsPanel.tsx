import { useI18n, type Lang } from '../../i18n';
import { siteStatistics } from '../../data/statistics';
import styles from './StatisticsPanel.module.css';

function formatValue(
  raw: number,
  lang: Lang,
  unitBillion: string,
  unitTenThousand: string
): { value: string; suffix: string } {
  if (lang === 'en') {
    if (raw >= 1_000_000_000) {
      return { value: (raw / 1_000_000_000).toFixed(1), suffix: unitBillion };
    }
    if (raw >= 1_000_000) {
      return { value: (raw / 1_000_000).toFixed(1), suffix: unitTenThousand };
    }
    return { value: String(raw), suffix: '' };
  }

  if (raw >= 1_0000_0000) {
    return { value: (raw / 1_0000_0000).toFixed(1), suffix: unitBillion };
  }
  if (raw >= 1_0000) {
    return { value: (raw / 1_0000).toFixed(0), suffix: unitTenThousand };
  }
  return { value: String(raw), suffix: '' };
}

export default function StatisticsPanel() {
  const { t, lang } = useI18n();
  const unitBillion = t('stats.unitBillion');
  const unitTenThousand = t('stats.unitTenThousand');

  const views = formatValue(siteStatistics.bilibiliSeriesViews, lang, unitBillion, unitTenThousand);
  const favorites = formatValue(siteStatistics.bilibiliFavorites, lang, unitBillion, unitTenThousand);

  const items = [
    { key: 'views', label: t('stats.views'), value: views.value, suffix: views.suffix },
    { key: 'favorites', label: t('stats.favorites'), value: favorites.value, suffix: favorites.suffix },
    { key: 'biliRating', label: t('stats.biliRating'), value: String(siteStatistics.bilibiliRating), suffix: '' },
    { key: 'doubanRating', label: t('stats.doubanRating'), value: String(siteStatistics.doubanRating), suffix: '' },
    { key: 'episodes', label: t('stats.episodes'), value: String(siteStatistics.totalEpisodes), suffix: t('stats.episodeSuffix') },
  ];

  return (
    <section className={styles.panel}>
      <div className={styles.inner}>
        <h2 className={styles.title}>{t('stats.title')}</h2>
        <p className={styles.subtitle}>{t('stats.subtitle')}</p>
        <div className={styles.grid}>
          {items.map((item) => (
            <div key={item.key} className={styles.item}>
              <span className={styles.value}>
                {item.value}{item.suffix}
              </span>
              <span className={styles.itemLabel}>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
