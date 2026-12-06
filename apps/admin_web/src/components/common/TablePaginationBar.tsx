'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';

function findVerticalScrollParent(el: HTMLElement | null): HTMLElement | null {
  let cur = el?.parentElement ?? null;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 4) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Smoothly resets BOTH the inner list/table scroll container AND the outer viewport
 * right back to the exact top of the paginated list whenever the user switches pages.
 */
export function scrollPaginatedListToTop(paginationBarEl: HTMLElement | null): void {
  if (!paginationBarEl || typeof window === 'undefined') return;
  requestAnimationFrame(() => {
    const parent = paginationBarEl.parentElement;
    const prevSibling = paginationBarEl.previousElementSibling as HTMLElement | null;
    const container =
      paginationBarEl.closest<HTMLElement>('.panel-card, .bento-card, .enterprise-table-card, section') ||
      parent;

    // 1. Find inner scrollable table/list container (e.g. .enterprise-table-scroll) and reset it to top
    const innerScrollCandidates = [
      prevSibling?.matches('.enterprise-table-scroll, .table-wrap, .table-responsive') ? prevSibling : null,
      prevSibling?.querySelector<HTMLElement>('.enterprise-table-scroll, .table-wrap, .table-responsive') ?? null,
      container?.querySelector<HTMLElement>('.enterprise-table-scroll, .table-wrap, .table-responsive') ?? null,
    ];
    const innerScroll = innerScrollCandidates.find((el): el is HTMLElement => Boolean(el)) ?? null;
    if (innerScroll && innerScroll.scrollTop > 0) {
      innerScroll.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // 2. Align the outer viewport cleanly to the top of the list/table (with sticky topbar clearance)
    const targetTopEl = innerScroll || prevSibling || container;
    if (!targetTopEl) return;

    const scrollParent = findVerticalScrollParent(targetTopEl);
    if (scrollParent) {
      const pRect = scrollParent.getBoundingClientRect();
      const tRect = targetTopEl.getBoundingClientRect();
      const desiredTop = scrollParent.scrollTop + (tRect.top - pRect.top) - 18;
      scrollParent.scrollTo({ top: Math.max(0, desiredTop), behavior: 'smooth' });
    } else {
      const headerOffset = 88;
      const tRect = targetTopEl.getBoundingClientRect();
      const desiredY = window.scrollY + tRect.top - headerOffset;
      window.scrollTo({ top: Math.max(0, desiredY), behavior: 'smooth' });
    }
  });
}

export interface TablePaginationBarProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
  compact?: boolean;
}

export function useTablePagination<T>(items: T[], defaultPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedItems = useMemo(() => {
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize, totalPages]);

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
  };

  return {
    page: Math.min(page, totalPages),
    setPage,
    pageSize,
    setPageSize: handlePageSizeChange,
    totalItems,
    totalPages,
    paginatedItems,
  };
}

function buildPageWindow(current: number, total: number): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis-left');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < total - 1) pages.push('ellipsis-right');
  pages.push(total);
  return pages;
}

export function TablePaginationBar({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  itemLabel = 'bản ghi',
  compact = false,
}: TablePaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [jumpInput, setJumpInput] = useState(String(safePage));

  useEffect(() => {
    setJumpInput(String(safePage));
  }, [safePage]);

  const pageWindow = buildPageWindow(safePage, totalPages);

  const goToPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    onPageChange(clamped);
    scrollPaginatedListToTop(barRef.current);
  };

  const handleSizeChange = (nextSize: number) => {
    onPageSizeChange(nextSize);
    scrollPaginatedListToTop(barRef.current);
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpInput, 10);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    } else {
      setJumpInput(String(safePage));
    }
  };

  return (
    <div ref={barRef} className={`enterprise-pagination-bar ${compact ? 'is-compact' : ''}`}>
      <div className="enterprise-pagination-meta">
        <span>
          Hiển thị{' '}
          <strong className="font-mono" style={{ color: '#f8fafc' }}>
            {startIdx.toLocaleString('vi-VN')}–{endIdx.toLocaleString('vi-VN')}
          </strong>{' '}
          trên{' '}
          <strong className="font-mono" style={{ color: '#f6c453' }}>
            {totalItems.toLocaleString('vi-VN')}
          </strong>{' '}
          {itemLabel}
        </span>

        <label className="enterprise-pagesize-wrap">
          <span>Số dòng:</span>
          <select
            value={pageSize}
            onChange={(e) => handleSizeChange(Number(e.target.value))}
            className="enterprise-page-select font-mono"
            aria-label="Số dòng mỗi trang"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} / trang
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="enterprise-pagination-controls">
        <button
          type="button"
          className="enterprise-page-btn"
          disabled={safePage <= 1}
          onClick={() => goToPage(1)}
          title="Trang đầu"
        >
          «
        </button>
        <button
          type="button"
          className="enterprise-page-btn"
          disabled={safePage <= 1}
          onClick={() => goToPage(safePage - 1)}
          title="Trang trước"
        >
          ‹
        </button>

        {pageWindow.map((token) =>
          typeof token === 'number' ? (
            <button
              key={token}
              type="button"
              className={`enterprise-page-btn font-mono ${token === safePage ? 'is-active' : ''}`}
              onClick={() => goToPage(token)}
            >
              {token}
            </button>
          ) : (
            <span key={token} className="enterprise-page-ellipsis">
              …
            </span>
          ),
        )}

        <button
          type="button"
          className="enterprise-page-btn"
          disabled={safePage >= totalPages}
          onClick={() => goToPage(safePage + 1)}
          title="Trang kế"
        >
          ›
        </button>
        <button
          type="button"
          className="enterprise-page-btn"
          disabled={safePage >= totalPages}
          onClick={() => goToPage(totalPages)}
          title="Trang cuối"
        >
          »
        </button>

        {totalPages > 3 && (
          <form onSubmit={handleJumpSubmit} className="enterprise-page-jump">
            <span>Tới trang</span>
            <input
              type="text"
              inputMode="numeric"
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value.replace(/[^\d]/g, ''))}
              className="enterprise-page-jump-input font-mono"
              aria-label="Đi tới trang"
            />
            <span className="font-mono">/ {totalPages}</span>
          </form>
        )}
      </div>
    </div>
  );
}

