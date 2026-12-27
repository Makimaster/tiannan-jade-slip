import { createPortal } from 'react-dom';
import { useVideoBackground } from '../hooks/useVideoBackground';
import { useReducedMotion } from '../hooks/useReducedMotion';
import HeroSection from '../components/home/HeroSection';
import StatisticsPanel from '../components/home/StatisticsPanel';
import HonorsPanel from '../components/home/HonorsPanel';
import PromotionalSection from '../components/home/PromotionalSection';
import InkBrush from '../components/common/InkBrush';
import styles from './HomePage.module.css';

export default function HomePage() {
  const reducedMotion = useReducedMotion();
  useVideoBackground(true);

  const bgMedia = createPortal(
    reducedMotion ? (
      <img
        className={styles.videoBg}
        src="/images/bg/home-poster.webp"
        alt=""
        aria-hidden="true"
      />
    ) : (
      <video
        className={styles.videoBg}
        src="/videos/bg-compressed.mp4"
        poster="/images/bg/home-poster.webp"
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
      <div className={styles.content}>
        <HeroSection />
        <InkBrush />
        <HonorsPanel />
        <InkBrush />
        <StatisticsPanel />
        <InkBrush />
        <PromotionalSection />
      </div>
    </div>
  );
}
