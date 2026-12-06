'use client';

import { useEffect } from 'react';

/**
 * Global zero-overhead horizontal scroll & click-drag enhancer for all `.sub-tab-bar` strips.
 * - Mouse wheel over an overflowing `.sub-tab-bar` scrolls left/right smoothly.
 * - Click-and-drag (> 6px) slides left/right with grabbing cursor without triggering accidental tab clicks.
 * - Clicking a partially clipped tab smoothly scrolls it into full view.
 */
export function HorizontalBarScroller() {
  useEffect(() => {
    let activeBar: HTMLElement | null = null;
    let startX = 0;
    let startScrollLeft = 0;
    let didDrag = false;
    let suppressClickUntil = 0;

    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      const bar = target?.closest<HTMLElement>('.sub-tab-bar');
      if (!bar) return;
      if (bar.scrollWidth <= bar.clientWidth + 2) return;

      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta === 0) return;

      const atLeftEdge = bar.scrollLeft <= 0 && delta < 0;
      const atRightEdge = bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 1 && delta > 0;
      if (atLeftEdge || atRightEdge) return;

      e.preventDefault();
      bar.scrollLeft += delta * 1.15;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      const bar = target?.closest<HTMLElement>('.sub-tab-bar');
      if (!bar || bar.scrollWidth <= bar.clientWidth + 2) return;

      activeBar = bar;
      startX = e.clientX;
      startScrollLeft = bar.scrollLeft;
      didDrag = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!activeBar) return;
      const dx = e.clientX - startX;
      if (!didDrag && Math.abs(dx) > 6) {
        didDrag = true;
        activeBar.classList.add('is-dragging');
      }
      if (didDrag) {
        e.preventDefault();
        activeBar.scrollLeft = startScrollLeft - dx;
      }
    };

    const finishDrag = () => {
      if (!activeBar) return;
      if (didDrag) {
        activeBar.classList.remove('is-dragging');
        suppressClickUntil = performance.now() + 180;
      }
      activeBar = null;
      didDrag = false;
    };

    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const target = e.target as HTMLElement | null;
      const btn = target?.closest<HTMLElement>('.sub-tab-bar .sub-tab-btn');
      if (btn) {
        btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    };

    document.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', finishDrag);
    window.addEventListener('blur', finishDrag);
    document.addEventListener('click', onClickCapture, true);

    return () => {
      document.removeEventListener('wheel', onWheel);
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', finishDrag);
      window.removeEventListener('blur', finishDrag);
      document.removeEventListener('click', onClickCapture, true);
    };
  }, []);

  return null;
}

