"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  resetKey?: string;
};

type SectionItem = { title: string; index: number };

/**
 * Story / event translations have their own scrolling panel on desktop.
 * Navigate the panel's scroll position rather than scrolling the entire page.
 * Existing h2-h4 headings are supported; the editor's explicit chapter
 * marker is also recognised without needing a new database column.
 */
export default function StorySectionReader({ children, resetKey = "" }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const headingsRef = useRef<HTMLElement[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const updateActive = useCallback(() => {
    const panel = scrollRef.current;
    const headings = headingsRef.current;
    if (!panel || headings.length === 0) return;

    // If the panel itself doesn't scroll (tablet / mobile layouts), use
    // document viewport coordinates for the same section tracking.
    const panelScrolls = panel.scrollHeight > panel.clientHeight + 4 &&
      getComputedStyle(panel).overflowY !== "visible";
    const top = panelScrolls ? panel.getBoundingClientRect().top + 22 : 110;
    let current = 0;

    headings.forEach((heading, index) => {
      if (heading.getBoundingClientRect().top <= top) current = index;
    });
    setActiveIndex((previous) => previous === current ? previous : current);
  }, []);

  useEffect(() => {
    const panel = scrollRef.current;
    if (!panel) return;

    const candidates = Array.from(
      panel.querySelectorAll<HTMLElement>(
        ".translation-body h2, .translation-body h3, .translation-body h4, " +
        ".translation-body [data-story-section], .translation-body .story-section-heading, " +
        ".translation-scroll-panel > div > section > .story-translation-title"
      )
    );
    const seen = new Set<HTMLElement>();
    const headings = candidates.filter((element) => {
      if (seen.has(element)) return false;
      seen.add(element);
      if (!element.textContent?.trim()) return false;
      // Do not direct readers into closed 'more' accordions.
      return !element.closest("details.story-more:not([open])");
    });

    headingsRef.current = headings;
    setSections(headings.map((node, index) => ({
      title: (node.textContent || "").trim().replace(/\s+/g, " ").slice(0, 100),
      index,
    })));
    setExpanded(false);
    setActiveIndex(0);

    const onScroll = () => updateActive();
    panel.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    updateActive();

    return () => {
      panel.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      headingsRef.current = [];
    };
  }, [resetKey, updateActive]);

  function goTo(index: number) {
    const panel = scrollRef.current;
    const target = headingsRef.current[index];
    if (!panel || !target) return;

    const panelScrolls = panel.scrollHeight > panel.clientHeight + 4 &&
      getComputedStyle(panel).overflowY !== "visible";
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";

    if (panelScrolls) {
      // getBoundingClientRect accounts for preceding images and rich text.
      const offset = target.getBoundingClientRect().top - panel.getBoundingClientRect().top;
      panel.scrollTo({ top: panel.scrollTop + offset - 14, behavior });
    } else {
      target.scrollIntoView({ behavior, block: "start" });
    }
    setActiveIndex(index);
    setExpanded(false);
  }

  return (
    <>
      {sections.length > 1 ? (
        <nav className="story-section-nav" aria-label="본문 구간 이동">
          <div className="story-section-nav-bar">
            <button
              type="button"
              className="story-section-nav-toggle"
              aria-expanded={expanded}
              onClick={() => setExpanded((open) => !open)}
            >
              <span aria-hidden="true">☷</span> 목차 <span className="story-section-nav-count">{sections.length}</span>
            </button>
            <span className="story-section-nav-current" title={sections[activeIndex]?.title}>
              {sections[activeIndex]?.title || "구간 선택"}
            </span>
            <div className="story-section-nav-arrows">
              <button type="button" onClick={() => goTo(activeIndex - 1)} disabled={activeIndex === 0} aria-label="이전 구간" title="이전 구간">↑</button>
              <button type="button" onClick={() => goTo(activeIndex + 1)} disabled={activeIndex >= sections.length - 1} aria-label="다음 구간" title="다음 구간">↓</button>
            </div>
          </div>
          {expanded ? (
            <div className="story-section-nav-list" aria-label="구간 목록">
              {sections.map(({ title, index }) => (
                <button
                  key={index}
                  type="button"
                  className={`story-section-nav-item${activeIndex === index ? " is-active" : ""}`}
                  aria-current={activeIndex === index ? "location" : undefined}
                  onClick={() => goTo(index)}
                  title={title}
                >
                  <span className="story-section-nav-item-number">{index + 1}</span>
                  <span className="story-section-nav-item-label">{title}</span>
                </button>
              ))}
            </div>
          ) : null}
        </nav>
      ) : null}
      <div className="translation-scroll-panel" ref={scrollRef}>{children}</div>
    </>
  );
}
