import { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useI18n } from '../../i18n';
import { timelineEvents } from '../../data/timeline';
import EventDetailCard from './EventDetailCard';
import type { TimelineEvent } from '../../types';
import { EVENT_TYPE_COLORS } from '../../utils/constants';
import styles from './ScrollPath.module.css';

const VB = 100;
const FALLBACK_EVENT_COLOR = '#6b6b6b';

interface PositionedEvent {
  event: TimelineEvent;
  x: number;
  y: number;
}

function smoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length < 2) return '';
  const n = pts.length;
  let d = `M ${pts[0].x} ${pts[0].y}`;

  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i === 0 ? 0 : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 >= n ? n - 1 : i + 2];

    const t1x = (p2.x - p0.x) * 0.5;
    const t1y = (p2.y - p0.y) * 0.5;
    const t2x = (p3.x - p1.x) * 0.5;
    const t2y = (p3.y - p1.y) * 0.5;

    const cp1x = p1.x + t1x / 3;
    const cp1y = p1.y + t1y / 3;
    const cp2x = p2.x - t2x / 3;
    const cp2y = p2.y - t2y / 3;

    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

interface Props {
  includeNovel?: boolean;
}

export default function ScrollPath({ includeNovel = false }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const { t, lang } = useI18n();

  const positioned = useMemo<PositionedEvent[]>(() => {
    const visible = [...timelineEvents]
      .filter((e) => includeNovel || e.phase === 'anime')
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const count = visible.length;
    return visible.map((event, idx) => ({
      event,
      x: event.positionPercent.x,
      y: count <= 1 ? 50 : 6 + (idx * 86) / (count - 1),
    }));
  }, [includeNovel]);

  const pathD = useMemo(() => smoothPath(positioned), [positioned]);
  const selected = useMemo(
    () => positioned.find((p) => p.event.id === sel)?.event ?? null,
    [positioned, sel]
  );

  if (positioned.length === 0) return null;

  const firstPos = positioned[0];
  const lastPos = positioned[positioned.length - 1];

  return (
    <div className={styles.container}>
      <div className={styles.canvas}>
        <svg viewBox={`0 0 ${VB} ${VB}`} className={styles.svg} preserveAspectRatio="xMidYMid meet">
          <defs>
            <filter id="n1"><feGaussianBlur in="SourceGraphic" stdDeviation="0.6" /><feMerge><feMergeNode in="SourceGraphic" /></feMerge></filter>
            <filter id="n2"><feGaussianBlur in="SourceGraphic" stdDeviation="1.8" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            <filter id="n3"><feGaussianBlur in="SourceGraphic" stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            <linearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5b8c5a" /><stop offset="35%" stopColor="#c4a84b" />
              <stop offset="65%" stopColor="#c03b3b" /><stop offset="100%" stopColor="#e8d48b" />
            </linearGradient>
          </defs>

          <path d={pathD} fill="none" stroke="url(#fg)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity="0.1" filter="url(#n3)" />
          <path d={pathD} fill="none" stroke="url(#fg)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.4" filter="url(#n2)" />
          <path d={pathD} fill="none" stroke="url(#fg)" strokeWidth="0.45" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" filter="url(#n1)" />
          <path d={pathD} fill="none" stroke="#fff" strokeWidth="0.14" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" />

          {positioned.map(({ event: e, x: cx, y: cy }, idx) => {
            const color = EVENT_TYPE_COLORS[e.type] || FALLBACK_EVENT_COLOR;
            const typeLabel = t(`etype.${e.type}`);
            const isSel = sel === e.id;
            const isHov = hovered === e.id;
            const right = idx % 2 === 0;
            const lx = cx + (right ? 4 : -4);
            const ta = right ? 'start' : 'end';
            const active = isSel || isHov;
            const title = lang === 'en' && e.titleEn ? e.titleEn : e.title;
            const epShort = e.animeEpisodes
              ? (lang === 'en' && e.animeEpisodesEn ? e.animeEpisodesEn : e.animeEpisodes).split('·')[0].trim()
              : t('event.phaseNovel');
            const subLine = `${lang === 'en' && e.timeLabelEn ? e.timeLabelEn : e.timeLabel} · ${epShort}`;

            return (
              <g
                key={e.id}
                role="button"
                tabIndex={0}
                aria-label={`${title} (${subLine})`}
                style={{ cursor: 'pointer', outline: 'none' }}
                onClick={() => setSel(isSel ? null : e.id)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    setSel(isSel ? null : e.id);
                  }
                }}
                onMouseEnter={() => setHovered(e.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(e.id)}
                onBlur={() => setHovered(null)}
              >
                <circle cx={cx} cy={cy} r={active ? 4.5 : 2.2} fill={color} opacity={active ? 0.2 : 0.06} filter="url(#n2)">
                  {isSel && <animate attributeName="r" values="4.5;6;4.5" dur="1.8s" repeatCount="indefinite" />}
                </circle>
                <circle
                  cx={cx}
                  cy={cy}
                  r={active ? 1.5 : 1}
                  fill="rgba(0,0,0,0.5)"
                  stroke={color}
                  strokeWidth={active ? 0.35 : 0.22}
                  strokeDasharray={e.phase === 'novel' ? '0.6 0.4' : undefined}
                />
                <circle cx={cx} cy={cy} r={active ? 0.6 : 0.35} fill={color} filter="url(#n1)" />

                <text x={lx} y={cy - 1.2} fill={active ? color : '#fff'} stroke="rgba(0,0,0,0.6)" strokeWidth="0.45" paintOrder="stroke fill" fontFamily="var(--font-display)" fontSize={active ? 2.7 : 2.35} fontWeight="bold" textAnchor={ta} letterSpacing="0.03em">{title}</text>
                <text x={lx} y={cy + 2.5} fill={active ? '#fff' : 'rgba(255,255,255,0.75)'} stroke="rgba(0,0,0,0.5)" strokeWidth="0.35" paintOrder="stroke fill" fontFamily="var(--font-display)" fontSize="1.35" textAnchor={ta} letterSpacing="0.03em">{subLine}</text>
                <text x={lx} y={cy + 4.7} fill={color} stroke="rgba(0,0,0,0.45)" strokeWidth="0.3" paintOrder="stroke fill" fontFamily="var(--font-display)" fontSize="1.25" fontWeight="bold" textAnchor={ta} letterSpacing="0.03em">{typeLabel}</text>
              </g>
            );
          })}

          <circle cx={firstPos.x} cy={firstPos.y} r="2.2" fill="none" stroke="#c03b3b" strokeWidth="0.3" strokeDasharray="0.6 0.5" opacity="0.4" />
          <text x={firstPos.x - 4} y={firstPos.y + 5} fill="#e8d48b" fontFamily="var(--font-display)" fontSize="2" textAnchor="end">{t('timeline.start')}</text>
          <circle cx={lastPos.x} cy={lastPos.y} r="2.2" fill="rgba(0,0,0,0.4)" stroke="#c4a84b" strokeWidth="0.4" opacity="0.7" filter="url(#n1)" />
          <circle cx={lastPos.x} cy={lastPos.y} r="0.5" fill="#c4a84b"><animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" /></circle>
          <text x={lastPos.x + 3.5} y={lastPos.y - 3} fill="#c4a84b" fontFamily="var(--font-display)" fontSize="2.2" fontWeight="bold">{t('timeline.end')}</text>
        </svg>
      </div>

      <div className={styles.hint}>{t('timeline.hint')}</div>

      <AnimatePresence>
        {selected && <EventDetailCard event={selected} onClose={() => setSel(null)} />}
      </AnimatePresence>
    </div>
  );
}
