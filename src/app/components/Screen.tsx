import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../i18n';
import { haptic } from '../ui/haptics';
import { Icon, type IconName } from '../ui/icons';
import { navigate, TABS, type Tab } from '../router';

const scrollMemory = new Map<string, number>();

interface ScreenProps {
  /** Title shown in the navigation bar (and as the large title). */
  title: string;
  /** Show an iOS-style large title at the top of the content that collapses on scroll. */
  large?: boolean;
  /** Extra content under the large title. */
  largeExtra?: ComponentChildren;
  /** Back button: label of the previous screen. */
  back?: { label: string; onClick: () => void };
  /** Buttons on the right of the navigation bar. */
  actions?: ComponentChildren;
  /** Leaves room for the tab bar. */
  tabbed?: boolean;
  /** Remembers the scroll position under this key while the app is open. */
  scrollKey?: string;
  className?: string;
  children: ComponentChildren;
}

/** A screen: translucent navigation bar + its own scrolling content area. */
export function Screen({ title, large, largeExtra, back, actions, tabbed, scrollKey, className = '', children }: ScreenProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [y, setY] = useState(0);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && scrollKey) el.scrollTop = scrollMemory.get(scrollKey) ?? 0;
  }, []);
  const onScroll = () => {
    const top = scroller.current?.scrollTop ?? 0;
    if (scrollKey) scrollMemory.set(scrollKey, top);
    const bucket = top <= 2 ? 0 : top < 44 ? 1 : 2;
    if (bucket !== y) setY(bucket);
  };
  const showTitle = !large || y === 2;
  return (
    <div class={`screen ${tabbed ? 'screen-tabbed' : ''} ${className}`}>
      <header class={`navbar ${y ? 'navbar-scrolled' : ''}`}>
        <div class="navbar-side">
          {back && (
            <button class="nav-back" onClick={back.onClick} aria-label={t('nav.back')}>
              <Icon name="back" size={26} stroke={2.4} />
              <span class="nav-back-label">{back.label}</span>
            </button>
          )}
        </div>
        <div class={`navbar-title ${showTitle ? '' : 'is-hidden'}`} aria-hidden={!showTitle}>
          {title}
        </div>
        <div class="navbar-side navbar-actions">{actions}</div>
      </header>
      <div class="scroll" ref={scroller} onScroll={onScroll}>
        {large && (
          <div class="large-title">
            <h1>{title}</h1>
            {largeExtra}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/** Round icon button for navigation bars. */
export function NavButton({ icon, label, onClick, active }: { icon: IconName; label: string; onClick: () => void; active?: boolean }) {
  return (
    <button class={`nav-btn ${active ? 'is-active' : ''}`} onClick={onClick} aria-label={label} title={label}>
      <Icon name={icon} size={24} />
    </button>
  );
}

const TAB_ITEMS: { tab: Tab; icon: IconName; label: string }[] = [
  { tab: '', icon: 'grid', label: 'nav.cases' },
  { tab: 'fichas', icon: 'card', label: 'nav.fichas' },
  { tab: 'logros', icon: 'trophy', label: 'nav.achievements' },
  { tab: 'ajustes', icon: 'gear', label: 'nav.settings' },
];

/** Bottom tab bar for the root screens. */
export function TabBar({ current, badges }: { current: string; badges?: Partial<Record<Tab, boolean>> }) {
  return (
    <nav class="tabbar" aria-label={t('nav.tabs')}>
      {TAB_ITEMS.map((it) => {
        const on = current === it.tab;
        return (
          <button
            key={it.tab}
            class={`tab-item ${on ? 'is-on' : ''}`}
            aria-current={on ? 'page' : undefined}
            onClick={() => {
              if (on) return;
              haptic('selection');
              navigate(it.tab, { replace: true });
            }}
          >
            <span class="tab-icon">
              <Icon name={it.icon} size={25} stroke={on ? 2.3 : 1.9} />
              {badges?.[it.tab] && <span class="tab-badge" />}
            </span>
            <span class="tab-label">{t(it.label)}</span>
          </button>
        );
      })}
    </nav>
  );
}

export const isTab = (r: string) => (TABS as readonly string[]).includes(r);
