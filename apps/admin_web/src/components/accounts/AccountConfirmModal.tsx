'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ConfirmActionRequest } from './accounts-types';

interface AccountConfirmModalProps {
  request: ConfirmActionRequest | null;
  onClose: () => void;
}

export function AccountConfirmModal({ request, onClose }: AccountConfirmModalProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (request) {
      setReason(request.defaultReason ?? '');
      setErrorMsg(null);
      setBusy(false);
    }
  }, [request]);

  if (!request || typeof document === 'undefined') return null;

  const isDanger = request.severity === 'danger';
  const accent = isDanger ? '#ff2a5f' : '#ffc300';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (request.requireReason && trimmed.length < 4) {
      setErrorMsg('Vui lòng nhập lý do tối thiểu 4 ký tự để lưu nhật ký kiểm toán.');
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      await request.onConfirm(trimmed);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Thao tác thất bại.');
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div
        className="modal-card"
        style={{
          maxWidth: '520px',
          borderColor: `${accent}66`,
          boxShadow: `0 24px 64px rgba(0,0,0,0.78), 0 0 28px ${accent}22`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <div className="font-mono" style={{ fontSize: '10.5px', color: accent, fontWeight: 800, letterSpacing: '0.06em' }}>
              {isDanger ? '⚠️ XÁC NHẬN THAO TÁC RỦI RO CAO' : '🛡️ XÁC NHẬN THAO TÁC QUẢN TRỊ'}
            </div>
            <h3 style={{ margin: '4px 0 0', fontSize: '16px', color: '#f8fafc' }}>{request.title}</h3>
          </div>
          <button type="button" className="btn-icon-sm" disabled={busy} onClick={onClose}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: `${accent}12`,
                border: `1px solid ${accent}44`,
                fontSize: '12.5px',
                color: '#f8fafc',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '6px' }}>Đối tượng tác động: {request.targetLabel}</div>
              <ul style={{ margin: 0, paddingLeft: '18px', color: '#cbd5e1', fontSize: '12px', lineHeight: 1.5 }}>
                {request.impactBullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: '#cbd5e1' }}>
              <span>
                Lý do thực hiện {request.requireReason && <strong style={{ color: '#ff2a5f' }}>* (bắt buộc)</strong>}
              </span>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ghi rõ căn cứ xử lý để lưu bất biến vào Nhật ký kiểm toán..."
                className="expand-audit-input"
                style={{ width: '100%', height: 'auto', padding: '10px 12px', resize: 'vertical' }}
                autoFocus
              />
            </label>

            {errorMsg && (
              <div style={{ fontSize: '12px', color: '#ff4d79', fontWeight: 600 }}>
                ⛔ {errorMsg}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={busy}
              style={{
                background: isDanger
                  ? 'linear-gradient(135deg, #b91c1c, #ff1e4d)'
                  : 'linear-gradient(135deg, #b45309, #f59e0b)',
                borderColor: `${accent}88`,
              }}
            >
              {busy ? 'Đang xử lý...' : request.confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

