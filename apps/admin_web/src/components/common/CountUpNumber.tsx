'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getAdminPreferences, subscribeAdminPreferences } from '../../lib/admin-settings-store';

export function isMotionDisabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  return !getAdminPreferences().smoothMotionEnabled;
}

/**
 * Balanced ease-out curve (power 2.3) so numbers roll visibly & smoothly from 0 -> n
 * without snapping 90% of the way in the first 300ms.
 */
function easeOutMetric(t: number): number {
  return 1 - Math.pow(1 - t, 2.3);
}

/**
 * Smooth 60fps progress (0 -> 1) triggered on mount or whenever resetKey changes.
 * Respects both OS prefers-reduced-motion and Admin Settings smoothMotionEnabled preference.
 */
export function useCountUpProgress(durationMs = 1550, resetKey?: unknown): number {
  const [progress, setProgress] = useState<number>(() => (isMotionDisabled() ? 1 : 0));

  useEffect(() => {
    if (isMotionDisabled()) {
      setProgress(1);
      return;
    }

    let rafId = 0;
    let startTs: number | null = null;
    let cancelled = false;
    setProgress(0);

    const tick = (now: number) => {
      if (cancelled) return;
      if (startTs === null) startTs = now;
      const elapsed = now - startTs;
      const linear = Math.min(1, elapsed / durationMs);
      if (linear < 1) {
        setProgress(easeOutMetric(linear));
        rafId = window.requestAnimationFrame(tick);
      } else {
        setProgress(1);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [durationMs, resetKey]);

  return progress;
}

function formatLikeToken(originalToken: string, value: number): string {
  const hasCommaThousands = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(originalToken);
  const hasDotThousands = /^\d{1,3}(\.\d{3})+$/.test(originalToken);

  if (hasDotThousands) {
    return Math.round(value)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  if (hasCommaThousands) {
    const decMatch = originalToken.match(/\.(\d+)$/);
    const decimals = decMatch ? decMatch[1]!.length : 0;
    const fixed = decimals > 0 ? value.toFixed(decimals) : Math.round(value).toString();
    const parts = fixed.split('.');
    parts[0] = parts[0]!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  const decMatch = originalToken.match(/\.(\d+)$/);
  if (decMatch) {
    return value.toFixed(decMatch[1]!.length);
  }

  return Math.round(value).toString();
}

function parseTokenNumber(token: string): number | null {
  if (/^\d{1,3}(\.\d{3})+$/.test(token)) {
    const n = Number(token.replace(/\./g, ''));
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(token.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

// Strings that represent identifiers, telemetry addresses, phones, bank accounts, or timestamps — NEVER animate these
const HARD_SKIP_STRING_RE =
  /(@|https?:\/\/|sha256:|\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b|\b0\d{8,10}\b|\+84\d{7,}|[0-9a-f]{8}-[0-9a-f]{4}-)/i;

const NON_METRIC_TOKEN_CONTEXT_RE =
  /(\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}(:\d{2})?\b|\bv\d+(\.\d+)*\b|[A-Z]{2,}-\d+|\bT-\d+h\b|\b\d+v\d+\b|\bL[0-9]\b|\bS[0-9]\b|\bQ[1-4]\b|#[0-9]+)/;

const NUMBER_TOKEN_RE =
  /(?<![A-Za-z0-9#:-])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{1,3}(?:\.\d{3})+|\d+(?:\.\d+)?)(?![A-Za-z0-9:-]*\d)/g;

function shouldAnimateToken(match: string, offset: number, full: string): number | null {
  // Never animate unformatted 8+ digit raw IDs / bank account numbers / game UIDs
  if (/^\d{8,}$/.test(match)) return null;
  // Never animate leading-zero codes like "01", "004" unless decimal "0.002"
  if (/^0\d+/.test(match)) return null;

  const before = full.slice(Math.max(0, offset - 4), offset);
  const after = full.slice(offset + match.length, offset + match.length + 5);

  if (/[/:vV_#@-]$/.test(before)) return null;
  if (/^[/:_@]/.test(after) || /^v\d/i.test(after)) return null;
  // Skip "Top 1", "Top 2", "Top 3", "Hạng 1", "Lv.4", "Gate 02", "Cấp 1", "Mùa 1", "Tuần 6"
  if (/(Top|Hạng|Lv\.|Gate|Cấp|Mùa|Tuần|Nhóm|Lần|Ván|Bậc)\s*$/i.test(before)) return null;

  const target = parseTokenNumber(match);
  if (target === null || target <= 0) return null;

  // Skip calendar years like 2024..2035 unless explicitly paired with a metric unit
  if (target >= 2020 && target <= 2035 && !/^\s*(V|đ|VNĐ|pts|%|k|TK|giải|trận)/i.test(after)) {
    return null;
  }

  return target;
}

function hasNonZeroMetric(raw: string): boolean {
  if (!raw || raw.length > 90 || !/\d/.test(raw)) return false;
  if (HARD_SKIP_STRING_RE.test(raw)) return false;
  if (
    NON_METRIC_TOKEN_CONTEXT_RE.test(raw) &&
    !/[%Vđ]|pts|giải|trận|người|đội|hồ sơ|active|cổng|events|tk|phiên|mục|lệnh|node|tuổi|ngày/i.test(raw)
  ) {
    return false;
  }

  let found = false;
  raw.replace(NUMBER_TOKEN_RE, (match, _g1, offset: number, full: string) => {
    if (shouldAnimateToken(match, offset, full) !== null) {
      found = true;
    }
    return match;
  });
  return found;
}

export function animateMetricString(raw: string | number, progress: number): string {
  const text = String(raw);
  if (progress >= 0.999) return text;
  if (HARD_SKIP_STRING_RE.test(text)) return text;

  return text.replace(NUMBER_TOKEN_RE, (match, _g1, offset: number, full: string) => {
    const target = shouldAnimateToken(match, offset, full);
    if (target === null) return match;
    const current = target * progress;
    return formatLikeToken(match, current);
  });
}

export function CountUpText({
  value,
  durationMs = 1550,
}: {
  value: string | number;
  durationMs?: number;
}) {
  const progress = useCountUpProgress(durationMs, value);
  return <>{animateMetricString(value, progress)}</>;
}

// Broad semantic containers whose numeric values across ALL 13 Admin pages should roll from 0 -> n
const METRIC_SCOPE_SELECTOR = [
  '.kpi-card',
  '.fin-kpi-card',
  '.bento-analytics-section',
  '.bento-card',
  '.bento-chart-card',
  '.season-hero-card',
  '.season-fund-card',
  '.plan-detail-panel',
  '.frame-vault-card',
  '.enterprise-data-table tbody td.font-mono',
  '.expand-kv > strong',
  '.prop-row > strong',
  '.badge-pill',
  '.font-mono',
  'svg text',
  'svg tspan',
  '[data-countup="true"]',
].join(', ');

const EXCLUDED_ANCESTOR_SELECTOR =
  '[data-react-countup="true"], .tvp-scroll-wait, script, style, input, textarea, select, option, code, .bento-pill-btn, .bento-scope-btn, .enterprise-pagination-bar, .admin-header, .live-ticker-bar, [role="tooltip"], .help-popover-card, .bento-tooltip, .bento-hover-tooltip, .bento-chart-tooltip, .bento-hover-readout, .chart-point-floating-hud, .bento-hover-metrics';

// 4-Tier Choreographed Motion Selectors
const TIER_1_SELECTOR = '.bento-command-bar, .sub-tab-bar';
const TIER_2_SELECTOR = '.kpi-card, .fin-kpi-card';
const TIER_3_SELECTOR = '.bento-card, .bento-chart-card';
const TIER_4_SELECTOR =
  '.panel-card, .gate-card, .control-card, .game-profile-card, .frame-vault-card, .season-hero-card, .season-fund-card, .plan-detail-panel';
const TABLE_ROW_SELECTOR = '.enterprise-data-table > tbody > tr:not(.enterprise-expand-row)';

interface ActiveMetricJob {
  textNode: Text;
  targetRaw: string;
  startTs: number;
  durationMs: number;
}

function isPurelyMetricReadout(raw: string, parentEl: Element): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 72) return false;
  // Pure number / ratio / unit readout (e.g., "12", "100%", "18,400 V", "2 / 3 Active", "98.4%", "148 Giải")
  const hasExplicitUnit =
    /^[\s▲▼✓+•-]*(?:\d[\d,.]*)(?:\s*\/\s*\d[\d,.]*k?)?\s*(%|V|đ|VNĐ|pts|k|ms|s|GB|MB|TK|Giải|Trận|Người|Đội|Hồ sơ|Cổng|Active|events|phiên|lệnh|Node|tuổi|ngày|Chuẩn|Mục|Peak|Escrow)?[\s)]*$/i.test(
      trimmed,
    );
  if (hasExplicitUnit) return true;

  // Or inside dedicated metric / SVG readout nodes
  if (
    parentEl.matches(
      '.kpi-value, .fin-kpi-value, .s-value, .bento-metric-val, .m-val, .d-val, .r-val, .pillar-pct, .d-spec-val, .d-spec-pct, .badge-pill, .pool-amount, .fund-amount, text, tspan, [data-countup="true"]',
    )
  ) {
    return true;
  }

  // Or bold/mono numeric display with clear metric unit anywhere in short string
  if (
    parentEl.matches('strong, .font-mono, td.font-mono') &&
    /(%| V\b| đ\b| VNĐ\b|pts\b|giải\b|trận\b|người\b|đội\b|hồ sơ\b|phiên\b|tuổi\b|ngày\b)/i.test(trimmed)
  ) {
    return true;
  }

  return false;
}

/**
 * Unified TVP Page Motion & Full-Coverage 0 -> n Count-Up Orchestrator:
 * - TreeWalker covers KPIs, Bento charts, SVG <text>, sub-tab badges, Pricing pools,
 *   Season funds, Tax tables, and Account/Trust numeric readouts across ALL 13 pages.
 * - Single rAF loop with smooth 1.55s ease-out curve + race-proof Text.nodeValue locking.
 */
export function PageMetricAnimator({
  children,
  pageKey,
}: {
  children: React.ReactNode;
  pageKey: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [motionEnabled, setMotionEnabled] = useState<boolean>(() => !isMotionDisabled());

  useEffect(() => {
    const unsub = subscribeAdminPreferences((prefs) => {
      const reducedByOs =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const enabled = prefs.smoothMotionEnabled && !reducedByOs;
      setMotionEnabled(enabled);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('tvp-reduced-motion', !enabled);
      }
    });
    return unsub;
  }, []);

  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root || !motionEnabled) return;

    const scrollContainer = root.closest('.admin-body') as HTMLElement | null;
    const activeJobs = new Map<Text, ActiveMetricJob>();
    const completedRaw = new WeakMap<Text, string>();
    const stagedElements = new WeakSet<Element>();
    let loopRafId = 0;

    const runLoop = (now: number) => {
      loopRafId = 0;
      if (activeJobs.size === 0) return;

      for (const [textNode, job] of activeJobs.entries()) {
        if (!textNode.isConnected) {
          activeJobs.delete(textNode);
          continue;
        }
        const elapsed = Math.max(0, now - job.startTs);
        const linear = Math.min(1, elapsed / job.durationMs);
        if (linear >= 1) {
          textNode.nodeValue = job.targetRaw;
          completedRaw.set(textNode, job.targetRaw);
          activeJobs.delete(textNode);
        } else {
          const eased = easeOutMetric(linear);
          textNode.nodeValue = animateMetricString(job.targetRaw, eased);
        }
      }

      if (activeJobs.size > 0) {
        loopRafId = window.requestAnimationFrame(runLoop);
      }
    };

    const ensureLoopRunning = () => {
      if (!loopRafId && activeJobs.size > 0) {
        loopRafId = window.requestAnimationFrame(runLoop);
      }
    };

    const scanMetricsIn = (scope: Node) => {
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      let newlyQueued = 0;
      let current: Node | null = walker.nextNode();

      while (current) {
        const textNode = current as Text;
        current = walker.nextNode();

        if (activeJobs.has(textNode)) continue;
        const parentEl = textNode.parentElement;
        if (!parentEl) continue;
        if (parentEl.closest(EXCLUDED_ANCESTOR_SELECTOR)) continue;
        // Skip interactive table buttons & action controls except badge-pills
        if (parentEl.closest('button') && !parentEl.closest('.badge-pill')) continue;
        // Must be inside a metric/chart/stat semantic scope
        if (!parentEl.closest(METRIC_SCOPE_SELECTOR)) continue;

        const raw = textNode.nodeValue || '';
        const trimmed = raw.trim();
        if (!trimmed || completedRaw.get(textNode) === raw) continue;
        if (!isPurelyMetricReadout(trimmed, parentEl)) continue;
        if (!hasNonZeroMetric(trimmed)) {
          completedRaw.set(textNode, raw);
          continue;
        }

        const staggerMs = 90 + Math.min(newlyQueued * 28, 340);
        const now = performance.now();
        activeJobs.set(textNode, {
          textNode,
          targetRaw: raw,
          startTs: now + staggerMs,
          durationMs: 1520,
        });
        textNode.nodeValue = animateMetricString(raw, 0);
        newlyQueued += 1;
      }

      ensureLoopRunning();
    };

    // Feature #4: IntersectionObserver for below-the-fold Viewport Scroll-Reveal + synced count-up
    const revealObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              let batchIdx = 0;
              entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const el = entry.target as HTMLElement;
                revealObserver?.unobserve(el);
                el.style.setProperty('--tvp-delay', `${Math.min(batchIdx * 85, 340)}ms`);
                el.classList.remove('tvp-scroll-wait');
                el.classList.add('tvp-scroll-visible');
                batchIdx += 1;
                scanMetricsIn(el);
              });
            },
            {
              root: scrollContainer,
              rootMargin: '0px 0px 24px 0px',
              threshold: 0.05,
            },
          )
        : null;

    const getViewportBottom = () => {
      if (scrollContainer) {
        return scrollContainer.getBoundingClientRect().bottom;
      }
      return typeof window !== 'undefined' ? window.innerHeight : 900;
    };

    const stageMotionIn = (scope: ParentNode, isSubTabSwitch: boolean) => {
      const vpBottom = getViewportBottom();

      const applyTier = (
        selector: string,
        baseDelay: number,
        stepDelay: number,
        maxDelay: number,
        animClass: string,
        allowScrollReveal: boolean,
        limitCount?: number,
      ) => {
        const nodes = Array.from(scope.querySelectorAll(selector));
        const capped = limitCount ? nodes.slice(0, limitCount) : nodes;
        let idx = 0;

        capped.forEach((node) => {
          if (stagedElements.has(node)) return;
          if (node.closest('.modal-overlay, .modal-backdrop, .quick-inspector-drawer')) return;
          stagedElements.add(node);

          const htmlEl = node as HTMLElement;
          const rect = htmlEl.getBoundingClientRect();
          const isBelowFold = allowScrollReveal && !isSubTabSwitch && revealObserver !== null && rect.top > vpBottom + 16;

          if (isBelowFold) {
            htmlEl.classList.add('tvp-scroll-wait');
            revealObserver!.observe(htmlEl);
          } else {
            const delay = Math.min(baseDelay + idx * stepDelay, maxDelay);
            htmlEl.style.setProperty('--tvp-delay', `${delay}ms`);
            htmlEl.classList.add(isSubTabSwitch ? 'tvp-subtab-enter' : animClass);
            idx += 1;
          }
        });
      };

      applyTier(TIER_1_SELECTOR, 0, 70, 140, 'tvp-enter-slide-down', false);
      applyTier(TIER_2_SELECTOR, 80, 80, 420, 'tvp-enter-lift', true);
      applyTier(TIER_3_SELECTOR, 180, 100, 560, 'tvp-enter-lift', true);
      applyTier(TIER_4_SELECTOR, 260, 85, 620, 'tvp-enter-lift', true);
      applyTier(TABLE_ROW_SELECTOR, 300, 42, 860, 'tvp-enter-row', false, 14);
    };

    stageMotionIn(root, false);
    scanMetricsIn(root);

    // Count-up MUST only run on page transition (initial mount + initial fast hydration)
    // or an explicit sub-tab click — NEVER on pointer hover / chart hover tooltips.
    let allowCountUpUntil = performance.now() + 900;

    const handleSubTabClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (target.closest('.sub-tab-bar button, .sub-tab-btn')) {
        allowCountUpUntil = performance.now() + 500;
      }
    };
    root.addEventListener('click', handleSubTabClick, true);

    let debounceTimer = 0;
    const observer = new MutationObserver((mutations) => {
      // Outside the page-transition / sub-tab-switch window, ignore DOM churn (e.g. hover tooltips)
      if (performance.now() > allowCountUpUntil) return;

      const hasAddedElements = mutations.some((m) => {
        if (m.type !== 'childList') return false;
        const targetEl = m.target instanceof Element ? m.target : m.target.parentElement;
        if (targetEl?.closest('.bento-stage-viewport, [role="tooltip"], .help-popover-card')) {
          return false;
        }
        return Array.from(m.addedNodes).some((n) => n.nodeType === Node.ELEMENT_NODE);
      });
      if (!hasAddedElements) return;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (performance.now() > allowCountUpUntil) return;
        stageMotionIn(root, true);
        scanMetricsIn(root);
      }, 28);
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      root.removeEventListener('click', handleSubTabClick, true);
      observer.disconnect();
      revealObserver?.disconnect();
      if (loopRafId) window.cancelAnimationFrame(loopRafId);
      for (const job of activeJobs.values()) {
        if (job.textNode.isConnected) {
          job.textNode.nodeValue = job.targetRaw;
        }
      }
      activeJobs.clear();
    };
  }, [pageKey, motionEnabled]);

  return (
    <div ref={containerRef} className={`admin-tab-transition ${motionEnabled ? 'tvp-motion-active' : ''}`}>
      {motionEnabled && <div className="tvp-page-sweep" aria-hidden="true" />}
      {children}
    </div>
  );
}
