import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../i18n';
import { read, write } from '../../storage/storage';
import { haptic } from './haptics';

const KEY = 'onboarded';
const EVENT = 'polvoku-onboarding';

export const needsOnboarding = () => !read<boolean>(KEY, false);
export function resetOnboarding() {
  write(KEY, false);
  window.dispatchEvent(new Event(EVENT));
}
export function onOnboardingReset(fn: () => void) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

// ------------------------------------------------------------------ illustrations

const REG = ['#ffe1a1', '#bde0ff', '#c8f0bf', '#ffc6d3'];

/** Tiny 4×4 board for the onboarding pages. */
function MiniBoard({ regions, people = {}, marks = [], glow = [] }: { regions: number[]; people?: Record<number, string>; marks?: number[]; glow?: number[] }) {
  const S = 60;
  return (
    <svg viewBox="-6 -6 252 252" width="100%" height="100%" aria-hidden="true">
      {regions.map((r, c) => (
        <rect key={c} x={(c % 4) * S} y={Math.floor(c / 4) * S} width={S} height={S} fill={REG[r]} />
      ))}
      {glow.map((c) => (
        <rect key={`g${c}`} x={(c % 4) * S + 3} y={Math.floor(c / 4) * S + 3} width={S - 6} height={S - 6} rx="10" fill="none" stroke="#ff4f8b" stroke-width="5" class="onb-glow" />
      ))}
      {regions.map((r, c) => {
        const x = (c % 4) * S, y = Math.floor(c / 4) * S;
        const p: string[] = [];
        if (c % 4 < 3 && regions[c + 1] !== r) p.push(`M${x + S} ${y}v${S}`);
        if (c < 12 && regions[c + 4] !== r) p.push(`M${x} ${y + S}h${S}`);
        return p.length ? <path key={`b${c}`} d={p.join('')} stroke="#1c1530" stroke-width="4" /> : null;
      })}
      <rect x="0" y="0" width="240" height="240" fill="none" stroke="#1c1530" stroke-width="5" rx="2" />
      {marks.map((c) => {
        const x = (c % 4) * S, y = Math.floor(c / 4) * S;
        return <path key={`m${c}`} d={`M${x + 20} ${y + 20}l20 20m0 -20l-20 20`} stroke="#6d5b8f" stroke-width="5" stroke-linecap="round" class="onb-mark" style={{ animationDelay: `${c * 60}ms` }} />;
      })}
      {Object.entries(people).map(([k, e]) => {
        const c = Number(k), x = (c % 4) * S, y = Math.floor(c / 4) * S;
        return (
          <g key={`p${c}`} class="onb-token" style={{ animationDelay: `${(c % 7) * 90}ms` }}>
            <circle cx={x + 30} cy={y + 30} r="22" fill="#fff" stroke="#3d2d63" stroke-width="3" />
            <text x={x + 30} y={y + 40} text-anchor="middle" font-size="26" class="emoji">{e}</text>
          </g>
        );
      })}
    </svg>
  );
}

const PAGES = [
  {
    art: null,
    title: 'onb.1.title',
    text: 'onb.1.text',
  },
  {
    art: <MiniBoard regions={[0, 0, 1, 1, 0, 2, 2, 1, 3, 3, 2, 1, 3, 3, 2, 2]} people={{ 1: '🦦', 7: '🐯', 8: '💃', 14: '🐧' }} />,
    title: 'onb.2.title',
    text: 'onb.2.text',
  },
  {
    art: <MiniBoard regions={[0, 0, 1, 1, 0, 2, 2, 1, 3, 3, 2, 1, 3, 3, 2, 2]} people={{ 1: '🦦' }} marks={[0, 2, 3, 5, 9, 13]} glow={[7]} />,
    title: 'onb.3.title',
    text: 'onb.3.text',
  },
  {
    art: <MiniBoard regions={[0, 0, 1, 1, 0, 2, 2, 1, 3, 3, 2, 1, 3, 3, 2, 2]} people={{ 1: '🦦', 7: '🐯', 8: '💃', 14: '🐧' }} glow={[8, 13, 12, 9]} />,
    title: 'onb.4.title',
    text: 'onb.4.text',
  },
];

/** First-launch walkthrough: premise, the grid rule, the controls and the culprit rule. */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const [page, setPage] = useState(0);
  const pager = useRef<HTMLDivElement>(null);
  const finish = () => {
    write(KEY, true);
    haptic('success');
    onDone();
  };
  const go = (i: number) => {
    const el = pager.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };
  useEffect(() => {
    const el = pager.current;
    if (!el) return;
    const on = () => {
      const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
      setPage((p) => {
        if (p !== i) haptic('selection');
        return i;
      });
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, []);
  const last = page === PAGES.length - 1;
  return (
    <div class="onboard" role="dialog" aria-modal="true" aria-label={t('onb.label')}>
      <button class="btn btn-plain onboard-skip" onClick={finish}>{t('onb.skip')}</button>
      <div class="onboard-pages" ref={pager}>
        {PAGES.map((p, i) => (
          <section key={i} class={`onboard-page ${page === i ? 'is-current' : ''}`} aria-hidden={page !== i}>
            <div class="onboard-art">
              {i === 0 ? (
                <div class="onb-hero">
                  <span class="emoji onb-flame">🔥</span>
                  <div class="onb-bubble">
                    <b>{t('play.groupChat')}</b>
                    <span>{t('onb.1.msg')}</span>
                  </div>
                </div>
              ) : (
                p.art
              )}
            </div>
            <h2>{t(p.title)}</h2>
            <p>{t(p.text)}</p>
          </section>
        ))}
      </div>
      <div class="onboard-dots" aria-hidden="true">
        {PAGES.map((_, i) => (
          <span key={i} class={page === i ? 'is-on' : ''} />
        ))}
      </div>
      <div class="onboard-foot">
        <button class="btn btn-primary btn-large" onClick={() => (last ? finish() : go(page + 1))}>
          {last ? t('onb.start') : t('onb.next')}
        </button>
      </div>
    </div>
  );
}
