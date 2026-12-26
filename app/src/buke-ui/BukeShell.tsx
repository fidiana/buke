import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { logo, tabFood, tabGoals, tabToday } from './icons';

const TABS = [
  { name: 'Today', icon: tabToday },
  { name: 'Food', icon: tabFood },
  { name: 'Goals', icon: tabGoals },
];

const TAB_EDGE = 'M0 51.5C8 51.5 10 47 12 40L17 14C19 5 24 1.5 32 1.5H102C110 1.5 115 5 117 14L122 40C124 47 126 51.5 134 51.5';
const TAB_FILL = 'M0 53V51.5' + TAB_EDGE.slice('M0 51.5'.length) + 'V53Z';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type EmblaOptions = NonNullable<Parameters<typeof useEmblaCarousel>[0]>;

interface Props {
  date: string;
  today: ReactNode;
  food: ReactNode;
  goals: ReactNode;
  page?: number;
  onPageChange?: (page: number) => void;
  /** Makes the date a button, for choosing another day. */
  onDateClick?: () => void;
}

/** Header, the three folder tabs, and the pages you swipe between. */
export function BukeShell({ date, today, food, goals, page = 0, onPageChange, onDateClick }: Props) {
  // Kept the same between renders: Embla restarts whenever its options change.
  const [options] = useState<EmblaOptions>(() => ({
    startIndex: page,
    containScroll: 'trimSnaps',
    duration: 20,
    // Let people select text in the search box without swiping the page.
    watchDrag: (_, event) => !(event.target instanceof HTMLInputElement),
  }));
  const [emblaRef, embla] = useEmblaCarousel(options);
  const [selected, setSelected] = useState(page);
  const slides = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    if (!embla) return;
    const onSelect = () => {
      setSelected(embla.selectedScrollSnap());
      onPageChange?.(embla.selectedScrollSnap());
    };
    embla.on('select', onSelect);
    return () => {
      embla.off('select', onSelect);
    };
  }, [embla, onPageChange]);

  const goTo = useCallback((index: number) => embla?.scrollTo(index, reducedMotion()), [embla]);

  useEffect(() => {
    if (embla && embla.selectedScrollSnap() !== page) goTo(page);
  }, [embla, goTo, page]);

  // Keyboard and screen reader users only reach the page that is open.
  useEffect(() => {
    slides.current.forEach((slide, index) => {
      if (slide) slide.inert = index !== selected;
    });
  }, [selected]);

  return (
    <div className="bk-app">
      <header className="bk-header">
        <div className="bk-brand">
          <img src={logo} alt="" />
          <span>Bukë</span>
        </div>
        {onDateClick ? (
          <button type="button" className="bk-soft bk-date" aria-label={`${date}, choose another day`} onClick={onDateClick}>
            {date}
          </button>
        ) : (
          <span className="bk-soft">{date}</span>
        )}
      </header>

      <nav className="bk-tabs" aria-label="Pages">
        {TABS.map((tab, index) => (
          <button
            key={tab.name}
            type="button"
            className={`bk-tab bk-tab-${index}`}
            data-place={index === selected ? 'open' : index < selected ? 'before' : 'after'}
            aria-current={index === selected ? 'page' : undefined}
            style={{ zIndex: index === selected ? 4 : 3 - Math.abs(index - selected) }}
            onClick={() => goTo(index)}
          >
            <svg viewBox="0 0 134 53" preserveAspectRatio="none" aria-hidden="true">
              <path className="bk-tab-fill" d={TAB_FILL} />
              <path className="bk-tab-edge" d={TAB_EDGE} />
            </svg>
            <img src={tab.icon} alt="" />
            <span>{tab.name}</span>
          </button>
        ))}
      </nav>

      <main className="bk-panel" ref={emblaRef}>
        <div className="bk-track">
          {[today, food, goals].map((content, index) => (
            <section
              key={TABS[index].name}
              className="bk-page"
              aria-label={TABS[index].name}
              ref={(el) => {
                slides.current[index] = el;
              }}
            >
              {content}
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
