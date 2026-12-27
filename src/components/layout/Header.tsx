import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useI18n } from '../../i18n';
import MusicPlayer from './MusicPlayer';
import styles from './Header.module.css';

const NAV_KEYS = [
  { labelKey: 'nav.home', path: '/' },
  { labelKey: 'nav.library', path: '/library' },
  { labelKey: 'nav.timeline', path: '/timeline' },
  { labelKey: 'nav.artifacts', path: '/artifacts' },
  { labelKey: 'nav.characters', path: '/characters' },
] as const;

export default function Header() {
  const { t, lang, toggleLang } = useI18n();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const location = useLocation();
  const menuOpen = openPath === location.pathname;

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPath(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <NavLink to="/" className={styles.logo}>
          <span className={styles.logoText}>{t('logo.title')}</span>
          <span className={styles.logoSub}>{t('logo.subtitle')}</span>
        </NavLink>

        <nav className={styles.desktopNav} aria-label="Main navigation">
          {NAV_KEYS.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.active : ''}`
              }
            >
              <span className={styles.navLabel}>{t(item.labelKey)}</span>
              <span className={styles.navDot} />
            </NavLink>
          ))}
        </nav>

        <div className={styles.actions}>
          <button type="button" className={styles.langBtn} onClick={toggleLang} title="Toggle language">
            {lang === 'zh' ? 'EN' : '中'}
          </button>
          <MusicPlayer />
          <button
            type="button"
            className={`${styles.menuBtn} ${menuOpen ? styles.menuBtnOpen : ''}`}
            onClick={() => setOpenPath((prev) => (prev === location.pathname ? null : location.pathname))}
            aria-label={t('nav.menu')}
            aria-expanded={menuOpen}
          >
            <span className={styles.menuLine} />
            <span className={styles.menuLine} />
            <span className={styles.menuLine} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className={styles.mobileDrawer} aria-label="Mobile navigation">
          {NAV_KEYS.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `${styles.mobileLink} ${isActive ? styles.mobileActive : ''}`
              }
              onClick={() => setOpenPath(null)}
            >
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
