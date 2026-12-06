'use client';

import React, { useState, useRef, useEffect, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';

export interface HelpPopoverProps {
  title: string;
  summary?: string;
  bullets?: string[];
  align?: 'left' | 'right';
}

interface PopoverCoords {
  top: number;
  left: number;
  arrowLeft: number;
  placement: 'bottom' | 'top';
}

export function HelpPopover({
  title,
  summary,
  bullets = [],
  align = 'left',
}: HelpPopoverProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({
    top: 0,
    left: 0,
    arrowLeft: 20,
    placement: 'bottom',
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const handleMouseEnter = useCallback(() => {
    clearCloseTimer();
    setOpen(true);
  }, [clearCloseTimer]);

  const handleMouseLeave = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 90);
  }, [clearCloseTimer]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 14;
    const gap = 9;

    const cardWidth = cardRef.current?.offsetWidth || 316;
    const cardHeight = cardRef.current?.offsetHeight || 156;

    const triggerCenterX = rect.left + rect.width / 2;

    // Determine ideal horizontal position, then strictly clamp inside viewport
    let idealLeft =
      align === 'right' ? rect.right - cardWidth : triggerCenterX - 32;

    // If trigger is in the right 40% of the screen, prefer right-biased alignment so it doesn't hug the screen edge awkwardly
    if (triggerCenterX > vw * 0.62 && align !== 'right') {
      idealLeft = rect.right - cardWidth + 10;
    }

    const clampedLeft = Math.max(
      margin,
      Math.min(idealLeft, vw - cardWidth - margin)
    );

    const arrowLeft = Math.max(
      16,
      Math.min(triggerCenterX - clampedLeft, cardWidth - 16)
    );

    // Vertical placement: prefer below trigger, flip above if overflowing viewport bottom
    let placement: 'bottom' | 'top' = 'bottom';
    let top = rect.bottom + gap;
    if (top + cardHeight > vh - margin && rect.top - gap - cardHeight >= margin) {
      placement = 'top';
      top = rect.top - gap - cardHeight;
    } else if (top + cardHeight > vh - margin) {
      top = Math.max(margin, vh - cardHeight - margin);
    }

    setCoords({
      top,
      left: clampedLeft,
      arrowLeft,
      placement,
    });
  }, [align]);

  useLayoutEffect(() => {
    if (!open || !mounted) return;
    updatePosition();
    const rafId = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(rafId);
  }, [open, mounted, updatePosition, title, summary, bullets.length]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        cardRef.current &&
        !cardRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, updatePosition]);

  return (
    <div
      className="cyber-help-popover-wrap"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`cyber-help-trigger ${open ? 'active' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={`Thông tin hướng dẫn: ${title}`}
        aria-expanded={open}
      >
        ?
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            ref={cardRef}
            className={`cyber-help-card cyber-help-portal placement-${coords.placement}`}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
            }}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="cyber-help-arrow"
              style={{ left: `${coords.arrowLeft}px` }}
            />
            <div className="cyber-help-header">
              <span className="cyber-help-kicker">THÔNG TIN CHỨC NĂNG</span>
              <strong className="cyber-help-title">{title}</strong>
            </div>
            {summary && <p className="cyber-help-summary">{summary}</p>}
            {bullets.length > 0 && (
              <ul className="cyber-help-list">
                {bullets.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
