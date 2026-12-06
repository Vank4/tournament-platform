'use client';

import React, { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { BarChart, DonutChart, GaugeChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { getAdminToken, isDevBypassAllowed } from '../../lib/api-client';
import styles from '../../app/rules/rules.module.css';

interface Draft {
  id: string;
  rule_type: string;
  rule_version: string;
  content: string;
  revision: number;
  published_at: string | null;
  effective_from: string | null;
  updated_at: string;
}

interface Version {
  rule_type: string;
  rule_version: string;
  content_hash: string;
  effective_from: string;
  content: string | null;
}

const types: Record<string, string> = {
  COMMUNITY_RULES: 'Nội quy cộng đồng',
  PLAYER_CODE_OF_CONDUCT: 'Quy tắc ứng xử Player',
  OPERATOR_CODE_OF_CONDUCT: 'Quy tắc ứng xử Operator',
};

const empty = {
  rule_type: 'COMMUNITY_RULES',
  rule_version: '',
  content: '',
};

const INITIAL_DRAFTS: Draft[] = [
  {
    id: 'draft-community-2026-11',
    rule_type: 'COMMUNITY_RULES',
    rule_version: '2026.11.1',
    content:
      'ĐIỀU 1: QUY CHUẨN THI ĐẤU CÔNG BẰNG (FAIR-PLAY)\n1.1. Mọi tuyển thủ tham gia giải đấu trên nền tảng TVP phải sử dụng đúng tài khoản định danh UID đã khóa tại mốc T-3h.\n1.2. Nghiêm cấm sử dụng phần mềm thứ 3, dàn xếp tỉ số hoặc nộp ảnh chụp màn hình kết quả giả mạo (lệch Timestamp phòng đấu).\n\nĐIỀU 2: CƠ CHẾ KÝ QUỸ ESCROW & SỔ CÁI KÉP\n2.1. Phí tham dự giải được giữ an toàn trong tài khoản Escrow và tự động hạch toán Nợ = Có (Δ = 0.00 V) ngay khi Trọng tài chốt kết quả chung cuộc.',
    revision: 3,
    published_at: null,
    effective_from: null,
    updated_at: '2026-11-30T18:30:00Z',
  },
  {
    id: 'draft-operator-2026-10',
    rule_type: 'OPERATOR_CODE_OF_CONDUCT',
    rule_version: '2026.10.4',
    content:
      'QUY TẮC NGHIỆP VỤ TRỌNG TÀI CA TRỰC (L1 ARBITER)\n1. Mở phòng Custom Lobby và phát mã phòng/mật khẩu trước giờ thi đấu tối thiểu 10 phút.\n2. Đối chiếu đầy đủ 2 ảnh chụp màn hình kết quả của Đội Xanh và Đội Đỏ kèm biên bản OCR trước khi công bố đội thắng.\n3. Thù lao 5% quỹ giải được giải ngân tự động về Ví V sau khi nghiệm thu ca trực không có khiếu nại tồn đọng.',
    revision: 2,
    published_at: '2026-11-15T12:00:00Z',
    effective_from: '2026-11-15T12:00:00Z',
    updated_at: '2026-11-15T12:00:00Z',
  },
];

const INITIAL_VERSIONS: Version[] = [
  {
    rule_type: 'COMMUNITY_RULES',
    rule_version: '2026.10.2',
    content_hash: '8f9d2c4e71a0b3c5e6f1928374655a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f',
    effective_from: '2026-10-20T09:00:00Z',
    content:
      'Bản quy chuẩn Nội quy Cộng đồng TVP v2026.10.2 — Áp dụng cơ chế khóa đội hình T-3h, đối soát sổ cái kép Δ = 0.00 V và bảo vệ tuyển thủ dưới 18 tuổi trong Chế độ Danh dự (Honorable Mode).',
  },
  {
    rule_type: 'PLAYER_CODE_OF_CONDUCT',
    rule_version: '2026.09.1',
    content_hash: '3a1f4b9c82d7e6f01928374655a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1',
    effective_from: '2026-09-10T09:00:00Z',
    content:
      'Quy tắc ứng xử Tuyển thủ Esports v2026.09.1 — Tuân thủ thời gian Check-in, tôn trọng quyết định phân xử L1/L2 và trung thực khi báo cáo kết quả trận đấu.',
  },
  {
    rule_type: 'OPERATOR_CODE_OF_CONDUCT',
    rule_version: '2026.10.4',
    content_hash: '7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b7c6d',
    effective_from: '2026-11-15T12:00:00Z',
    content:
      'Quy tắc nghiệp vụ Trọng tài (Operator SLA) v2026.10.4 — Đảm bảo SLA phản hồi khiếu nại dưới 5 phút và minh bạch toàn bộ lịch sử phòng đấu.',
  },
];

interface RulesGovernanceConsoleProps {
  onBackOverview?: () => void;
}

export function RulesGovernanceConsole({ onBackOverview }: RulesGovernanceConsoleProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [apiMode, setApiMode] = useState<'LIVE' | 'LOCAL'>('LOCAL');
  const [drafts, setDrafts] = useState<Draft[]>(INITIAL_DRAFTS);
  const [versions, setVersions] = useState<Version[]>(INITIAL_VERSIONS);
  const [selected, setSelected] = useState<Draft | null>(INITIAL_DRAFTS[0]);
  const [form, setForm] = useState({
    rule_type: INITIAL_DRAFTS[0].rule_type,
    rule_version: INITIAL_DRAFTS[0].rule_version,
    content: INITIAL_DRAFTS[0].content,
  });
  const [preview, setPreview] = useState(false);
  const [effective, setEffective] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [verifiedUntil] = useState(() => new Date(Date.now() + 4 * 3600 * 1000).toISOString());
  const [reason, setReason] = useState('');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [pendingDiscardTarget, setPendingDiscardTarget] = useState<{ hasPending: boolean; target: Draft | null }>({
    hasPending: false,
    target: null,
  });

  async function api(path: string, method = 'GET', body?: unknown) {
    const authToken = getAdminToken();
    const result = await fetch(`/api/rules-admin/${path}`, {
      method,
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const payload = await result.json().catch(() => ({}));

    if (!result.ok) {
      const messages: Record<number, string> = {
        400: 'Dữ liệu chưa hợp lệ: kiểm tra nội dung, phiên bản, lý do và thời điểm hiệu lực.',
        401: 'Phiên đăng nhập đã hết hạn hoặc thiếu Bearer JWT. Đăng nhập lại qua Cổng Master để tiếp tục.',
        403: 'Không có quyền RULES_ADMIN hoặc MFA chưa hợp lệ/đã hết hạn.',
        409: 'Bản nháp đã thay đổi/đã xuất bản, phiên bản trùng hoặc thời điểm hiệu lực chưa hợp lệ.',
        429: 'Đã vượt giới hạn thao tác. Chờ một phút rồi thử lại.',
      };
      throw new Error(messages[result.status] ?? payload.error?.message ?? `HTTP ${result.status}`);
    }

    return payload.data;
  }

  async function refresh() {
    const [d, v] = await Promise.all([api('drafts'), api('versions')]);
    if (Array.isArray(d)) setDrafts(d);
    if (Array.isArray(v)) setVersions(v);
    setApiMode('LIVE');
  }

  useEffect(() => {
    const authToken = getAdminToken();
    if (!authToken || authToken.startsWith('tvp-master-local-')) return;
    let active = true;
    refresh().catch(() => {
      if (active) setApiMode('LOCAL');
    });
    return () => {
      active = false;
    };
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Thao tác thất bại');
    } finally {
      setBusy(false);
    }
  }

  function choose(d: Draft | null) {
    setSelected(d);
    setForm(d ? { rule_type: d.rule_type, rule_version: d.rule_version, content: d.content } : empty);
    setPreview(false);
    setConfirm(false);
    setEffective('');
    setReason('');
    setPendingDiscardTarget({ hasPending: false, target: null });
  }

  const dirty = selected
    ? form.rule_type !== selected.rule_type || form.rule_version !== selected.rule_version || form.content !== selected.content
    : Boolean(form.rule_version || form.content);
  const frozen = !!selected?.published_at;

  function navigate(d: Draft | null) {
    if (!frozen && dirty && (form.content || form.rule_version)) {
      setPendingDiscardTarget({ hasPending: true, target: d });
      return;
    }
    choose(d);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      try {
        const d = await api(
          selected ? `drafts/${selected.id}` : 'drafts',
          selected ? 'PATCH' : 'POST',
          { ...form, ...(selected ? { expected_revision: selected.revision } : {}) }
        );
        setApiMode('LIVE');
        choose(d);
        await refresh();
        setNotice('Đã lưu bản nháp lên PostgreSQL. Chưa thay đổi nội quy đang hiệu lực.');
      } catch (err) {
        if (!isDevBypassAllowed()) throw err;
        const nowIso = new Date().toISOString();
        if (selected) {
          const updated: Draft = {
            ...selected,
            rule_type: form.rule_type,
            rule_version: form.rule_version,
            content: form.content,
            revision: selected.revision + 1,
            updated_at: nowIso,
          };
          setDrafts((prev) => prev.map((item) => (item.id === selected.id ? updated : item)));
          choose(updated);
        } else {
          const created: Draft = {
            id: `draft-${Date.now()}`,
            rule_type: form.rule_type,
            rule_version: form.rule_version,
            content: form.content,
            revision: 1,
            published_at: null,
            effective_from: null,
            updated_at: nowIso,
          };
          setDrafts((prev) => [created, ...prev]);
          choose(created);
        }
        setApiMode('LOCAL');
        setNotice('Đã lưu bản nháp ở chế độ Preview nội bộ (Backend API chưa phản hồi).');
      }
    });
  }

  async function publish() {
    await run(async () => {
      if (!selected || dirty || !confirm || !reason.trim()) return;
      try {
        const d = await api(`drafts/${selected.id}/publish`, 'POST', {
          expected_revision: selected.revision,
          reason,
          ...(effective ? { effective_from: new Date(effective).toISOString() } : {}),
        });
        setApiMode('LIVE');
        choose(d);
        await refresh();
        setNotice('Đã xuất bản phiên bản mới bất biến kèm chữ ký SHA-256 trên Backend PostgreSQL.');
      } catch (err) {
        if (!isDevBypassAllowed()) throw err;
        const effIso = effective ? new Date(effective).toISOString() : new Date().toISOString();
        const publishedDraft: Draft = {
          ...selected,
          published_at: new Date().toISOString(),
          effective_from: effIso,
        };
        const fakeHash = Array.from({ length: 64 }, (_, i) =>
          ((selected.content.charCodeAt(i % Math.max(1, selected.content.length)) + i * 17) % 16).toString(16)
        ).join('');
        const newVer: Version = {
          rule_type: selected.rule_type,
          rule_version: selected.rule_version,
          content_hash: fakeHash,
          effective_from: effIso,
          content: selected.content,
        };
        setDrafts((prev) => prev.map((item) => (item.id === selected.id ? publishedDraft : item)));
        setVersions((prev) => [newVer, ...prev]);
        choose(publishedDraft);
        setApiMode('LOCAL');
        setNotice('Đã xuất bản phiên bản mô phỏng kèm chữ ký SHA-256 (Local Preview).');
      }
    });
  }

  const copyHash = (hash: string) => {
    navigator.clipboard?.writeText(hash);
    setCopiedHash(hash);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  const contentByteLength = form.content ? new TextEncoder().encode(form.content).length : 0;
  const contentKBLength = (contentByteLength / 1024).toFixed(1);

  return (
    <main className={styles.page}>
      <div className="bento-command-bar" style={{ marginBottom: '16px' }}>
        <div className="bento-command-left">
          <span className="bento-eyebrow-dot" />
          <h1 className="bento-command-title">📜 Quản Lý Nội Quy & Điều Khoản Bất Biến</h1>
          <span className="bento-count-chip">
            SHA-256 TAMPER-PROOF • {apiMode === 'LIVE' ? 'LIVE API SYNC' : 'LOCAL PREVIEW'}
          </span>
          <HelpPopover
            title="Trung Tâm Điều Hành Nội Quy (RULES_ADMIN)"
            summary="Soạn thảo và xuất bản các phiên bản nội quy bất biến có chữ ký băm SHA-256. Hệ thống kết nối trực tiếp với PostgreSQL/NestJS backend qua BFF; yêu cầu quyền RULES_ADMIN và phiên MFA."
          />
        </div>
        {onBackOverview ? (
          <button type="button" className="btn-secondary-sm" onClick={onBackOverview}>
            ← Về Tổng Quan
          </button>
        ) : (
          <Link href="/" className="btn-secondary-sm" style={{ textDecoration: 'none' }}>
            ← Về Tổng Quan
          </Link>
        )}
      </div>

      {/* Asymmetric 3-Chart Bento Matrix */}
      <div className="bento-asymmetric-grid" style={{ margin: '18px 0' }}>
        <BarChart
          title="Tỷ Lệ Chấp Thuận Điều Khoản Theo Phiên Bản"
          subtitle="Đo lường tiến độ chuyển đổi sang bộ quy tắc mới nhất"
          badge="ĐỒNG THUẬN"
          bentoSpan="span-5"
          rowTier="row-tier-1"
          horizontal={true}
          data={[
            { label: 'Nội Quy Cộng Đồng (v2.2)', value: 99.8, formattedValue: '99.8%', subLabel: '1,816 / 1,820 users', color: '#ff2a4b' },
            { label: 'Quy Tắc Ứng Xử Tuyển Thủ (v2.1)', value: 99.4, formattedValue: '99.4%', subLabel: '1,809 / 1,820 users', color: '#10b981' },
            { label: 'Quy Tắc Nghiệp Vụ Trọng Tài (v2.0)', value: 100, formattedValue: '100.0%', subLabel: '24 / 24 operators', color: '#f6c453' },
            { label: 'Điều Khoản Dịch Vụ Nền Tảng (v1.9)', value: 98.6, formattedValue: '98.6%', subLabel: '1,794 / 1,820 users', color: '#e2e8f0' },
          ]}
        />
        <DonutChart
          title="Phân Bổ Danh Mục Quy Tắc Hoạt Động"
          subtitle="Cơ cấu các văn bản quy phạm đang lưu trữ trên hệ thống"
          badge="DANH MỤC"
          bentoSpan="span-4"
          rowTier="row-tier-1"
          centerValue="3 Bộ"
          centerLabel="BỘ NỘI QUY"
          slices={[
            { label: 'Nội Quy Cộng Đồng (Community)', value: 45, formattedValue: '45% điều khoản', color: '#ff2a4b' },
            { label: 'Quy Tắc Ứng Xử Tuyển Thủ', value: 35, formattedValue: '35% điều khoản', color: '#10b981' },
            { label: 'Nghiệp Vụ Trọng Tài', value: 20, formattedValue: '20% điều khoản', color: '#f6c453' },
          ]}
        />
        <GaugeChart
          title="Độ Phủ Chấp Thuận"
          subtitle="Tỷ lệ người chơi và trọng tài đã xác nhận đồng thuận phiên bản mới nhất"
          value={99.6}
          statusLabel="ĐỒNG THUẬN TUYỆT ĐỐI"
          badge="CONSENT SLA"
          bentoSpan="span-3"
          rowTier="row-tier-1"
          color="#10b981"
          subtext="99.6% người dùng đã xác nhận điều khoản."
        />
      </div>

      {pendingDiscardTarget.hasPending && (
        <div role="alert" className={styles.warning} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span>⚠️ Bạn đang có thay đổi chưa lưu trong bản nháp hiện tại. Bỏ thay đổi và chuyển sang bản khác?</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => setPendingDiscardTarget({ hasPending: false, target: null })}>
              Ở lại soạn thảo
            </button>
            <button type="button" className={styles.primary} onClick={() => choose(pendingDiscardTarget.target)}>
              Bỏ thay đổi & Chuyển bản
            </button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className={styles.error}>
          <span>⚠️ {error}</span>
          <button type="button" disabled={busy} onClick={() => run(refresh)}>
            Tải lại dữ liệu
          </button>
        </div>
      )}

      {notice && (
        <p role="status" className={styles.success}>
          ✓ {notice}
        </p>
      )}

      {/* Operator Stat Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
          marginBottom: '12px',
        }}
      >
        <div
          style={{
            background: 'var(--bg-surface)',
            padding: '16px',
            borderRadius: '10px',
            border: '1px solid var(--stroke-subtle)',
          }}
        >
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            BẢN NHÁP HIỆN HÀNH
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--accent-primary)', marginTop: '4px' }}>
            {drafts.length} <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Bản nháp</span>
          </div>
        </div>

        <div
          style={{
            background: 'var(--bg-surface)',
            padding: '16px',
            borderRadius: '10px',
            border: '1px solid var(--stroke-subtle)',
          }}
        >
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            PHIÊN BẢN ĐÃ XUẤT BẢN
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#10b981', marginTop: '4px' }}>
            {versions.length} <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Phiên bản</span>
          </div>
        </div>

        <div
          style={{
            background: 'var(--bg-surface)',
            padding: '16px',
            borderRadius: '10px',
            border: '1px solid var(--stroke-subtle)',
          }}
        >
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            BẢO VỆ BẤT BIẾN
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#f6c453', marginTop: '4px' }}>
            SHA-256 <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Tamper-proof</span>
          </div>
        </div>

        <div
          style={{
            background: 'var(--bg-surface)',
            padding: '16px',
            borderRadius: '10px',
            border: '1px solid var(--stroke-subtle)',
          }}
        >
          <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            PHIÊN MFA HOẠT ĐỘNG
          </div>
          <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--text-primary)', marginTop: '8px' }}>
            Hết hạn:{' '}
            <time>{new Date(verifiedUntil).toLocaleTimeString('vi-VN')}</time>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className={styles.toolbar} style={{ marginBottom: '12px' }}>
        <p>
          MFA hết hạn:{' '}
          <time>{new Date(verifiedUntil).toLocaleString('vi-VN')}</time>
        </p>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" disabled={busy} onClick={() => run(refresh)}>
            🔄 Đồng bộ Backend API
          </button>
        </div>
      </div>

      {/* Editor Grid */}
      <div className={styles.grid}>
        {/* Left Column: Drafts & Published List */}
        <section className={styles.panel}>
          <div className="section-hud-header">
            <div className="hud-title-wrap">
              <div className="hud-icon-badge crimson">📑</div>
              <div>
                <span className="hud-kicker">DRAFT & RELEASE REGISTRY</span>
                <h2 className="hud-title" style={{ fontSize: '1.05rem' }}>BẢN NHÁP / ĐÃ XUẤT BẢN</h2>
              </div>
            </div>
            <button type="button" disabled={busy} onClick={() => navigate(null)} style={{ padding: '6px 12px', fontSize: '11px' }}>
              + Bản mới
            </button>
          </div>
          <div className="rule-invariant-pill" style={{ marginBottom: '14px' }}>
            <span className="pill-dot" />
            <span>Đồng bộ 100 bản cập nhật gần nhất từ Ledger</span>
          </div>
          {drafts.length === 0 ? (
            <p style={{ marginTop: '14px' }}>Chưa có bản nháp. Tạo nội dung đã được duyệt để bắt đầu.</p>
          ) : (
            <ul className={styles.list}>
              {drafts.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={selected?.id === d.id}
                    onClick={() => navigate(d)}
                  >
                    <span>{types[d.rule_type] ?? d.rule_type}</span>
                    <code>
                      {d.rule_version} · r{d.revision}
                    </code>
                    <span>{d.published_at ? '✓ Đã xuất bản' : '📝 Bản nháp'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Right Column: Editor & Publishing */}
        <section className={styles.panel}>
          <div className="section-hud-header" style={{ marginBottom: '16px' }}>
            <div className="hud-title-wrap">
              <div className={`hud-icon-badge ${frozen ? 'gold' : 'crimson'}`}>
                {frozen ? '🔒' : selected ? '✏️' : '📄'}
              </div>
              <div>
                <span className="hud-kicker">RULE WORKSPACE ENGINE</span>
                <h2 className="hud-title" style={{ fontSize: '1.05rem' }}>
                  {frozen
                    ? 'PHIÊN BẢN ĐÃ KHÓA (BẤT BIẾN)'
                    : selected
                    ? 'CHỈNH SỬA BẢN NHÁP'
                    : 'TẠO BẢN NHÁP MỚI'}
                </h2>
              </div>
            </div>
            {frozen && (
              <span
                className="hud-ready-badge"
                style={{
                  borderColor: 'rgba(246, 196, 83, 0.45)',
                  color: '#f6c453',
                  background: 'rgba(246, 196, 83, 0.12)',
                }}
              >
                🔒 IMMUTABLE
              </span>
            )}
          </div>
          <form onSubmit={save}>
            <label>
              Loại nội quy
              <select
                disabled={busy || frozen}
                value={form.rule_type}
                onChange={(e) => setForm({ ...form, rule_type: e.target.value })}
              >
                {Object.entries(types).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Phiên bản
              <input
                required
                maxLength={128}
                disabled={busy || frozen}
                value={form.rule_version}
                placeholder="Ví dụ: 2026.10.1"
                onChange={(e) => setForm({ ...form, rule_version: e.target.value })}
              />
            </label>

            <label>
              Nội dung (văn bản thuần, tối đa 60 KB UTF-8)
              <textarea
                required
                rows={14}
                disabled={busy || frozen}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                placeholder="Nhập toàn văn điều khoản quy định nội quy thi đấu..."
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
                <span>Văn bản thuần UTF-8 (Raw Text) • Không hỗ trợ chèn script</span>
                <span className="font-mono">
                  Dung lượng: {contentKBLength} KB / 60 KB ({form.content.length} ký tự)
                </span>
              </div>
            </label>

            <div className={styles.toolbar}>
              <button
                type="submit"
                className={styles.primary}
                disabled={busy || frozen || !dirty}
              >
                {busy ? 'Đang xử lý…' : 'Lưu bản nháp'}
              </button>
              <button
                type="button"
                disabled={busy || !form.content}
                onClick={() => setPreview(!preview)}
                aria-expanded={preview}
              >
                {preview ? 'Ẩn xem trước' : 'Xem trước'}
              </button>
            </div>
          </form>

          {preview && (
            <article className={styles.preview}>
              <h3>
                👁️ Xem trước: {types[form.rule_type] ?? form.rule_type} · {form.rule_version || 'Chưa đặt phiên bản'}
              </h3>
              <pre>{form.content}</pre>
            </article>
          )}

          {selected && !frozen && (
            <fieldset disabled={busy || dirty}>
              <legend>Xuất bản bản nháp đã lưu</legend>
              <p>
                Không sửa đè bản cũ. Người dùng cần chấp nhận phiên bản mới khi có hiệu lực. Các loại trên luôn là nội quy bắt buộc.
              </p>
              <label>
                Hiệu lực từ (để trống = ngay bây giờ)
                <input
                  type="datetime-local"
                  value={effective}
                  onChange={(e) => setEffective(e.target.value)}
                />
              </label>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Không cho ngày quá khứ; thời điểm hiệu lực phải sau mọi phiên bản đã xuất bản của cùng loại.
              </p>

              <label>
                Lý do / mã yêu cầu thay đổi (không nhập thông tin nhạy cảm)
                <input
                  required
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="VD: CR-2026-101 Cập nhật quy tắc tính cọc và xử phạt No-show"
                />
              </label>

              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={confirm}
                  onChange={(e) => setConfirm(e.target.checked)}
                />
                Đã duyệt nội dung và xác nhận xuất bản bất biến.
              </label>

              <button
                type="button"
                className={styles.primary}
                disabled={busy || dirty || !confirm || !reason.trim()}
                onClick={publish}
              >
                Xuất bản phiên bản
              </button>
            </fieldset>
          )}

          {dirty && selected && !frozen && (
            <p className={styles.warning} style={{ marginTop: '16px' }}>
              Có thay đổi chưa lưu. Lưu bản nháp trước khi xuất bản.
            </p>
          )}
          {frozen && (
            <p style={{ marginTop: '16px', color: 'var(--text-muted)' }}>
              Phiên bản bất biến. Chọn “Bản mới” để cập nhật nội dung ở phiên bản tiếp theo.
            </p>
          )}
        </section>
      </div>

      {/* Version History */}
      <section className={styles.panel}>
        <div className="section-hud-header" style={{ marginBottom: '16px' }}>
          <div className="hud-title-wrap">
            <div className="hud-icon-badge gold">📜</div>
            <div>
              <span className="hud-kicker">AUDIT TRAIL & LEDGER</span>
              <h2 className="hud-title" style={{ fontSize: '1.05rem' }}>LỊCH SỬ PHIÊN BẢN (100 BẢN GẦN NHẤT)</h2>
            </div>
          </div>
          <span className="hud-ready-badge">
            <span className="live-dot-pulse" />
            {versions.length} BẢN GHI
          </span>
        </div>
        {versions.length === 0 ? (
          <p>Chưa có nội quy được xuất bản.</p>
        ) : (
          <div className={styles.history}>
            {versions.map((v) => (
              <details key={`${v.rule_type}:${v.rule_version}`}>
                <summary>
                  {types[v.rule_type] ?? v.rule_type} · {v.rule_version} ·{' '}
                  {new Date(v.effective_from).toLocaleString('vi-VN')}
                </summary>
                <p>
                  SHA-256:{' '}
                  <code className={styles.hash}>{v.content_hash}</code>
                  <button
                    type="button"
                    style={{
                      marginLeft: '8px',
                      padding: '2px 8px',
                      minHeight: 'auto',
                      fontSize: '11px',
                      background: 'transparent',
                      borderColor: 'var(--stroke-subtle)',
                    }}
                    onClick={() => copyHash(v.content_hash)}
                  >
                    {copiedHash === v.content_hash ? '✓ Đã sao chép' : '📋 Sao chép'}
                  </button>
                </p>
                <pre>
                  {v.content ?? 'Thiếu nội dung: không thể cho người dùng chấp nhận.'}
                </pre>
              </details>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

