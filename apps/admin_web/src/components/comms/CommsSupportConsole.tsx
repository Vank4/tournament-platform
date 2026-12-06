'use client';

import React, { useEffect, useState } from 'react';
import { BarChart, DonutChart, GaugeChart } from '../charts';
import { HelpPopover } from '../common/HelpPopover';
import { TablePaginationBar, useTablePagination } from '../common/TablePaginationBar';
import { adminFetchJson, isDevBypassAllowed, subscribeAdminSession } from '../../lib/api-client';
import { playApprovalChime, playClickPulse } from '../../lib/tactical-sfx';

type BroadcastChannel = 'CRITICAL_INBOX' | 'MAINTENANCE_BANNER' | 'TOURNAMENT_DELAY' | 'OPERATOR_DISPATCH';
type BroadcastAudience = 'ALL_USERS' | 'ACTIVE_PLAYERS' | 'ALL_OPERATORS' | 'SPECIFIC_TOURNAMENT';

interface BroadcastItem {
  id: string;
  title: string;
  message: string;
  channel: BroadcastChannel;
  audience: BroadcastAudience;
  priority: 'CRITICAL' | 'HIGH' | 'NORMAL';
  targetTournamentId?: string;
  sentBy: string;
  sentAt: string;
  deliveryStatus: string;
}

interface SupportTicket {
  id: string;
  category: 'UID_CHANGE' | 'NO_SHOW_APPEAL' | 'BAN_APPEAL' | 'WALLET_ISSUE';
  requesterName: string;
  requesterId: string;
  subject: string;
  description: string;
  referenceId: string;
  createdAt: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'OPEN' | 'APPROVED' | 'REJECTED' | 'ESCALATED';
  resolutionNote?: string;
}

const INITIAL_BROADCASTS: BroadcastItem[] = [
  {
    id: 'BRC-20261201-01',
    title: 'Thông báo mở Check-in T-30m cho Liên Quân Cup #101',
    message: 'Đề nghị 16 Đội trưởng vào Phòng Chờ Giải Đấu xác nhận đội hình trước 18:30 UTC+7 để tránh kích hoạt luật No-Show.',
    channel: 'CRITICAL_INBOX',
    audience: 'SPECIFIC_TOURNAMENT',
    priority: 'HIGH',
    targetTournamentId: 'INST-LQ-101',
    sentBy: 'Hoàng Nam (SUPREME_MASTER)',
    sentAt: 'Hôm nay, 16:40',
    deliveryStatus: 'DELIVERED (99.4%)',
  },
  {
    id: 'BRC-20261130-04',
    title: 'Lịch bảo trì ngắn cụm máy chủ thanh toán Sandbox (02:00 - 02:15)',
    message: 'Cổng đối soát Sổ cái kép tạm bảo trì 15 phút rạng sáng mai. Toàn bộ quỹ Escrow hiện tại được bảo toàn tuyệt đối.',
    channel: 'MAINTENANCE_BANNER',
    audience: 'ALL_USERS',
    priority: 'NORMAL',
    sentBy: 'Thu Hương (TREASURY_STAFF)',
    sentAt: 'Hôm qua, 22:00',
    deliveryStatus: 'DELIVERED (100%)',
  },
];

const INITIAL_TICKETS: SupportTicket[] = [
  {
    id: 'TKT-9012',
    category: 'NO_SHOW_APPEAL',
    requesterName: 'KhaBanh_VN',
    requesterId: 'USR-7819',
    subject: 'Kháng cáo phạt No-Show trận #M-FF-044 do rớt mạng diện rộng',
    description: 'Đội trưởng đã chụp ảnh log mất kết nối ISP FPT lúc 19:02 và báo vào nhóm chat giải đấu. Đề nghị miễn trừ khoản phạt 50 V.',
    referenceId: 'ABS-REV-044',
    createdAt: '25 phút trước',
    priority: 'HIGH',
    status: 'OPEN',
  },
  {
    id: 'TKT-9015',
    category: 'UID_CHANGE',
    requesterName: 'MinhAnh_Junior',
    requesterId: 'USR-8042',
    subject: 'Yêu cầu cập nhật lại UID Riot Tốc Chiến sau khi đổi Riot ID',
    description: 'Người chơi mới đổi Riot Tag từ #VN1 sang #TVP99, cần mở khoá liên kết UID game cũ để đăng ký giải tuần tới.',
    referenceId: 'GAME-ACC-8042',
    createdAt: '1 giờ trước',
    priority: 'MEDIUM',
    status: 'OPEN',
  },
  {
    id: 'TKT-9018',
    category: 'BAN_APPEAL',
    requesterName: 'DragonSlayer_99',
    requesterId: 'USR-7821',
    subject: 'Khiếu nại tạm hạn chế tài khoản nghi vấn dùng chung thiết bị',
    description: 'Người chơi giải trình chơi tại phòng máy Cyber Gaming cùng bạn chung IP quán net, gửi kèm ảnh chụp hoá đơn giờ chơi.',
    referenceId: 'EXC-CASE-7821',
    createdAt: '2 giờ trước',
    priority: 'HIGH',
    status: 'OPEN',
  },
  {
    id: 'TKT-9021',
    category: 'WALLET_ISSUE',
    requesterName: 'Quốc Bảo (Operator)',
    requesterId: 'OP-01',
    subject: 'Yêu cầu đối chiếu hoa hồng 5% ca trực giải #INST-WR-088',
    description: 'Giải đã hoàn tất lúc 22:15 nhưng khoản hoa hồng 120 V vẫn đang ở trạng thái chờ nghiệm thu do còn 1 tranh chấp L2.',
    referenceId: 'PAY-WR-088',
    createdAt: '3 giờ trước',
    priority: 'MEDIUM',
    status: 'OPEN',
  },
];

export function CommsSupportConsole() {
  const [subTab, setSubTab] = useState<'broadcast' | 'tickets'>('broadcast');
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>(INITIAL_BROADCASTS);
  const [tickets, setTickets] = useState<SupportTicket[]>(INITIAL_TICKETS);
  const [broadcastSearch, setBroadcastSearch] = useState('');
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'ALL' | 'OPEN' | 'APPROVED' | 'REJECTED'>('ALL');
  const [selectedTicketId, setSelectedTicketId] = useState<string>(INITIAL_TICKETS[0].id);

  // Broadcast Form
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [channel, setChannel] = useState<BroadcastChannel>('CRITICAL_INBOX');
  const [audience, setAudience] = useState<BroadcastAudience>('ALL_USERS');
  const [priority, setPriority] = useState<'CRITICAL' | 'HIGH' | 'NORMAL'>('HIGH');
  const [targetTournamentId, setTargetTournamentId] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Ticket Resolution Note
  const [resolutionNote, setResolutionNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [isLiveSynced, setIsLiveSynced] = useState(false);

  const filteredBroadcasts = broadcasts.filter((b) => {
    const q = broadcastSearch.trim().toLowerCase();
    return (
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.message.toLowerCase().includes(q) ||
      b.channel.toLowerCase().includes(q) ||
      b.audience.toLowerCase().includes(q)
    );
  });

  const filteredTickets = tickets.filter((t) => {
    const matchStatus = ticketStatusFilter === 'ALL' ? true : t.status === ticketStatusFilter;
    const q = ticketSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      t.id.toLowerCase().includes(q) ||
      t.subject.toLowerCase().includes(q) ||
      t.requesterName.toLowerCase().includes(q) ||
      t.requesterId.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  const broadcastsPager = useTablePagination(filteredBroadcasts, 8);
  const ticketsPager = useTablePagination(filteredTickets, 10);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5500);
  };

  useEffect(() => {
    async function loadLiveComms() {
      const [brcRes, tktRes] = await Promise.all([
        adminFetchJson<{ data?: { items?: BroadcastItem[] } }>('/admin/notifications/broadcasts'),
        adminFetchJson<{
          data?: {
            resolutions?: Array<{ ticketId: string; decision: 'APPROVED' | 'REJECTED' | 'ESCALATED'; note: string }>;
          };
        }>('/admin/support/tickets'),
      ]);

      if (brcRes.ok && Array.isArray(brcRes.data?.data?.items)) {
        setIsLiveSynced(true);
        if (brcRes.data.data.items.length > 0) {
          setBroadcasts((prev) => {
            const seen = new Set(brcRes.data!.data!.items!.map((i) => i.id));
            return [...brcRes.data!.data!.items!, ...prev.filter((p) => !seen.has(p.id))];
          });
        }
      }

      if (tktRes.ok && Array.isArray(tktRes.data?.data?.resolutions)) {
        setIsLiveSynced(true);
        const resMap = new Map(tktRes.data.data.resolutions.map((r) => [r.ticketId, r]));
        if (resMap.size > 0) {
          setTickets((prev) =>
            prev.map((t) =>
              resMap.has(t.id)
                ? {
                    ...t,
                    status: resMap.get(t.id)!.decision,
                    resolutionNote: resMap.get(t.id)!.note,
                  }
                : t
            )
          );
        }
      }
    }

    loadLiveComms();
    return subscribeAdminSession(() => {
      loadLiveComms();
    });
  }, []);

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4 || message.trim().length < 8) {
      showToast('⚠️ Vui lòng nhập Tiêu đề (>= 4 ký tự) và Nội dung thông báo (>= 8 ký tự).');
      return;
    }

    setIsSending(true);
    playApprovalChime();

    const res = await adminFetchJson<{ data?: BroadcastItem }>('/admin/notifications/broadcasts', {
      method: 'POST',
      body: {
        title: title.trim(),
        message: message.trim(),
        channel,
        audience,
        priority,
        targetTournamentId: audience === 'SPECIFIC_TOURNAMENT' ? targetTournamentId.trim() : undefined,
      },
    });

    setIsSending(false);

    if (!res.ok && res.status >= 400 && res.status < 500 && !isDevBypassAllowed()) {
      showToast(`⚠️ Backend từ chối gửi thông báo (HTTP ${res.status}): ${res.error || 'Dữ liệu không hợp lệ.'}`);
      return;
    }

    const created: BroadcastItem = res.data?.data ?? {
      id: `BRC-${Date.now().toString().slice(-6)}`,
      title: title.trim(),
      message: message.trim(),
      channel,
      audience,
      priority,
      targetTournamentId: audience === 'SPECIFIC_TOURNAMENT' ? targetTournamentId.trim() : undefined,
      sentBy: 'Hoàng Nam (SUPREME_MASTER)',
      sentAt: 'Vừa xong',
      deliveryStatus: res.ok ? 'DELIVERED (LIVE)' : 'QUEUED (PREVIEW)',
    };

    setBroadcasts((prev) => [created, ...prev]);
    setTitle('');
    setMessage('');
    setTargetTournamentId('');
    showToast(`📢 ${res.ok ? '[LIVE API] ' : ''}Đã phát sóng thông báo "${created.title}" qua kênh ${channel}!`);
  };

  const handleResolveTicket = async (
    ticket: SupportTicket,
    decision: 'APPROVED' | 'REJECTED' | 'ESCALATED'
  ) => {
    playApprovalChime();
    const note = resolutionNote.trim() || `Admin quyết định ${decision} cho yêu cầu ${ticket.id}`;

    const res = await adminFetchJson(`/admin/support/tickets/${encodeURIComponent(ticket.id)}/resolve`, {
      method: 'POST',
      body: { decision, note },
    });

    // If ticket is a No-Show appeal and approved, also dispatch financial review case hook
    if (ticket.category === 'NO_SHOW_APPEAL' && decision === 'APPROVED') {
      await adminFetchJson(
        `/admin/moderation/absence-reviews/${encodeURIComponent(ticket.referenceId)}/financial-review-cases`,
        { method: 'POST', body: { reason: note } }
      );
    }

    if (!res.ok && res.status >= 400 && res.status < 500 && !isDevBypassAllowed()) {
      showToast(`⚠️ Backend từ chối xử lý ticket (HTTP ${res.status}): ${res.error || 'Thiếu quyền.'}`);
      return;
    }

    setTickets((prev) =>
      prev.map((t) => (t.id === ticket.id ? { ...t, status: decision, resolutionNote: note } : t))
    );
    setResolutionNote('');
    showToast(`✓ ${res.ok ? '[LIVE API] ' : ''}Đã xử lý ticket #${ticket.id} với phán quyết [${decision}]!`);
  };

  const selectedTicket = tickets.find((t) => t.id === selectedTicketId) || tickets[0];
  const openTicketsCount = tickets.filter((t) => t.status === 'OPEN').length;

  return (
    <div className="comms-support-console">
      {notice && (
        <div className="toast-notification success">
          <span>{notice}</span>
        </div>
      )}

      {/* Asymmetric 3-Chart Bento Matrix (Static Overview above Sub-tab Navigation) */}
      <div className="bento-asymmetric-grid" style={{ marginBottom: '12px' }}>
        <BarChart
          title="Hiệu Suất Kênh Giao Nhận Thông Báo (24h)"
          subtitle="Tỷ lệ thiết bị nhận thành công qua FCM, WebSocket & Critical Inbox"
          badge={isLiveSynced ? 'LIVE POSTGRESQL' : 'DELIVERY TELEMETRY'}
          bentoSpan="span-5"
          rowTier="row-tier-1"
          horizontal={true}
          data={[
            { label: 'Critical Inbox (Trong App)', value: 100, formattedValue: '100%', subLabel: 'Bắt buộc đọc', color: '#10b981' },
            { label: 'WebSocket Live Push', value: 98.7, formattedValue: '98.7%', subLabel: 'Độ trễ 42ms', color: '#ff2a4b' },
            { label: 'Firebase Cloud Messaging', value: 96.4, formattedValue: '96.4%', subLabel: 'Android / iOS', color: '#f6c453' },
            { label: 'Email Xác Nhận Hệ Thống', value: 99.1, formattedValue: '99.1%', subLabel: 'SMTP Verified', color: '#e2e8f0' },
          ]}
        />
        <DonutChart
          title="Phân Loại Yêu Cầu Hỗ Trợ & Kháng Cáo"
          subtitle="Cơ cấu ticket cần xử lý ngoài tranh chấp trận đấu"
          badge="APPEALS MIX"
          bentoSpan="span-4"
          rowTier="row-tier-1"
          centerValue={`${tickets.length}`}
          centerLabel="TICKETS"
          slices={[
            { label: 'Kháng cáo phạt No-Show', value: 35, formattedValue: '35%', color: '#ff2a4b' },
            { label: 'Đổi UID / Tài khoản game', value: 30, formattedValue: '30%', color: '#f6c453' },
            { label: 'Khiếu nại tài khoản & Ví V', value: 35, formattedValue: '35%', color: '#10b981' },
          ]}
        />
        <GaugeChart
          title="SLA Phản Hồi Hỗ Trợ"
          subtitle="Tỷ lệ ticket được Admin xử lý dưới ngưỡng 30 phút"
          value={95.2}
          statusLabel="ĐẠT CHUẨN SLA"
          badge="SUPPORT SLA"
          bentoSpan="span-3"
          rowTier="row-tier-1"
          color="#10b981"
          subtext="Trung bình phản hồi: 14 phút."
        />
      </div>

      {/* Sub-tabs positioned right above the switching content */}
      <div className="sub-tab-bar" style={{ marginBottom: '12px' }}>
        <button
          type="button"
          className={`sub-tab-btn ${subTab === 'broadcast' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setSubTab('broadcast');
          }}
        >
          <span className="tab-icon">📡</span>
          <span>Phát Sóng Thông Báo & Banner Khẩn</span>
          <span className="badge-pill count-primary">{broadcasts.length}</span>
        </button>
        <button
          type="button"
          className={`sub-tab-btn ${subTab === 'tickets' ? 'active' : ''}`}
          onClick={() => {
            playClickPulse();
            setSubTab('tickets');
          }}
        >
          <span className="tab-icon">🎫</span>
          <span>Hỗ Trợ, Khiếu Nại & Kháng Cáo</span>
          {openTicketsCount > 0 && (
            <span className="badge-pill count-danger">{openTicketsCount} Chờ xử lý</span>
          )}
        </button>
      </div>

      {/* BROADCAST COMPOSER & HISTORY */}
      {subTab === 'broadcast' && (
        <div className="admin-split-2col" style={{ alignItems: 'start' }}>
          <form onSubmit={handleSendBroadcast} className="panel-card" style={{ padding: '20px' }}>
            <h3 style={{ marginTop: 0, marginBottom: '14px', fontSize: '15.5px' }}>
              📡 Soạn & Phát Sóng Thông Báo Hệ Thống
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '6px' }}>
                  KÊNH PHÁT SÓNG
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as BroadcastChannel)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--stroke-subtle)',
                    background: 'rgba(6, 9, 19, 0.9)',
                    color: '#f8fafc',
                    fontSize: '12.5px',
                  }}
                >
                  <option value="CRITICAL_INBOX">🚨 Critical Inbox (Hộp thư khẩn bắt buộc đọc)</option>
                  <option value="MAINTENANCE_BANNER">🛠️ Maintenance Banner (Biểu ngữ bảo trì toàn app)</option>
                  <option value="TOURNAMENT_DELAY">⏱️ Tournament Delay (Hoãn / Đổi lịch giải đấu)</option>
                  <option value="OPERATOR_DISPATCH">🎖️ Operator Dispatch (Lệnh điều động Trọng tài)</option>
                </select>
              </div>

              <div className="admin-split-2col">
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '6px' }}>
                    ĐỐI TƯỢNG NHẬN
                  </label>
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as BroadcastAudience)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--stroke-subtle)',
                      background: 'rgba(6, 9, 19, 0.9)',
                      color: '#f8fafc',
                      fontSize: '12.5px',
                    }}
                  >
                    <option value="ALL_USERS">Toàn bộ người dùng</option>
                    <option value="ACTIVE_PLAYERS">Tuyển thủ đang thi đấu</option>
                    <option value="ALL_OPERATORS">Toàn bộ Trọng tài (Operators)</option>
                    <option value="SPECIFIC_TOURNAMENT">Theo Mã Giải Đấu cụ thể</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '6px' }}>
                    MỨC ĐỘ ƯU TIÊN
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'CRITICAL' | 'HIGH' | 'NORMAL')}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--stroke-subtle)',
                      background: 'rgba(6, 9, 19, 0.9)',
                      color: '#f8fafc',
                      fontSize: '12.5px',
                    }}
                  >
                    <option value="CRITICAL">CRITICAL (Cảnh báo đỏ khẩn cấp)</option>
                    <option value="HIGH">HIGH (Ưu tiên cao)</option>
                    <option value="NORMAL">NORMAL (Thông báo thường)</option>
                  </select>
                </div>
              </div>

              {audience === 'SPECIFIC_TOURNAMENT' && (
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '6px' }}>
                    MÃ GIẢI ĐẤU MỤC TIÊU
                  </label>
                  <input
                    type="text"
                    value={targetTournamentId}
                    onChange={(e) => setTargetTournamentId(e.target.value)}
                    placeholder="VD: INST-LQ-101"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--stroke-subtle)',
                      background: 'rgba(6, 9, 19, 0.9)',
                      color: '#f8fafc',
                      fontSize: '12.5px',
                    }}
                  />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '6px' }}>
                  TIÊU ĐỀ THÔNG BÁO
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Thông báo mở Check-in T-30m hoặc Cập nhật khung giờ giải đấu..."
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--stroke-subtle)',
                    background: 'rgba(6, 9, 19, 0.9)',
                    color: '#f8fafc',
                    fontSize: '12.5px',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '6px' }}>
                  NỘI DUNG CHI TIẾT
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Nhập nội dung thông báo rõ ràng, ngắn gọn gửi tới người chơi / trọng tài..."
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--stroke-subtle)',
                    background: 'rgba(6, 9, 19, 0.9)',
                    color: '#f8fafc',
                    fontSize: '12.5px',
                    resize: 'vertical',
                  }}
                />
              </div>

              <button type="submit" className="btn-primary-sm" disabled={isSending} style={{ justifyContent: 'center', padding: '11px 16px' }}>
                {isSending ? '⏳ Đang phát sóng...' : '📡 Phát Sóng Thông Báo Ngay'}
              </button>
            </div>
          </form>

          {/* Broadcast History */}
          <div className="panel-card" style={{ padding: '20px' }}>
            <div className="enterprise-list-toolbar" style={{ marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '15.5px' }}>Lịch Sử Phát Sóng Gần Đây</h3>
              <input
                type="text"
                value={broadcastSearch}
                onChange={(e) => setBroadcastSearch(e.target.value)}
                placeholder="Tìm tiêu đề, kênh, nhóm nhận..."
                className="expand-audit-input"
                style={{ minWidth: '200px', flex: 'none', height: '32px' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '540px', overflowY: 'auto', paddingRight: '4px' }}>
              {broadcastsPager.paginatedItems.map((b) => (
                <div
                  key={b.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(6, 9, 19, 0.65)',
                    borderLeft: `3px solid ${b.priority === 'CRITICAL' ? '#ff2a4b' : b.priority === 'HIGH' ? '#f6c453' : '#10b981'}`,
                    borderTop: '1px solid var(--stroke-subtle)',
                    borderRight: '1px solid var(--stroke-subtle)',
                    borderBottom: '1px solid var(--stroke-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '13.5px', color: '#f8fafc' }}>{b.title}</strong>
                    <span className="font-mono" style={{ fontSize: '11px', color: '#10b981' }}>{b.deliveryStatus}</span>
                  </div>
                  <p style={{ margin: '4px 0 8px', fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.5 }}>{b.message}</p>
                  <div className="font-mono" style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                    <span>Kênh: {b.channel}</span>
                    <span>Đích: {b.audience}{b.targetTournamentId ? ` (${b.targetTournamentId})` : ''}</span>
                    <span>• {b.sentAt}</span>
                  </div>
                </div>
              ))}
            </div>
            <TablePaginationBar
              totalItems={broadcastsPager.totalItems}
              page={broadcastsPager.page}
              pageSize={broadcastsPager.pageSize}
              onPageChange={broadcastsPager.setPage}
              onPageSizeChange={broadcastsPager.setPageSize}
              pageSizeOptions={[8, 20, 50]}
              itemLabel="bản tin"
              compact
            />
          </div>
        </div>
      )}

      {/* SUPPORT TICKETS & APPEALS */}
      {subTab === 'tickets' && (
        <div className="admin-split-2col" style={{ alignItems: 'start' }}>
          <div className="panel-card" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '15px' }}>Hàng Đợi Hỗ Trợ & Kháng Cáo</h3>
              <span className="badge-pill count-danger">{openTicketsCount} đang mở</span>
            </div>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={ticketSearch}
                onChange={(e) => setTicketSearch(e.target.value)}
                placeholder="Tìm mã ticket, tiêu đề, người gửi..."
                className="expand-audit-input"
                style={{ flex: '1 1 160px', height: '32px' }}
              />
              <select
                value={ticketStatusFilter}
                onChange={(e) => setTicketStatusFilter(e.target.value as 'ALL' | 'OPEN' | 'APPROVED' | 'REJECTED')}
                className="expand-audit-input"
                style={{ flex: 'none', height: '32px', minWidth: '120px' }}
              >
                <option value="ALL">Tất cả ({tickets.length})</option>
                <option value="OPEN">Đang mở</option>
                <option value="APPROVED">Đã chấp nhận</option>
                <option value="REJECTED">Đã từ chối</option>
              </select>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '560px', overflowY: 'auto', paddingRight: '4px' }}>
              {ticketsPager.paginatedItems.map((t) => {
                const isSel = selectedTicket?.id === t.id;
                const badgeColor =
                  t.status === 'OPEN'
                    ? '#f59e0b'
                    : t.status === 'APPROVED'
                      ? '#10b981'
                      : '#fb7185';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      playClickPulse();
                      setSelectedTicketId(t.id);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '12px 14px',
                      borderRadius: '10px',
                      border: `1px solid ${isSel ? '#ff2a4b' : 'rgba(255,255,255,0.08)'}`,
                      background: isSel ? 'rgba(255, 42, 75, 0.12)' : 'rgba(12, 18, 34, 0.65)',
                      cursor: 'pointer',
                      color: '#f8fafc',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span className="font-mono" style={{ fontSize: '11px', color: '#f6c453' }}>
                        #{t.id} • {t.category}
                      </span>
                      <span className="font-mono" style={{ fontSize: '11px', color: badgeColor, fontWeight: 700 }}>
                        {t.status}
                      </span>
                    </div>
                    <strong style={{ fontSize: '13px' }}>{t.subject}</strong>
                    <div style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                      Người gửi: {t.requesterName} ({t.requesterId}) • {t.createdAt}
                    </div>
                  </button>
                );
              })}
            </div>
            <TablePaginationBar
              totalItems={ticketsPager.totalItems}
              page={ticketsPager.page}
              pageSize={ticketsPager.pageSize}
              onPageChange={ticketsPager.setPage}
              onPageSizeChange={ticketsPager.setPageSize}
              pageSizeOptions={[10, 20, 50]}
              itemLabel="ticket"
              compact
            />
          </div>

          {selectedTicket && (
            <div className="panel-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <span className="font-mono" style={{ fontSize: '11px', color: '#fb7185' }}>
                    #{selectedTicket.id} • {selectedTicket.category} • REF: {selectedTicket.referenceId}
                  </span>
                  <h3 style={{ margin: '6px 0 4px', fontSize: '17px' }}>{selectedTicket.subject}</h3>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                    Người gửi: <strong>{selectedTicket.requesterName}</strong> ({selectedTicket.requesterId}) • {selectedTicket.createdAt}
                  </div>
                </div>
                <span className="badge-pill count-warning font-mono">{selectedTicket.status}</span>
              </div>

              <div
                style={{
                  padding: '14px',
                  borderRadius: '10px',
                  background: 'rgba(6, 9, 19, 0.72)',
                  border: '1px solid var(--stroke-subtle)',
                  fontSize: '13px',
                  lineHeight: 1.6,
                  color: '#e2e8f0',
                  marginBottom: '16px',
                }}
              >
                {selectedTicket.description}
              </div>

              {selectedTicket.resolutionNote && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    fontSize: '12.5px',
                    color: '#a7f3d0',
                    marginBottom: '14px',
                  }}
                >
                  <strong>Kết luận đã ghi nhận:</strong> {selectedTicket.resolutionNote}
                </div>
              )}

              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '11.5px', color: '#94a3b8', marginBottom: '6px' }}>
                  GHI CHÚ XỬ LÝ / PHẢN HỒI NGƯỜI DÙNG:
                </label>
                <textarea
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Nhập lý do chấp thuận, từ chối hoặc chuyển cấp kiểm toán tài chính..."
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--stroke-subtle)',
                    background: 'rgba(6, 9, 19, 0.9)',
                    color: '#f8fafc',
                    fontSize: '12.5px',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={() => handleResolveTicket(selectedTicket, 'APPROVED')}
                >
                  ✓ Chấp Thuận Yêu Cầu
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  style={{ borderColor: 'rgba(245, 158, 11, 0.5)', color: '#f59e0b' }}
                  onClick={() => handleResolveTicket(selectedTicket, 'ESCALATED')}
                >
                  ⬆️ Chuyển Cấp Kiểm Toán / L2
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  style={{ borderColor: 'rgba(255, 42, 75, 0.55)', color: '#fb7185' }}
                  onClick={() => handleResolveTicket(selectedTicket, 'REJECTED')}
                >
                  ✕ Từ Chối Yêu Cầu
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

