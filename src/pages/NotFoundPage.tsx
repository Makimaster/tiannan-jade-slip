import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import styles from './NotFoundPage.module.css';

export default function NotFoundPage() {
  const { t } = useI18n();

  return (
    <div className={styles.page}>
      <div className={styles.inner}>
        <span className={styles.code}>404</span>
        <h1 className={styles.title}>{t('notFound.title')}</h1>
        <p className={styles.desc}>{t('notFound.desc')}</p>
        <Link to="/" className={styles.homeBtn}>
          {t('notFound.backHome')}
        </Link>
      </div>
    </div>
  );
}
