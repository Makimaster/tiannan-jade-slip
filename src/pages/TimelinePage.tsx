import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { useVideoBackground } from '../hooks/useVideoBackground';
import { useReducedMotion } from '../hooks/useReducedMotion';
import ScrollPath from '../components/timeline/ScrollPath';
import styles from './TimelinePage.module.css';

export default function TimelinePage() {
  const [mode, setMode] = useState<'timeline' | 'image'>('timeline');
  const [includeNovel, setIncludeNovel] = useState(false);
  const { t } = useI18n();
  const reducedMotion = useReducedMotion();
  useVideoBackground(true);

  const bgMedia = createPortal(
    reducedMotion ? (
      <img
        className={styles.videoBg}
        src="/images/bg/timeline-poster.webp"
        alt=""
        aria-hidden="true"
      />
    ) : (
      <video
        className={styles.videoBg}
        src="/videos/timeline-bg.mp4"
        poster="/images/bg/timeline-poster.webp"
        preload="metadata"
        autoPlay
        loop
        muted
        playsInline
      />
    ),
    document.body
  );

  return (
    <div className={styles.page}>
      {bgMedia}
      <div className={styles.toggleBar}>
        <div className={styles.toggleGroup}>
          <button
            type="button"
            className={`${styles.toggleBtn} ${mode === 'timeline' ? styles.toggleActive : ''}`}
            onClick={() => setMode('timeline')}
          >{t('timeline.toggleTimeline')}</button>
          <button
            type="button"
            className={`${styles.toggleBtn} ${mode === 'image' ? styles.toggleActive : ''}`}
            onClick={() => setMode('image')}
          >{t('timeline.toggleImage')}</button>
        </div>

        {mode === 'timeline' && (
          <div className={styles.toggleGroup}>
            <button
              type="button"
              className={`${styles.toggleBtn} ${!includeNovel ? styles.toggleActiveJade : ''}`}
              onClick={() => setIncludeNovel(false)}
            >{t('timeline.filterAnime')}</button>
            <button
              type="button"
              className={`${styles.toggleBtn} ${includeNovel ? styles.toggleActive : ''}`}
              onClick={() => setIncludeNovel(true)}
            >{t('timeline.filterAll')}</button>
          </div>
        )}
      </div>

      {mode === 'timeline' && <ScrollPath includeNovel={includeNovel} />}

      {mode === 'image' && (
        <div className={styles.imageView}>
          <img
            src="/images/bg/timeline-full.png"
            alt={t('timeline.alt')}
            className={styles.fullImage}
          />
        </div>
      )}
    </div>
  );
}
