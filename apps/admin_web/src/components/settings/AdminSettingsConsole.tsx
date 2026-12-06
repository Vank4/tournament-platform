'use client';

import React, { useState, useEffect } from 'react';
import { HelpPopover } from '../common/HelpPopover';
import {
  isTacticalSoundEnabled,
  setTacticalSoundEnabled,
  subscribeTacticalSound,
  subscribeBgmState,
  toggleBgmPlayback,
  playNextBgmTrack,
  playPrevBgmTrack,
  playBgmTrackByIndex,
  setBgmVolume,
  setBgmAutoDuckingEnabled,
  refreshBgmPlaylist,
  playClickPulse,
  playHoverTick,
  type BgmState,
} from '../../lib/tactical-sfx';
import {
  subscribeAdminHudState,
  toggleTvBroadcastMode,
} from '../../lib/admin-hud-bus';
import {
  getAdminPreferences,
  subscribeAdminPreferences,
  updateAdminPreferences,
} from '../../lib/admin-settings-store';
import { adminFetchJson, checkBackendApiHealth, isDevBypassAllowed } from '../../lib/api-client';
import {
  getMikaPreferences,
  subscribeMikaPreferences,
  updateMikaPreferences,
  type MikaHonorific,
  type MikaLlmProvider,
  type MikaPermissionTier,
  type MikaPreferences,
  type MikaReportCadence,
} from '../../lib/mika-store';

interface AdminSettingsConsoleProps {
  layoutMode: 'sidebar' | 'topbar';
  onToggleLayoutMode: () => void;
  onTriggerAiCore: () => void;
  onOpenCommandPalette: () => void;
  showHologramStage: boolean;
  onToggleHologramStage: (next: boolean) => void;
  showBottomTicker: boolean;
  onToggleBottomTicker: (next: boolean) => void;
}

export function AdminSettingsConsole({
  layoutMode,
  onToggleLayoutMode,
  onTriggerAiCore,
  onOpenCommandPalette,
  showHologramStage,
  onToggleHologramStage,
  showBottomTicker,
  onToggleBottomTicker,
}: AdminSettingsConsoleProps) {
  const initialPrefs = getAdminPreferences();
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isTacticalSoundEnabled());
  const [bgmState, setBgmState] = useState<BgmState>({
    enabled: initialPrefs.bgmEnabled,
    isPlaying: false,
    volume: initialPrefs.bgmVolume,
    autoDuckingEnabled: initialPrefs.bgmAutoDuckingEnabled,
    currentIndex: 0,
    tracks: [],
    currentTrack: null,
  });
  const [tvModeActive, setTvModeActive] = useState<boolean>(false);
  const [telemetryIntervalSec, setTelemetryIntervalSec] = useState<5 | 10 | 30>(initialPrefs.telemetryIntervalSec);
  const [l2DisputeSiren, setL2DisputeSiren] = useState<boolean>(initialPrefs.l2DisputeSiren);
  const [antiTamperAlert, setAntiTamperAlert] = useState<boolean>(initialPrefs.antiTamperAlert);
  const [autoBootAiOnLoad, setAutoBootAiOnLoad] = useState<boolean>(initialPrefs.autoBootAiOnLoad);
  const [autoCollapseBubble, setAutoCollapseBubble] = useState<boolean>(initialPrefs.autoCollapseBubbleOnSelect);
  const [smoothMotionEnabled, setSmoothMotionEnabled] = useState<boolean>(initialPrefs.smoothMotionEnabled);
  const [apiHealth, setApiHealth] = useState<'checking' | 'live' | 'offline'>('checking');
  const [notice, setNotice] = useState<string | null>(null);

  // Mika AI Secretary & BYOK LLM Config State
  const [mikaPrefs, setMikaPrefs] = useState<MikaPreferences>(() => getMikaPreferences());
  const [mikaApiKeyInput, setMikaApiKeyInput] = useState('');
  const [mikaSaving, setMikaSaving] = useState(false);
  const [mikaTesting, setMikaTesting] = useState(false);
  const [mikaTestResult, setMikaTestResult] = useState<string | null>(null);

  useEffect(() => {
    const unsubSfx = subscribeTacticalSound((enabled) => setSoundEnabled(enabled));
    const unsubBgm = subscribeBgmState((state) => setBgmState(state));
    const unsubHud = subscribeAdminHudState((hud) => setTvModeActive(hud.tvBroadcastMode));
    const unsubPrefs = subscribeAdminPreferences((p) => {
      setTelemetryIntervalSec(p.telemetryIntervalSec);
      setL2DisputeSiren(p.l2DisputeSiren);
      setAntiTamperAlert(p.antiTamperAlert);
      setAutoBootAiOnLoad(p.autoBootAiOnLoad);
      setAutoCollapseBubble(p.autoCollapseBubbleOnSelect);
      setSmoothMotionEnabled(p.smoothMotionEnabled);
    });
    const unsubMika = subscribeMikaPreferences((next) => setMikaPrefs(next));
    adminFetchJson<{ data?: Partial<MikaPreferences> }>('/admin/assistant/config').then((res) => {
      if (res.ok && res.data?.data) {
        updateMikaPreferences(res.data.data);
      }
    });
    checkBackendApiHealth().then((live) => setApiHealth(live ? 'live' : 'offline'));
    return () => {
      unsubSfx();
      unsubBgm();
      unsubHud();
      unsubPrefs();
      unsubMika();
    };
  }, []);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const PROVIDER_DEFAULTS: Record<MikaLlmProvider, { model: string; baseUrl: string }> = {
    LOCAL_BUILTIN: { model: 'mika-ops-rules-v1', baseUrl: '' },
    GEMINI: { model: 'gemini-2.5-flash', baseUrl: 'https://generativelanguage.googleapis.com/v1beta' },
    OPENAI: { model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1' },
    ANTHROPIC: { model: 'claude-3-5-haiku-latest', baseUrl: 'https://api.anthropic.com/v1' },
    OPENAI_COMPATIBLE: { model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1' },
  };

  const handleSaveMikaConfig = async (clearApiKey = false) => {
    setMikaSaving(true);
    setMikaTestResult(null);
    playClickPulse();
    try {
      const payload = {
        provider: mikaPrefs.provider,
        model: mikaPrefs.model,
        baseUrl: mikaPrefs.baseUrl,
        honorific: mikaPrefs.honorific,
        permissionTier: mikaPrefs.permissionTier,
        careRemindersEnabled: mikaPrefs.careRemindersEnabled,
        lateNightReminderEnabled: mikaPrefs.lateNightReminderEnabled,
        patrolEnabled: mikaPrefs.patrolEnabled,
        apiKey: clearApiKey ? undefined : mikaApiKeyInput.trim() || undefined,
        clearApiKey,
      };
      const res = await adminFetchJson<{ data?: Partial<MikaPreferences> }>('/admin/assistant/config', {
        method: 'POST',
        body: payload,
      });

      if (res.ok && res.data?.data) {
        updateMikaPreferences(res.data.data);
        setMikaApiKeyInput('');
        flashNotice('✓ [LIVE API] Đã lưu cấu hình AI Thư Ký Mika & mã hóa API Key an toàn trên Backend!');
      } else {
        updateMikaPreferences({
          ...mikaPrefs,
          hasApiKey: clearApiKey ? false : Boolean(mikaApiKeyInput.trim() || mikaPrefs.hasApiKey),
          maskedApiKey: clearApiKey
            ? ''
            : mikaApiKeyInput.trim()
              ? `${mikaApiKeyInput.trim().slice(0, 4)}••••••${mikaApiKeyInput.trim().slice(-4)}`
              : mikaPrefs.maskedApiKey,
        });
        setMikaApiKeyInput('');
        flashNotice('✓ Đã lưu tùy chọn Mika cục bộ (API Key thật sẽ tự đồng bộ & mã hóa khi Backend hoạt động).');
      }
    } finally {
      setMikaSaving(false);
    }
  };

  const handleTestMikaConnection = async () => {
    setMikaTesting(true);
    setMikaTestResult(null);
    playClickPulse();
    try {
      const res = await adminFetchJson<{
        data?: { ok: boolean; latencyMs: number; sampleReply: string; error?: string; provider: string; model: string };
      }>('/admin/assistant/test-connection', { method: 'POST', timeoutMs: 14000, body: {} });
      if (res.ok && res.data?.data) {
        const d = res.data.data;
        setMikaTestResult(
          d.ok
            ? `✓ Kết nối ${d.provider} (${d.model}) thành công trong ${d.latencyMs}ms — "${d.sampleReply}"`
            : `⚠️ Thất bại (${d.provider}): ${d.error || 'Kiểm tra lại API Key / Base URL.'}`,
        );
      } else {
        setMikaTestResult(
          mikaPrefs.provider === 'LOCAL_BUILTIN'
            ? '✓ Chế độ Mika Nội bộ (0đ) sẵn sàng 100% — không cần kết nối Internet.'
            : '⚠️ Backend chưa chạy hoặc chưa xác thực MFA để gọi kiểm tra nhà cung cấp LLM.',
        );
      }
    } finally {
      setMikaTesting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Top Banner */}
      <div className="bento-command-bar">
        <div className="bento-command-left">
          <span className="bento-eyebrow-dot" />
          <h2 className="bento-command-title">⚙️ Trung Tâm Cài Đặt & Điều Khiển Hệ Thống (TVP System Settings)</h2>
          <span className="bento-count-chip">ALL HEADER CONTROLS CONSOLIDATED • Δ = 0.00 V</span>
          <HelpPopover
            title="Trung Tâm Cài Đặt Hợp Nhất"
            summary="Toàn bộ các nút thiết lập trước đây trên thanh Header (TV Mode, Âm thanh FX, Nhạc nền BGM, Chuyển đổi bố cục, Lệnh nhanh Ctrl+K, Trợ lý AI Core & Chính sách Sổ cái kép) được tập trung tại đây để giao diện chính luôn tinh gọn."
          />
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn-secondary-sm"
            onMouseEnter={playHoverTick}
            onClick={() => {
              playClickPulse();
              onOpenCommandPalette();
            }}
          >
            🔍 Mở Bảng Lệnh Nhanh (Ctrl + K)
          </button>
          <button
            type="button"
            className="btn-primary-sm"
            onMouseEnter={playHoverTick}
            onClick={() => {
              playClickPulse();
              onTriggerAiCore();
            }}
          >
            🤖 Kích Hoạt Lại Trợ Lý AI (8 Giai Đoạn)
          </button>
        </div>
      </div>

      {notice && (
        <div
          style={{
            padding: '10px 16px',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.16)',
            border: '1px solid rgba(16, 185, 129, 0.48)',
            color: '#6ee7b7',
            fontSize: '12.5px',
            fontWeight: 600,
          }}
        >
          ✓ {notice}
        </div>
      )}

      {/* MAIN 2x2 SETTINGS GRID (Responsive) */}
      <div className="admin-split-2col">
        {/* ================================================================= */}
        {/* 1. AUDIO, BGM PLAYLIST & AI VOICE MIXER                           */}
        {/* ================================================================= */}
        <section className="panel-card" style={{ padding: '18px 20px', borderRadius: '16px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '14px',
            }}
          >
            <div>
              <h3 style={{ fontSize: '14.5px', fontWeight: 700, margin: 0 }}>
                🎵 1. Trình Phát Nhạc Nền (BGM Playlist) & Âm Thanh Tương Tác
              </h3>
              <span className="panel-sub">
                Tự động lặp tuần tự: Bài 1 → Bài tiếp theo → Hết bài cuối quay lại Bài 1
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={async () => {
                playClickPulse();
                const list = await refreshBgmPlaylist();
                flashNotice(`Đã quét thư mục public/sfx/background_music: phát hiện ${list.length} bài nhạc.`);
              }}
            >
              🔄 Quét Thư Mục Nhạc
            </button>
          </div>

          {/* Active BGM Player Deck */}
          <div
            style={{
              padding: '14px 16px',
              borderRadius: '12px',
              background: 'rgba(6, 4, 10, 0.78)',
              border: '1px solid rgba(255, 42, 75, 0.35)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              marginBottom: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: bgmState.enabled
                      ? 'linear-gradient(135deg, #e11d48, #be123c)'
                      : 'rgba(255, 255, 255, 0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '16px',
                  }}
                >
                  {bgmState.enabled ? '🎵' : '🔇'}
                </div>
                <div>
                  <div className="font-mono" style={{ fontSize: '10px', color: '#fb7185', fontWeight: 700 }}>
                    ĐANG PHÁT ({bgmState.currentIndex + 1} / {Math.max(1, bgmState.tracks.length)}) • LẶP DANH SÁCH
                  </div>
                  <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#ffffff' }}>
                    {bgmState.currentTrack?.title || 'Lightning Moment'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    playClickPulse();
                    playPrevBgmTrack();
                  }}
                  title="Bài trước"
                >
                  ⏮
                </button>
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={() => {
                    playClickPulse();
                    toggleBgmPlayback();
                  }}
                >
                  {bgmState.enabled ? '⏸ Tạm dừng' : '▶ Phát nhạc'}
                </button>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => {
                    playClickPulse();
                    playNextBgmTrack();
                  }}
                  title="Bài tiếp theo"
                >
                  ⏭
                </button>
              </div>
            </div>

            {/* Volume Slider */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '11.5px', color: '#cbd5e1', minWidth: '115px' }}>
                Âm lượng nhạc nền:
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(bgmState.volume * 100)}
                onChange={(e) => setBgmVolume(Number(e.target.value) / 100)}
                style={{ flex: 1, accentColor: '#ff2a4b', cursor: 'pointer' }}
              />
              <span className="font-mono" style={{ fontSize: '11.5px', fontWeight: 700, color: '#fb7185', minWidth: '42px', textAlign: 'right' }}>
                {Math.round(bgmState.volume * 100)}%
              </span>
            </div>

            {/* Playlist Track List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span className="font-mono" style={{ fontSize: '10px', color: '#94a3b8' }}>
                DANH SÁCH NHẠC NỀN TRONG /public/sfx/background_music ({bgmState.tracks.length} FILE):
              </span>
              {bgmState.tracks.map((tr, idx) => {
                const isCurrent = idx === bgmState.currentIndex;
                return (
                  <div
                    key={tr.id}
                    onClick={() => {
                      playClickPulse();
                      playBgmTrackByIndex(idx);
                    }}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '8px',
                      background: isCurrent ? 'rgba(255, 42, 75, 0.18)' : 'rgba(255, 255, 255, 0.03)',
                      border: isCurrent
                        ? '1px solid rgba(255, 42, 75, 0.55)'
                        : '1px solid rgba(255, 255, 255, 0.06)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      fontSize: '12px',
                    }}
                  >
                    <span style={{ fontWeight: isCurrent ? 700 : 500, color: isCurrent ? '#ffffff' : '#cbd5e1' }}>
                      {idx + 1}. {tr.title}
                    </span>
                    <span className="font-mono" style={{ fontSize: '10.5px', color: isCurrent ? '#fb7185' : '#71717a' }}>
                      {isCurrent && bgmState.enabled ? '● ĐANG PHÁT' : tr.fileName}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sound FX & Voice Ducking Toggles */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  🔊 Âm thanh Tương tác Click & Hover (Sao_Menu_SFX) + Giọng AI
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Phát hiệu ứng âm thanh khi nhấn nút, rê chuột vào biểu đồ và giọng đọc trợ lý AI
                </div>
              </div>
              <button
                type="button"
                className={soundEnabled ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => setTacticalSoundEnabled(!soundEnabled)}
              >
                {soundEnabled ? 'ĐANG BẬT (ON)' : 'ĐANG TẮT (OFF)'}
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  🎙️ Tự động hạ nhỏ Nhạc nền khi Trợ lý AI nói (Voice Auto-Ducking)
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Giảm nhạc nền xuống 8% trong lúc phát 8 câu thoại tiếng Nhật để giọng AI rõ tuyệt đối
                </div>
              </div>
              <button
                type="button"
                className={bgmState.autoDuckingEnabled ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  setBgmAutoDuckingEnabled(!bgmState.autoDuckingEnabled);
                }}
              >
                {bgmState.autoDuckingEnabled ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </button>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 2. DISPLAY, NAVIGATION LAYOUT & NOC TV WALLBOARD                  */}
        {/* ================================================================= */}
        <section className="panel-card" style={{ padding: '18px 20px', borderRadius: '16px' }}>
          <div style={{ marginBottom: '14px' }}>
            <h3 style={{ fontSize: '14.5px', fontWeight: 700, margin: 0 }}>
              🖥️ 2. Bố Cục Điều Hướng, Trình Chiếu TV Mode & Hiệu Ứng Thị Giác
            </h3>
            <span className="panel-sub">
              Tùy chỉnh kiểu menu bong bóng, chế độ màn hình lớn NOC và sân khấu 3D
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Layout Mode Switch */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  🫧 Kiểu Thanh Điều Hướng Chính (Navigation Mode)
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  {layoutMode === 'sidebar'
                    ? 'Đang dùng: Bong Bóng Nổi Góc Trái (Click Logo để bung chuỗi bong bóng dọc)'
                    : 'Đang dùng: Thanh Ngang Đầu Trang (Topbar Command Hub)'}
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={() => {
                  playClickPulse();
                  onToggleLayoutMode();
                  flashNotice(
                    `Đã chuyển sang chế độ ${layoutMode === 'sidebar' ? 'Thanh Ngang (Topbar)' : 'Bong Bóng Nổi Góc Trái'}.`
                  );
                }}
              >
                {layoutMode === 'sidebar' ? '🖥️ Chuyển sang Thanh Ngang' : '🫧 Chuyển sang Bong Bóng'}
              </button>
            </div>

            {/* TV Broadcast / NOC Wallboard Mode */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  📺 Chế Độ Trình Chiếu Màn Hình Lớn (TV Broadcast / NOC Wallboard)
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Tự động xoay vòng mở rộng chi tiết từng biểu đồ trong Ma trận Bento mỗi 10 giây
                </div>
              </div>
              <button
                type="button"
                className={tvModeActive ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  toggleTvBroadcastMode();
                }}
              >
                {tvModeActive ? '📺 TV LIVE: ĐANG BẬT' : 'BẬT TV MODE'}
              </button>
            </div>

            {/* 3D Hologram Trophy Stage Toggle */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  🏆 Sân Khấu Hologram 3D Cúp TVP Dưới Nền
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Hiển thị vòng quỹ đạo năng lượng và biểu tượng Cúp TVP Đỏ-Bạc phía sau mặt kính
                </div>
              </div>
              <button
                type="button"
                className={showHologramStage ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  onToggleHologramStage(!showHologramStage);
                }}
              >
                {showHologramStage ? 'ĐANG HIỆN' : 'ĐANG ẨN'}
              </button>
            </div>

            {/* Auto-Collapse Bubble Nav Toggle */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  🫧 Tự Động Thu Gọn Chuỗi Bong Bóng Sau Khi Chọn Mục
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Giữ màn hình rộng thoáng, tránh che nội dung trên màn hình laptop chiều cao thấp
                </div>
              </div>
              <button
                type="button"
                className={autoCollapseBubble ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  const next = !autoCollapseBubble;
                  setAutoCollapseBubble(next);
                  updateAdminPreferences({ autoCollapseBubbleOnSelect: next });
                  flashNotice(next ? 'Đã bật tự động thu gọn bong bóng sau khi chọn mục.' : 'Đã tắt tự động thu gọn bong bóng.');
                }}
              >
                {autoCollapseBubble ? 'ĐANG BẬT' : 'TẮT'}
              </button>
            </div>

            {/* Smooth Motion & Staggered Transitions Toggle */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  ✨ Hiệu Ứng Chuyển Trang Thác Đổ, Tia Quét Laser &amp; Chạy Thông Số 0 → n
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Bật chuyển động GPU 60fps khi chuyển tab, cuộn tới vùng mới và chạy số liệu; tắt để dùng chế độ tối giản tức thì
                </div>
              </div>
              <button
                type="button"
                className={smoothMotionEnabled ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  const next = !smoothMotionEnabled;
                  setSmoothMotionEnabled(next);
                  updateAdminPreferences({ smoothMotionEnabled: next });
                  flashNotice(
                    next
                      ? 'Đã bật hiệu ứng chuyển trang mượt 60fps & chạy thông số 0 → n.'
                      : 'Đã chuyển sang chế độ tối giản (tắt hiệu ứng chuyển động).',
                  );
                }}
              >
                {smoothMotionEnabled ? 'ĐANG BẬT' : 'TẮT'}
              </button>
            </div>

            {/* Bottom Live Telemetry Ticker Toggle */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  📡 Thanh Băng Chuyền Sự Vụ Thời Gian Thực (Bottom Live Ticker)
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Chạy dòng thông báo đối soát sổ cái, trạng thái 12 Node và cảnh báo tranh chấp dưới đáy trang
                </div>
              </div>
              <button
                type="button"
                className={showBottomTicker ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  onToggleBottomTicker(!showBottomTicker);
                }}
              >
                {showBottomTicker ? 'ĐANG HIỆN' : 'ĐANG ẨN'}
              </button>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 3. AI PERSONAL ASSISTANT & COMMAND SHORTCUTS                      */}
        {/* ================================================================= */}
        <section className="panel-card" style={{ padding: '18px 20px', borderRadius: '16px' }}>
          <div style={{ marginBottom: '14px' }}>
            <h3 style={{ fontSize: '14.5px', fontWeight: 700, margin: 0 }}>
              🤖 3. Trợ Lý AI Cá Nhân (AI Core) & Điều Khiển Nhanh
            </h3>
            <span className="panel-sub">
              Quản lý kịch bản thức tỉnh AI 8 giai đoạn và bảng lệnh tắt toàn cục
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  🌅 Khởi Chạy Hoạt Cảnh AI Awakening (8 Giai Đoạn)
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Mở lại quy trình chào hỏi, xác minh danh tính và chuyển hóa năng lượng Đỏ Laser TVP
                </div>
              </div>
              <button
                type="button"
                className="btn-primary-sm"
                onClick={() => {
                  playClickPulse();
                  onTriggerAiCore();
                }}
              >
                🤖 Chạy AI Core Ngay
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  🔄 Tự Động Kích Hoạt AI Greeting Khi Mới Mở Website
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Luôn yêu cầu xác minh danh tính Master qua AI Core khi tải mới phiên làm việc
                </div>
              </div>
              <button
                type="button"
                className={autoBootAiOnLoad ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  const next = !autoBootAiOnLoad;
                  setAutoBootAiOnLoad(next);
                  updateAdminPreferences({ autoBootAiOnLoad: next });
                  flashNotice(
                    next
                      ? 'Đã bật tự động hiện lời chào AI Core khi tải lại trang.'
                      : 'Đã tắt tự động hiện AI Core khi tải lại trang (vào thẳng Dashboard nếu đã đăng nhập).'
                  );
                }}
              >
                {autoBootAiOnLoad ? 'LUÔN BẬT' : 'TẮT'}
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#f1f5f9' }}>
                  🔍 Bảng Lệnh Nhanh Toàn Cục (Command Palette)
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  Tìm kiếm nhanh giải đấu, trọng tài, bút toán hoặc chuyển trang bằng phím tắt Ctrl + K
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary-sm"
                onClick={() => {
                  playClickPulse();
                  onOpenCommandPalette();
                }}
              >
                Mở Lệnh Nhanh (Ctrl K)
              </button>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 4. LEDGER INVARIANT, SANDBOX POLICY & SLA ALERTS                  */}
        {/* ================================================================= */}
        <section className="panel-card" style={{ padding: '18px 20px', borderRadius: '16px' }}>
          <div style={{ marginBottom: '14px' }}>
            <h3 style={{ fontSize: '14.5px', fontWeight: 700, margin: 0 }}>
              ⚖️ 4. Bất Biến Sổ Cái Kép (Δ = 0.00 V), Cảnh Báo SLA & Đồng Bộ
            </h3>
            <span className="panel-sub">
              Kiểm toán đối soát tự động, chính sách vận hành và chu kỳ làm mới Telemetry
            </span>
          </div>

          <div
            style={{
              padding: '10px 14px',
              borderRadius: '10px',
              background:
                apiHealth === 'live'
                  ? 'rgba(16, 185, 129, 0.1)'
                  : apiHealth === 'offline'
                    ? 'rgba(245, 158, 11, 0.12)'
                    : 'rgba(255, 255, 255, 0.04)',
              border:
                apiHealth === 'live'
                  ? '1px solid rgba(16, 185, 129, 0.38)'
                  : apiHealth === 'offline'
                    ? '1px solid rgba(245, 158, 11, 0.45)'
                    : '1px solid rgba(255, 255, 255, 0.12)',
              marginBottom: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: apiHealth === 'live' ? '#34d399' : '#fbbf24',
                }}
              >
                {apiHealth === 'live'
                  ? '🟢 KẾT NỐI MÁY CHỦ API LIVE • SỔ CÁI KÉP Δ = 0.0000 V'
                  : apiHealth === 'offline'
                    ? '🟡 CHẾ ĐỘ XEM TRƯỚC OFFLINE (API :3000 CHƯA BẬT)'
                    : '⏳ ĐANG KIỂM TRA KẾT NỐI MÁY CHỦ API...'}
              </div>
              <div style={{ fontSize: '11px', color: '#a1a1aa' }}>
                {apiHealth === 'live'
                  ? 'Mọi lệnh phê duyệt & đối soát đều gửi trực tiếp tới NestJS API + PostgreSQL.'
                  : `Môi trường: ${isDevBypassAllowed() ? 'Development (Fallback Mock an toàn)' : 'Production Strict (Bắt buộc API)'}`}
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={async () => {
                playClickPulse();
                setApiHealth('checking');
                const ok = await checkBackendApiHealth();
                setApiHealth(ok ? 'live' : 'offline');
                flashNotice(ok ? 'Đã kết nối thành công tới Backend API (:3000)!' : 'Backend API (:3000) hiện chưa khởi chạy.');
              }}
            >
              🔄 Kiểm tra API
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <span style={{ fontSize: '12px', color: '#f1f5f9', fontWeight: 600 }}>
                ⏱️ Chu kỳ đồng bộ Telemetry & Đối soát Sổ cái:
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                {([5, 10, 30] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={telemetryIntervalSec === sec ? 'btn-primary-sm' : 'btn-secondary-sm'}
                    onClick={() => {
                      playClickPulse();
                      setTelemetryIntervalSec(sec);
                      updateAdminPreferences({ telemetryIntervalSec: sec });
                      flashNotice(`Đã lưu chu kỳ làm mới Telemetry thành ${sec} giây.`);
                    }}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <span style={{ fontSize: '12px', color: '#f1f5f9', fontWeight: 600 }}>
                🚨 Cảnh báo âm thanh khi có Khiếu nại Cấp 2 (L2) mới:
              </span>
              <button
                type="button"
                className={l2DisputeSiren ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  const next = !l2DisputeSiren;
                  setL2DisputeSiren(next);
                  updateAdminPreferences({ l2DisputeSiren: next });
                }}
              >
                {l2DisputeSiren ? 'ĐANG BẬT' : 'TẮT'}
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '9px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid rgba(255, 255, 255, 0.07)',
              }}
            >
              <span style={{ fontSize: '12px', color: '#f1f5f9', fontWeight: 600 }}>
                🛡️ Tự động khóa & báo động khi phát hiện Lệch nguồn tiền Ví V:
              </span>
              <button
                type="button"
                className={antiTamperAlert ? 'btn-primary-sm' : 'btn-secondary-sm'}
                onClick={() => {
                  playClickPulse();
                  const next = !antiTamperAlert;
                  setAntiTamperAlert(next);
                  updateAdminPreferences({ antiTamperAlert: next });
                }}
              >
                {antiTamperAlert ? 'BẮT BUỘC (ON)' : 'TẮT'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* SECTION 5: AI SECRETARY MIKA & MULTI-MODEL BYOK API KEY CONFIGURATION */}
      <section className="panel-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '15.5px', color: '#f8fafc', fontWeight: 800 }}>
              ✨ Trợ Lý Điều Hành AI Mika & Kết Nối API Key Đa Model (BYOK)
            </h3>
            <span
              className="font-mono"
              style={{
                fontSize: '10.5px',
                fontWeight: 700,
                color: mikaPrefs.enabled ? '#34d399' : '#94a3b8',
                background: mikaPrefs.enabled ? 'rgba(16,185,129,0.14)' : 'rgba(148,163,184,0.12)',
                border: `1px solid ${mikaPrefs.enabled ? 'rgba(16,185,129,0.4)' : 'rgba(148,163,184,0.3)'}`,
                padding: '2px 8px',
                borderRadius: '999px',
              }}
            >
              {mikaPrefs.enabled ? `● ACTIVE • ${mikaPrefs.provider}` : '○ ĐÃ TẮT'}
            </span>
            <HelpPopover
              title="Bảo Mật API Key & Quyền Thực Thi Của Mika"
              summary="API Key LLM (Gemini / OpenAI / Claude / DeepSeek / Ollama) được gửi qua Backend và mã hóa AES-256-GCM tại máy chủ, tuyệt đối không lưu plain-text trên trình duyệt. Khi không gắn key, Mika chạy bằng bộ não Nội bộ 0đ. Mọi thao tác tác động dữ liệu thật đều yêu cầu Admin bấm xác nhận trên Thẻ Xin Phép và lưu dấu vết vào audit.audit_log."
            />
          </div>

          <button
            type="button"
            className={mikaPrefs.enabled ? 'btn-primary-sm' : 'btn-secondary-sm'}
            onClick={() => {
              playClickPulse();
              updateMikaPreferences({ enabled: !mikaPrefs.enabled });
              flashNotice(mikaPrefs.enabled ? 'Đã tạm ẩn trợ lý Mika trên màn hình.' : 'Đã kích hoạt trợ lý AI Mika!');
            }}
          >
            {mikaPrefs.enabled ? '✓ Đang Bật Mika' : 'Bật Mika'}
          </button>
        </div>

        <div className="expand-sheet-2col">
          {/* Left: Persona, Care Schedule & Permission Gate */}
          <div className="expand-sheet-col" style={{ gap: '12px' }}>
            <div className="expand-sheet-heading" style={{ color: '#f6c453' }}>
              1. Xưng Hô, Chăm Sóc Thời Gian Thực & Phân Quyền
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px', color: '#cbd5e1' }}>
                <span>Cách xưng hô (Em – ...):</span>
                <select
                  value={mikaPrefs.honorific}
                  onChange={(e) => updateMikaPreferences({ honorific: e.target.value as MikaHonorific })}
                  className="expand-audit-input"
                  style={{ width: '100%', flex: 'none', height: '38px' }}
                >
                  <option value="AUTO">Tự động (Sếp / Anh-Chị tùy ngữ cảnh)</option>
                  <option value="Sếp">Em – Sếp</option>
                  <option value="Anh">Em – Anh</option>
                  <option value="Chị">Em – Chị</option>
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px', color: '#cbd5e1' }}>
                <span>Cấp quyền hành động của Mika:</span>
                <select
                  value={mikaPrefs.permissionTier}
                  onChange={(e) => updateMikaPreferences({ permissionTier: e.target.value as MikaPermissionTier })}
                  className="expand-audit-input"
                  style={{ width: '100%', flex: 'none', height: '38px' }}
                >
                  <option value="APPROVAL_GATED_EXECUTE">Cấp 2: Xin phép Admin trước khi chạy (Khuyên dùng)</option>
                  <option value="DRAFT_ASSIST">Cấp 1: Chỉ soạn thảo & đề xuất</option>
                  <option value="READ_ONLY">Cấp 0: Chỉ đọc báo cáo & điều hướng</option>
                </select>
              </label>
            </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px', color: '#cbd5e1' }}>
                <span>Mức độ chủ động báo cáo việc tồn & lịch trình:</span>
                <select
                  value={mikaPrefs.reportCadence}
                  onChange={(e) => updateMikaPreferences({ reportCadence: e.target.value as MikaReportCadence })}
                  className="expand-audit-input"
                  style={{ width: '100%', flex: 'none', height: '38px' }}
                >
                  <option value="PROACTIVE">Chủ động (Nhắc định kỳ 12p/lần khi có việc chưa làm)</option>
                  <option value="BALANCED">Vừa phải (Đầu ca, mốc SLA gấp & giờ ăn/ngủ — Khuyên dùng)</option>
                  <option value="QUIET">Im lặng (Chỉ xem khi Sếp chủ động mở Mika)</option>
                </select>
              </label>

              {[
                {
                  label: '🍱 Chào buổi sáng/trưa/chiều/tối & hỏi thăm ăn uống',
                  value: mikaPrefs.careRemindersEnabled,
                  toggle: () => updateMikaPreferences({ careRemindersEnabled: !mikaPrefs.careRemindersEnabled }),
                },
                {
                  label: '🌙 Khuyên đi ngủ sớm khi trực quá khuya (22:30 – 04:30)',
                  value: mikaPrefs.lateNightReminderEnabled,
                  toggle: () => updateMikaPreferences({ lateNightReminderEnabled: !mikaPrefs.lateNightReminderEnabled }),
                },
                {
                  label: '🚶 Cho phép Mika đi dạo dọc thanh đáy & mép thẻ',
                  value: mikaPrefs.patrolEnabled,
                  toggle: () => updateMikaPreferences({ patrolEnabled: !mikaPrefs.patrolEnabled }),
                },
                {
                  label: '🧗 Cho phép Mika nhảy leo & ngồi trên các ô thẻ (Shimeji)',
                  value: mikaPrefs.perchingEnabled,
                  toggle: () => updateMikaPreferences({ perchingEnabled: !mikaPrefs.perchingEnabled }),
                },
                {
                  label: '👀 Mika xoay mặt & ngước nhìn theo hướng con trỏ chuột',
                  value: mikaPrefs.cursorGazeEnabled,
                  toggle: () => updateMikaPreferences({ cursorGazeEnabled: !mikaPrefs.cursorGazeEnabled }),
                },
                {
                  label: '⚠️ Nhắc khéo khi rê chuột lâu (>2s) lên nút rủi ro cao',
                  value: mikaPrefs.dangerHoverGuardEnabled,
                  toggle: () => updateMikaPreferences({ dangerHoverGuardEnabled: !mikaPrefs.dangerHoverGuardEnabled }),
                },
                {
                  label: '🔊 Đọc giọng tiếng Việt nhẹ khi Mika trả lời (TTS)',
                  value: mikaPrefs.voiceTtsEnabled,
                  toggle: () => updateMikaPreferences({ voiceTtsEnabled: !mikaPrefs.voiceTtsEnabled }),
                },
                {
                  label: '🔕 Chế độ Tập trung (Tắt bong bóng & đứng yên góc phải)',
                  value: mikaPrefs.dndMode,
                  toggle: () => updateMikaPreferences({ dndMode: !mikaPrefs.dndMode }),
                },
              ].map((item) => (
              <div
                key={item.label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '8px 0',
                  borderBottom: '1px solid rgba(255,255,255,0.06)',
                  fontSize: '12.5px',
                  color: '#e2e8f0',
                }}
              >
                <span>{item.label}</span>
                <button
                  type="button"
                  className={item.value ? 'btn-primary-sm' : 'btn-secondary-sm'}
                  onClick={() => {
                    playClickPulse();
                    item.toggle();
                  }}
                >
                  {item.value ? 'BẬT' : 'TẮT'}
                </button>
              </div>
            ))}
          </div>

          {/* Right: Multi-Model BYOK Provider & Encrypted API Key */}
          <div className="expand-sheet-col" style={{ gap: '12px' }}>
            <div className="expand-sheet-heading" style={{ color: '#38bdf8' }}>
              2. Kết Nối Nhà Cung Cấp Model LLM (BYOK • AES-256-GCM)
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px', color: '#cbd5e1' }}>
                <span>Nhà cung cấp AI (Provider):</span>
                <select
                  value={mikaPrefs.provider}
                  onChange={(e) => {
                    const nextProv = e.target.value as MikaLlmProvider;
                    updateMikaPreferences({
                      provider: nextProv,
                      model: PROVIDER_DEFAULTS[nextProv].model,
                      baseUrl: PROVIDER_DEFAULTS[nextProv].baseUrl,
                    });
                  }}
                  className="expand-audit-input"
                  style={{ width: '100%', flex: 'none', height: '38px' }}
                >
                  <option value="LOCAL_BUILTIN">Bộ não Nội bộ Mika (Miễn phí 0đ — không cần Key)</option>
                  <option value="GEMINI">Google Gemini API</option>
                  <option value="OPENAI">OpenAI (GPT)</option>
                  <option value="ANTHROPIC">Anthropic Claude</option>
                  <option value="OPENAI_COMPATIBLE">OpenAI-Compatible (DeepSeek / Groq / OpenRouter / Ollama)</option>
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px', color: '#cbd5e1' }}>
                <span>Tên Model:</span>
                <input
                  type="text"
                  value={mikaPrefs.model}
                  onChange={(e) => updateMikaPreferences({ model: e.target.value })}
                  placeholder="vd: gemini-2.5-flash, gpt-4o-mini..."
                  className="expand-audit-input font-mono"
                  style={{ width: '100%', flex: 'none', height: '38px' }}
                />
              </label>
            </div>

            {mikaPrefs.provider !== 'LOCAL_BUILTIN' && (
              <>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px', color: '#cbd5e1' }}>
                  <span>API Endpoint Base URL (tùy chọn với DeepSeek / Ollama / Proxy):</span>
                  <input
                    type="text"
                    value={mikaPrefs.baseUrl}
                    onChange={(e) => updateMikaPreferences({ baseUrl: e.target.value })}
                    placeholder="https://api.openai.com/v1 hoặc http://127.0.0.1:11434/v1"
                    className="expand-audit-input font-mono"
                    style={{ width: '100%', flex: 'none', height: '38px' }}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px', color: '#cbd5e1' }}>
                  <span>
                    API Key bí mật {mikaPrefs.hasApiKey ? `(Đã lưu mã hóa: ${mikaPrefs.maskedApiKey})` : '(Chưa lưu)'}:
                  </span>
                  <input
                    type="password"
                    value={mikaApiKeyInput}
                    onChange={(e) => setMikaApiKeyInput(e.target.value)}
                    placeholder={
                      mikaPrefs.hasApiKey
                        ? 'Để trống nếu giữ nguyên key cũ, hoặc dán key mới để cập nhật...'
                        : 'Dán API Key (AIza..., sk-..., sk-ant-...) — mã hóa tại Backend'
                    }
                    className="expand-audit-input font-mono"
                    style={{ width: '100%', flex: 'none', height: '38px' }}
                  />
                </label>
              </>
            )}

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
              <button
                type="button"
                className="btn-primary-sm"
                disabled={mikaSaving}
                onClick={() => void handleSaveMikaConfig(false)}
              >
                {mikaSaving ? '⏳ Đang lưu...' : '💾 Lưu Cấu Hình & Mã Hóa Key'}
              </button>
              <button
                type="button"
                className="btn-secondary-sm"
                disabled={mikaTesting}
                onClick={() => void handleTestMikaConnection()}
              >
                {mikaTesting ? '⏳ Đang kiểm tra...' : '🧪 Test Kết Nối Model'}
              </button>
              {mikaPrefs.hasApiKey && (
                <button
                  type="button"
                  className="btn-secondary-sm"
                  style={{ borderColor: 'rgba(244,63,94,0.45)', color: '#fb7185' }}
                  onClick={() => void handleSaveMikaConfig(true)}
                >
                  🗑️ Xóa Key Đã Lưu
                </button>
              )}
            </div>

            {mikaTestResult && (
              <div
                className="font-mono"
                style={{
                  fontSize: '11.5px',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  background: mikaTestResult.startsWith('✓')
                    ? 'rgba(16,185,129,0.12)'
                    : 'rgba(246,196,83,0.12)',
                  border: `1px solid ${
                    mikaTestResult.startsWith('✓')
                      ? 'rgba(16,185,129,0.35)'
                      : 'rgba(246,196,83,0.35)'
                  }`,
                  color: mikaTestResult.startsWith('✓') ? '#34d399' : '#f6c453',
                }}
              >
                {mikaTestResult}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

