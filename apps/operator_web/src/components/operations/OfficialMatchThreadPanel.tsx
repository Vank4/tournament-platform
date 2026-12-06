'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useToast } from '../common/ToastProvider';
import { LoadingButton } from '../common/LoadingButton';
import { HelpPopover } from '../common/HelpPopover';
import { TournamentBracketBoard, type BracketMatchItem } from './TournamentBracketBoard';

interface ThreadMessage {
  id: string;
  type: 'system_lobby' | 'operator_directive' | 'captain_msg' | 'dual_submission' | 'l1_verdict';
  sender: string;
  role: 'SYSTEM' | 'OPERATOR' | 'CAPTAIN_A' | 'CAPTAIN_B';
  time: string;
  content: string;
  isCritical?: boolean;
  meta?: {
    roomId?: string;
    password?: string;
    auditHash?: string;
    scoreA?: string;
    scoreB?: string;
    ocrMatch?: string;
    disputeTime?: string;
  };
}

interface MatchRosterMember {
  uid: string;
  name: string;
  team: string;
  role: 'Captain' | 'Member';
  inLobby: boolean;
  ping: number;
}

interface OfficialMatchThreadPanelProps {
  initialMatchId?: string;
  matches?: BracketMatchItem[];
  onSelectBracketMatch?: (matchId: string) => void;
  onNavigateToLobby?: () => void;
  onNavigateToDisputes?: () => void;
}

export function OfficialMatchThreadPanel({
  initialMatchId = 'QF-01',
  matches = [],
  onSelectBracketMatch,
  onNavigateToLobby,
  onNavigateToDisputes,
}: OfficialMatchThreadPanelProps) {
  const [selectedMatch, setSelectedMatch] = useState<string>(initialMatchId);
  const [showBracketMap, setShowBracketMap] = useState<boolean>(false);

  useEffect(() => {
    setSelectedMatch(initialMatchId);
  }, [initialMatchId]);
  const [filter, setFilter] = useState<'ALL' | 'OPERATOR' | 'EVIDENCE'>('ALL');
  const [priorityMode, setPriorityMode] = useState<'NORMAL' | 'CRITICAL'>('NORMAL');
  const [inputMessage, setInputMessage] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const { showToast } = useToast();
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const copyToClipboard = (text: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      showToast({
        type: 'success',
        title: 'Đã sao chép!',
        message: `${label}: ${text}`,
      });
    }
  };

  // Danh sách tin nhắn & sự kiện nghiệp vụ mẫu
  const [messages, setMessages] = useState<ThreadMessage[]>([
    {
      id: 'm-1',
      type: 'system_lobby',
      sender: 'HỆ THỐNG ĐIỀU HÀNH',
      role: 'SYSTEM',
      time: '19:40:12',
      content: 'Thông tin phòng đấu chính thức đã được phát tán tới 10 thiết bị tuyển thủ.',
      meta: {
        roomId: 'LQ_ROOM_778921',
        password: 'ESPORTS_PASS_99',
        auditHash: '#HASH-99F12',
      },
    },
    {
      id: 'm-2',
      type: 'operator_directive',
      sender: 'Hoàng Nam (Operator Phụ Trách)',
      role: 'OPERATOR',
      time: '19:42:05',
      content:
        'Chào 2 đội Saigon Flash và V Gaming. Hai đội vui lòng vào đúng slot phòng trước 19:50. Quá 5 phút sau giờ quy định sẽ xử thua ván 1 theo điều lệ v2.5.',
    },
    {
      id: 'm-3',
      type: 'captain_msg',
      sender: 'Trần Thế Vinh (SGF.Vinh - Đội trưởng)',
      role: 'CAPTAIN_A',
      time: '19:44:20',
      content: 'Saigon Flash Academy đã vào đủ 5 slot bên xanh rồi ạ. Chúng em sẵn sàng!',
    },
    {
      id: 'm-4',
      type: 'captain_msg',
      sender: 'Nguyễn Hoàng Long (VGM.Long - Đội trưởng)',
      role: 'CAPTAIN_B',
      time: '19:46:15',
      content: 'V Gaming Youth đã đủ đội hình bên đỏ. Đã kiểm tra ping ổn định, xin phép bắt đầu cấm chọn.',
    },
    {
      id: 'm-5',
      type: 'operator_directive',
      sender: 'Hoàng Nam (Operator Phụ Trách)',
      role: 'OPERATOR',
      time: '19:48:00',
      content: 'Xác nhận cả 2 đội sẵn sàng. Hiệu lệnh của Trọng tài: BẮT ĐẦU CẤM CHỌN GAME 1. Chúc 2 đội thi đấu fair-play!',
    },
    {
      id: 'm-6',
      type: 'dual_submission',
      sender: 'HỆ THỐNG ĐỐI SOÁT KẾT QUẢ',
      role: 'SYSTEM',
      time: '20:30:45',
      content: 'Cả 2 đội trưởng đã nộp tỉ số và tải lên ảnh bằng chứng Match Companion.',
      meta: {
        scoreA: 'Thắng 2 - 1',
        scoreB: 'Thua 1 - 2',
        ocrMatch: '98.4% (Hợp lệ)',
        disputeTime: '14:22',
      },
    },
  ]);

  // Danh sách 10 tuyển thủ có mặt trong phòng
  const rosterMembers: MatchRosterMember[] = [
    // Team A: Saigon Flash
    { uid: 'LQ_8829103', name: 'Trần Thế Vinh', team: 'Saigon Flash', role: 'Captain', inLobby: true, ping: 18 },
    { uid: 'LQ_9102847', name: 'Nguyễn Hoàng Long', team: 'Saigon Flash', role: 'Member', inLobby: true, ping: 22 },
    { uid: 'LQ_4719204', name: 'Vũ Đức Thịnh', team: 'Saigon Flash', role: 'Member', inLobby: true, ping: 19 },
    { uid: 'LQ_1029384', name: 'Bùi Minh Trí', team: 'Saigon Flash', role: 'Member', inLobby: true, ping: 25 },
    { uid: 'LQ_5548192', name: 'Phạm Gia Huy', team: 'Saigon Flash', role: 'Member', inLobby: true, ping: 21 },
    // Team B: V Gaming Youth
    { uid: 'LQ_7781290', name: 'Đỗ Tuấn Khang', team: 'V Gaming Youth', role: 'Captain', inLobby: true, ping: 24 },
    { uid: 'LQ_6621948', name: 'Lê Minh Quân', team: 'V Gaming Youth', role: 'Member', inLobby: true, ping: 20 },
    { uid: 'LQ_3391827', name: 'Hồ Hoàng Sơn', team: 'V Gaming Youth', role: 'Member', inLobby: true, ping: 26 },
    { uid: 'LQ_8819203', name: 'Trịnh Quốc Bảo', team: 'V Gaming Youth', role: 'Member', inLobby: true, ping: 19 },
    { uid: 'LQ_4471928', name: 'Ngô Việt Anh', team: 'V Gaming Youth', role: 'Member', inLobby: true, ping: 23 },
  ];

  const handleSendMessage = async (customText?: string) => {
    const textToSend = customText || inputMessage;
    if (!textToSend.trim()) return;

    setIsSending(true);
    await new Promise((r) => setTimeout(r, 400));

    const newMsg: ThreadMessage = {
      id: `m-${Date.now()}`,
      type: 'operator_directive',
      sender: 'Hoàng Nam (Operator Phụ Trách)',
      role: 'OPERATOR',
      time: new Date().toLocaleTimeString('vi-VN'),
      content: textToSend.trim(),
      isCritical: priorityMode === 'CRITICAL',
    };

    setMessages((prev) => [...prev, newMsg]);
    setInputMessage('');
    setIsSending(false);

    showToast({
      type: priorityMode === 'CRITICAL' ? 'warning' : 'success',
      title: priorityMode === 'CRITICAL' ? 'Đã phát lệnh khẩn cấp!' : 'Đã gửi chỉ đạo tới phòng đấu',
      message: `Lệnh đã được đẩy trực tiếp tới 10 tuyển thủ trận ${selectedMatch}.`,
    });

    setTimeout(() => {
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const filteredMessages = messages.filter((m) => {
    if (filter === 'OPERATOR') return m.type === 'operator_directive';
    if (filter === 'EVIDENCE') return m.type === 'system_lobby' || m.type === 'dual_submission';
    return true;
  });

  const teamAMembers = rosterMembers.filter((m) => m.team.includes('Saigon'));
  const teamBMembers = rosterMembers.filter((m) => !m.team.includes('Saigon'));

  return (
    <section className="ops-panel">
      {/* Panel Header */}
      <div className="ops-panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <h2>NHÓM CHAT NHANH THEO TRẬN ĐẤU (10 TUYỂN THỦ 2 ĐỘI & NGƯỜI PHỤ TRÁCH)</h2>
          <HelpPopover
            title="Nhóm Chat Nhanh Tự Động Theo Từng Nhánh Đấu"
            summary="Mỗi trận đấu trong nhánh tự động khởi tạo một nhóm chat kín gồm 10 thành viên của 2 đội và Người phụ trách (11 thành viên)."
            bullets={[
              'Chọn trận đấu bất kỳ từ danh sách hoặc sơ đồ nhánh đấu để chuyển nhanh giữa các nhóm chat.',
              'Khi mở Xem Chi Tiết ở Sơ đồ nhánh đấu, nhóm chat của trận đó cũng được đính kèm trực tiếp ngay bên phải cửa sổ chi tiết.',
              'Sử dụng các nút Lệnh Nhanh để gửi ID phòng, nhắc điểm danh hoặc yêu cầu 2 Đội trưởng gửi ảnh kết quả chỉ với 1 cú nhấp chuột.',
            ]}
          />
        </div>

        <div className="flex-center gap-3" style={{ flexWrap: 'wrap' }}>
          <span className="status-pill success font-mono text-xs">
            🟢 NHÓM CHAT #{selectedMatch}: 11/11 THÀNH VIÊN (10 TUYỂN THỦ + 1 OPERATOR)
          </span>
          {matches.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBracketMap((prev) => !prev)}
              style={{
                padding: '7px 13px',
                borderRadius: '8px',
                border: '1px solid rgba(0, 242, 254, 0.45)',
                background: showBracketMap
                  ? 'linear-gradient(135deg, rgba(0, 242, 254, 0.25), rgba(59, 130, 246, 0.22))'
                  : 'rgba(15, 23, 42, 0.85)',
                color: '#00F2FE',
                fontSize: '0.75rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {showBracketMap ? '▲ Ẩn Sơ Đồ Nhánh Đấu' : '🏆 Chọn Phòng Theo Nhánh Đấu'}
            </button>
          )}
          <select
            className="ops-select font-mono"
            value={selectedMatch}
            onChange={(e) => {
              setSelectedMatch(e.target.value);
              onSelectBracketMatch?.(e.target.value);
            }}
          >
            {matches.length > 0 ? (
              matches.map((m) => (
                <option key={m.id} value={m.id}>
                  [{m.id}] {m.matchName}: {m.teamA.tag} vs {m.teamB.tag} ({m.status})
                </option>
              ))
            ) : (
              <>
                <option value="QF-01">Tứ kết 01 (QF-01): Saigon Flash vs V Gaming</option>
                <option value="SF-02">Bán kết 02 (SF-02): Cerberus vs Team Flash</option>
                <option value="GF">Chung kết tổng (GF): Đang chờ nhánh</option>
              </>
            )}
          </select>
        </div>
      </div>

      {/* Collapsible Visual Tournament Bracket Selector inside Match Thread */}
      {showBracketMap && matches.length > 0 && (
        <div style={{ marginBottom: '18px' }}>
          <TournamentBracketBoard
            matches={matches}
            selectedMatchId={selectedMatch}
            compact={true}
            onSelectMatch={(m) => {
              setSelectedMatch(m.id);
              onSelectBracketMatch?.(m.id);
            }}
          />
        </div>
      )}

      {/* Main Grid: Left = Operational Thread & Live Chat, Right = Roster & Lobby Hub */}
      <div className="ops-thread-grid">
        {/* LEFT COLUMN: THE OFFICIAL THREAD */}
        <div className="ops-thread-main-card">
          {/* Controls Bar */}
          <div className="thread-controls-bar">
            <div className="thread-filters">
              <span className="hud-label-tag">🎯 BỘ LỌC:</span>
              <button
                type="button"
                className={`filter-btn ${filter === 'ALL' ? 'active' : ''}`}
                onClick={() => setFilter('ALL')}
              >
                Tất cả ({messages.length})
              </button>
              <button
                type="button"
                className={`filter-btn ${filter === 'OPERATOR' ? 'active' : ''}`}
                onClick={() => setFilter('OPERATOR')}
              >
                👨‍⚖️ Chỉ lệnh Trọng tài
              </button>
              <button
                type="button"
                className={`filter-btn ${filter === 'EVIDENCE' ? 'active' : ''}`}
                onClick={() => setFilter('EVIDENCE')}
              >
                📸 Phòng & Bằng chứng
              </button>
            </div>

            <div className="hud-channel-badge">
              <span>🔒 KÊNH RIÊNG TƯ:</span>
              <strong>Captains & Operator L1</strong>
            </div>
          </div>

          {/* Messages Feed */}
          <div className="thread-feed-scroll">
            {filteredMessages.map((msg) => (
              <div key={msg.id} className={`thread-item-wrapper ${msg.type}`}>
                {/* 1. System Lobby Card */}
                {msg.type === 'system_lobby' && (
                  <div className="system-event-card lobby">
                    <div className="event-badge">🔑 CẤP THÔNG TIN PHÒNG THI ĐẤU CHÍNH THỨC</div>
                    <div className="event-time font-mono">{msg.time}</div>
                    <p className="event-desc">{msg.content}</p>
                    <div className="event-code-box font-mono">
                      <span>MÃ PHÒNG: <strong>{msg.meta?.roomId}</strong></span>
                      <span className="divider">|</span>
                      <span>MẬT KHẨU: <strong className="text-cyan">{msg.meta?.password}</strong></span>
                      <span className="divider">|</span>
                      <span className="text-muted text-xs">AUDIT: {msg.meta?.auditHash}</span>
                    </div>
                  </div>
                )}

                {/* 2. Operator Directive */}
                {msg.type === 'operator_directive' && (
                  <div className={`operator-directive-card ${msg.isCritical ? 'critical' : ''}`}>
                    <div className="directive-header">
                      <div className="flex-center gap-2">
                        <span className={`directive-tag ${msg.isCritical ? 'red' : 'purple'}`}>
                          {msg.isCritical ? '🛑 LỆNH KHẨN CẤP' : '👨‍⚖️ CHỈ ĐẠO TRỌNG TÀI'}
                        </span>
                        <strong className="text-xs text-secondary">{msg.sender}</strong>
                      </div>
                      <span className="text-xs text-muted font-mono">{msg.time}</span>
                    </div>
                    <div className="directive-body">{msg.content}</div>
                  </div>
                )}

                {/* 3. Captain Chat Message */}
                {msg.type === 'captain_msg' && (
                  <div className={`captain-chat-bubble ${msg.role === 'CAPTAIN_A' ? 'team-a' : 'team-b'}`}>
                    <div className="bubble-meta">
                      <span className="captain-tag">👑 {msg.sender}</span>
                      <span className="bubble-time font-mono">{msg.time}</span>
                    </div>
                    <div className="bubble-content">{msg.content}</div>
                  </div>
                )}

                {/* 4. Dual Submission Result Card */}
                {msg.type === 'dual_submission' && (
                  <div className="system-event-card results">
                    <div className="event-badge purple">📸 ĐỐI SOÁT KẾT QUẢ KÉP (DUAL SUBMISSION)</div>
                    <div className="event-time font-mono">{msg.time}</div>
                    <p className="event-desc">{msg.content}</p>
                    <div className="dual-scores-row">
                      <div className="score-pill team-a">
                        <span>Đội A (SGF):</span>
                        <strong className="text-success">{msg.meta?.scoreA}</strong>
                      </div>
                      <div className="vs-sign font-mono">VS</div>
                      <div className="score-pill team-b">
                        <span>Đội B (VGM):</span>
                        <strong className="text-secondary">{msg.meta?.scoreB}</strong>
                      </div>
                    </div>
                    <div className="ocr-meta-row font-mono text-xs">
                      <span>Độ khớp OCR: <strong className="text-success">{msg.meta?.ocrMatch}</strong></span>
                      <span>Dispute Window: <strong className="text-cyan">{msg.meta?.disputeTime} còn lại</strong></span>
                    </div>
                  </div>
                )}
              </div>
            ))}
            <div ref={chatBottomRef} />
          </div>

          {/* Quick Preset Directive Buttons */}
          <div className="quick-directives-bar">
            <span className="hud-label-tag cyan">⚡ LỆNH NHANH TRỌNG TÀI:</span>
            <div className="preset-buttons">
              <button
                type="button"
                className="btn-preset"
                onClick={() =>
                  handleSendMessage('Yêu cầu 2 đội vào đúng slot phòng trước 19:55 để khởi tranh đúng giờ.')
                }
              >
                📢 Nhắc vào phòng
              </button>
              <button
                type="button"
                className="btn-preset"
                onClick={() =>
                  handleSendMessage('Trọng tài thông báo: Tạm dừng trận đấu 2 phút để xử lý kỹ thuật ping.')
                }
              >
                ⏸️ Tạm dừng 2 phút
              </button>
              <button
                type="button"
                className="btn-preset"
                onClick={() =>
                  handleSendMessage('Phát hiện lỗi phòng game. Yêu cầu 2 đội thoát ra để Trọng tài tạo lại phòng.')
                }
              >
                🔄 Yêu cầu tạo lại phòng
              </button>
              <button
                type="button"
                className="btn-preset danger"
                onClick={() => {
                  setPriorityMode('CRITICAL');
                  handleSendMessage(
                    'CẢNH BÁO VI PHẠM: Đội hình thi đấu không khớp UID đăng ký. Đề nghị giải trình ngay lập tức!'
                  );
                }}
              >
                🛑 Cảnh cáo vi phạm
              </button>
            </div>
          </div>

          {/* Operator Input Bar */}
          <div className="thread-input-box">
            <div className="input-priority-selector">
              <label className="hud-label-tag">🎯 MỨC ĐỘ ƯU TIÊN:</label>
              <div className="priority-radios">
                <button
                  type="button"
                  className={`radio-pill ${priorityMode === 'NORMAL' ? 'active' : ''}`}
                  onClick={() => setPriorityMode('NORMAL')}
                >
                  Thông thường (NORMAL)
                </button>
                <button
                  type="button"
                  className={`radio-pill red ${priorityMode === 'CRITICAL' ? 'active' : ''}`}
                  onClick={() => setPriorityMode('CRITICAL')}
                >
                  Lệnh khẩn cấp (CRITICAL)
                </button>
              </div>
            </div>

            <div className="input-row">
              <textarea
                className="ops-textarea font-sans"
                rows={2}
                placeholder="Nhập chỉ thị chính thức của Trọng tài gửi tới 2 Đội trưởng và 10 tuyển thủ..."
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
              />

              <LoadingButton
                variant={priorityMode === 'CRITICAL' ? 'danger' : 'primary'}
                isLoading={isSending}
                loadingText="Đang gửi..."
                className="btn-send-directive"
                onClick={() => handleSendMessage()}
              >
                📤 PHÁT LỆNH TRỌNG TÀI
              </LoadingButton>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: ROSTER MONITOR & QUICK SHORTCUTS */}
        <div className="ops-thread-sidebar">
          {/* Match Snapshot Card */}
          <div className="sidebar-card card-tactile-lift laser-scan-border">
            <div className="sidebar-hud-header">
              <div className="hud-title-wrap">
                <span className="hud-icon-badge cyan">📡</span>
                <div>
                  <span className="hud-kicker">LOBBY SNAPSHOT • OP-007</span>
                  <h4 className="hud-title">THÔNG TIN PHÒNG ĐẤU</h4>
                </div>
              </div>
              <span className="badge-tag cyan font-mono">BO3</span>
            </div>

            <div className="hud-kv-card">
              <div className="info-kv-row">
                <span className="info-kv-label">MÃ PHÒNG</span>
                <div className="info-kv-value-wrap">
                  <code className="text-xs font-mono font-bold text-cyan">LQ_ROOM_778921</code>
                  <button
                    type="button"
                    className="hud-copy-btn copy-btn-pop"
                    title="Sao chép mã phòng"
                    onClick={() => copyToClipboard('LQ_ROOM_778921', 'Mã phòng')}
                  >
                    📋
                  </button>
                </div>
              </div>

              <div className="info-kv-row">
                <span className="info-kv-label">MẬT KHẨU</span>
                <div className="info-kv-value-wrap">
                  <code className="text-xs font-mono font-bold text-cyan">ESPORTS_PASS_99</code>
                  <button
                    type="button"
                    className="hud-copy-btn copy-btn-pop"
                    title="Sao chép mật khẩu"
                    onClick={() => copyToClipboard('ESPORTS_PASS_99', 'Mật khẩu')}
                  >
                    📋
                  </button>
                </div>
              </div>

              <div className="info-kv-row">
                <span className="info-kv-label">TRẠNG THÁI</span>
                <div className="info-kv-value-wrap">
                  <span className="status-pill warning text-xs font-mono">
                    PROVISIONAL (14:22)
                  </span>
                </div>
              </div>
            </div>

            <div className="btn-row mt-3">
              {onNavigateToLobby && (
                <button type="button" className="btn-secondary text-xs flex-1" onClick={onNavigateToLobby}>
                  ⚙️ Quản lý Lobby
                </button>
              )}
              {onNavigateToDisputes && (
                <button type="button" className="btn-secondary text-xs flex-1 text-alert" onClick={onNavigateToDisputes}>
                  ⚖️ Đối soát L1
                </button>
              )}
            </div>
          </div>

          {/* 10-Player Realtime Roster Tracker */}
          <div className="sidebar-card card-tactile-lift">
            <div className="sidebar-hud-header">
              <div className="hud-title-wrap">
                <span className="hud-icon-badge cyan">👥</span>
                <div>
                  <span className="hud-kicker">ROSTER MONITOR</span>
                  <h4 className="hud-title">10 TUYỂN THỦ TRONG TRẬN</h4>
                </div>
              </div>
              <div className="hud-ready-badge">
                <span className="live-dot-pulse" />
                <span>10/10 READY</span>
              </div>
            </div>

            {/* Tactical Telemetry Strip instead of awkward 2-line plain text */}
            <div className="roster-telemetry-strip">
              <span className="telemetry-tag">
                <span className="telemetry-live-dot" /> WS: KẾT NỐI (10/10)
              </span>
              <span className="telemetry-tag">
                🛡️ UID AUTO-VERIFIED
              </span>
            </div>

            {/* Squads Division */}
            <div className="roster-compact-list">
              {/* Squad Blue: Saigon Flash Academy */}
              <div className="roster-squad-group">
                <div className="roster-squad-header blue">
                  <span>🔵 ĐỘI XANH: SAIGON FLASH (SFA)</span>
                  <span className="squad-count">5/5</span>
                </div>
                {teamAMembers.map((m) => (
                  <div key={m.uid} className="roster-compact-item team-a">
                    <div className="roster-left">
                      <span className="status-dot green" />
                      <div>
                        <div className="player-name">
                          {m.name} {m.role === 'Captain' && <span className="text-gold" title="Đội trưởng">👑</span>}
                        </div>
                        <div className="player-uid">{m.uid}</div>
                      </div>
                    </div>
                    <div className="roster-right">
                      <span className="ping-pill font-mono">{m.ping}ms</span>
                      <span className="team-pill">SFA</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Squad Red: V Gaming Youth */}
              <div className="roster-squad-group">
                <div className="roster-squad-header red">
                  <span>🔴 ĐỘI ĐỎ: V GAMING YOUTH (VGY)</span>
                  <span className="squad-count">5/5</span>
                </div>
                {teamBMembers.map((m) => (
                  <div key={m.uid} className="roster-compact-item team-b">
                    <div className="roster-left">
                      <span className="status-dot green" />
                      <div>
                        <div className="player-name">
                          {m.name} {m.role === 'Captain' && <span className="text-gold" title="Đội trưởng">👑</span>}
                        </div>
                        <div className="player-uid">{m.uid}</div>
                      </div>
                    </div>
                    <div className="roster-right">
                      <span className="ping-pill font-mono">{m.ping}ms</span>
                      <span className="team-pill">VGY</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
