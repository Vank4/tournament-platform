'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../common/ToastProvider';
import { LoadingButton } from '../common/LoadingButton';
import { HelpPopover } from '../common/HelpPopover';

export interface BrSquadPlacement {
  id: string;
  name: string;
  tag: string;
  captain: string;
  captainUid: string;
  rank: number;
  kills: number;
  evidenceUrl?: string;
  evidenceHash?: string;
  evidenceTime?: string;
}

export interface BrPlayerContestant {
  id: string;
  seedNumber: number;
  playerName: string;
  gamerHandle: string;
  uid: string;
  squadId: string;
  squadName: string;
  squadTag: string;
  roleInSquad: 'Đội trưởng' | 'Xạ thủ' | 'Đột kích' | 'Hỗ trợ';
  kills: number;
  isEliminated: boolean;
  /** Thứ hạng chính thức khi bị loại (52 -> 2) hoặc sống sót cuối cùng (1) */
  finalRank: number | null;
  eliminatedAtOrder: number | null;
  eliminatedTimestamp?: string;
}

export interface BrSquadGroup {
  squadId: string;
  squadNumber: number;
  squadName: string;
  squadTag: string;
  captainName: string;
  captainUid: string;
  members: BrPlayerContestant[];
  totalKills: number;
  aliveMemberCount: number;
  isEliminated: boolean;
  /** Thứ hạng đội (13 -> 1) */
  finalRank: number | null;
  eliminatedAtOrder: number | null;
  eliminatedTimestamp?: string;
  evidenceHash: string;
}

type BrCompetitionMode = 'SOLO' | 'SQUAD';

// Bảng điểm chuẩn Battle Royale Esports
function calculatePlacementPoints(rank: number | null): number {
  if (!rank) return 0;
  switch (rank) {
    case 1:
      return 15;
    case 2:
      return 12;
    case 3:
      return 10;
    case 4:
      return 8;
    case 5:
      return 6;
    case 6:
      return 5;
    case 7:
      return 4;
    case 8:
      return 3;
    case 9:
    case 10:
      return 2;
    case 11:
    case 12:
    case 13:
    case 14:
    case 15:
      return 1;
    default:
      return 0;
  }
}

// Danh sách 13 Đội × 4 Tuyển Thủ = ĐÚNG 52 TUYỂN THỦ SINH TỒN
const SQUAD_DEFINITIONS: Array<{
  squadId: string;
  name: string;
  tag: string;
  members: Array<{ handle: string; fullName: string; uid: string; defaultKills: number }>;
}> = [
  {
    squadId: 'sq-01',
    name: 'Dragon Slayer Club',
    tag: 'DSC',
    members: [
      { handle: 'DSC.DatVua', fullName: 'Nguyễn Văn Đạt', uid: 'BR_4719201', defaultKills: 6 },
      { handle: 'DSC.Kira', fullName: 'Trần Hoàng Phúc', uid: 'BR_4719202', defaultKills: 4 },
      { handle: 'DSC.Shadow', fullName: 'Lê Minh Tuấn', uid: 'BR_4719203', defaultKills: 3 },
      { handle: 'DSC.Zephyr', fullName: 'Phạm Gia Bảo', uid: 'BR_4719204', defaultKills: 2 },
    ],
  },
  {
    squadId: 'sq-02',
    name: 'Team Flash Junior',
    tag: 'TFJ',
    members: [
      { handle: 'TFJ.TuanAnh', fullName: 'Đỗ Tuấn Anh', uid: 'BR_3319021', defaultKills: 5 },
      { handle: 'TFJ.Blaze', fullName: 'Vũ Quang Huy', uid: 'BR_3319022', defaultKills: 3 },
      { handle: 'TFJ.Storm', fullName: 'Ngô Đức Thịnh', uid: 'BR_3319023', defaultKills: 3 },
      { handle: 'TFJ.Frost', fullName: 'Bùi Hoàng Việt', uid: 'BR_3319024', defaultKills: 2 },
    ],
  },
  {
    squadId: 'sq-03',
    name: 'Saigon Flash Academy',
    tag: 'SFA',
    members: [
      { handle: 'SFA.VinhPro', fullName: 'Trần Thế Vinh', uid: 'BR_8829101', defaultKills: 5 },
      { handle: 'SFA.Apex', fullName: 'Đặng Quốc Khánh', uid: 'BR_8829102', defaultKills: 3 },
      { handle: 'SFA.Raptor', fullName: 'Hồ Minh Quân', uid: 'BR_8829103', defaultKills: 2 },
      { handle: 'SFA.Nova', fullName: 'Lý Thanh Tùng', uid: 'BR_8829104', defaultKills: 2 },
    ],
  },
  {
    squadId: 'sq-04',
    name: 'V Gaming Youth',
    tag: 'VGY',
    members: [
      { handle: 'VGY.NamPro', fullName: 'Lê Hoàng Nam', uid: 'BR_9102841', defaultKills: 4 },
      { handle: 'VGY.BirdLB', fullName: 'Nguyễn Hải Đăng', uid: 'BR_9102842', defaultKills: 3 },
      { handle: 'VGY.Maris', fullName: 'Phan Thanh Hải', uid: 'BR_9102843', defaultKills: 2 },
      { handle: 'VGY.Han', fullName: 'Trịnh Quốc Huy', uid: 'BR_9102844', defaultKills: 1 },
    ],
  },
  {
    squadId: 'sq-05',
    name: 'Bacon Time VN',
    tag: 'BTM',
    members: [
      { handle: 'BTM.QuocBao', fullName: 'Phạm Quốc Bảo', uid: 'BR_1029381', defaultKills: 4 },
      { handle: 'BTM.Moowan', fullName: 'Trương Minh Khôi', uid: 'BR_1029382', defaultKills: 2 },
      { handle: 'BTM.Kimsensei', fullName: 'Võ Hoàng Lâm', uid: 'BR_1029383', defaultKills: 2 },
      { handle: 'BTM.AlmondP', fullName: 'Đinh Tuấn Kiệt', uid: 'BR_1029384', defaultKills: 1 },
    ],
  },
  {
    squadId: 'sq-06',
    name: 'Box Gaming Neo',
    tag: 'BOX',
    members: [
      { handle: 'BOX.TanLoc', fullName: 'Ngô Tấn Lộc', uid: 'BR_2291031', defaultKills: 3 },
      { handle: 'BOX.Ara', fullName: 'Lương Gia Hưng', uid: 'BR_2291032', defaultKills: 2 },
      { handle: 'BOX.Kuga', fullName: 'Hà Minh Đức', uid: 'BR_2291033', defaultKills: 2 },
      { handle: 'BOX.Oppa', fullName: 'Tạ Quốc Cường', uid: 'BR_2291034', defaultKills: 1 },
    ],
  },
  {
    squadId: 'sq-07',
    name: 'Heavy Academy',
    tag: 'HEV',
    members: [
      { handle: 'HEV.MinhTri', fullName: 'Phan Minh Trí', uid: 'BR_4419201', defaultKills: 3 },
      { handle: 'HEV.Siro', fullName: 'Châu Hoàng Dũng', uid: 'BR_4419202', defaultKills: 2 },
      { handle: 'HEV.Triet', fullName: 'Mai Anh Triết', uid: 'BR_4419203', defaultKills: 1 },
      { handle: 'HEV.Kun', fullName: 'Đoàn Văn Khải', uid: 'BR_4419204', defaultKills: 1 },
    ],
  },
  {
    squadId: 'sq-08',
    name: 'V Gaming Rising',
    tag: 'VGR',
    members: [
      { handle: 'VGR.GiaHuy', fullName: 'Bùi Gia Huy', uid: 'BR_6610291', defaultKills: 3 },
      { handle: 'VGR.Sea', fullName: 'Lê Hải Sơn', uid: 'BR_6610292', defaultKills: 2 },
      { handle: 'VGR.QuangHai', fullName: 'Nguyễn Quang Hải', uid: 'BR_6610293', defaultKills: 1 },
      { handle: 'VGR.HoangTD', fullName: 'Trần Đình Hoàng', uid: 'BR_6610294', defaultKills: 1 },
    ],
  },
  {
    squadId: 'sq-09',
    name: 'Cerberus Rookies',
    tag: 'CES',
    members: [
      { handle: 'CES.HoangLong', fullName: 'Trịnh Hoàng Long', uid: 'BR_1982731', defaultKills: 2 },
      { handle: 'CES.Artemis', fullName: 'Cù Minh Tiến', uid: 'BR_1982732', defaultKills: 2 },
      { handle: 'CES.Pun', fullName: 'Dương Quốc Đạt', uid: 'BR_1982733', defaultKills: 1 },
      { handle: 'CES.RonOP', fullName: 'Lê Văn Ron', uid: 'BR_1982734', defaultKills: 1 },
    ],
  },
  {
    squadId: 'sq-10',
    name: 'Phantom Squad',
    tag: 'PHT',
    members: [
      { handle: 'PHT.KhangVu', fullName: 'Vũ Minh Khang', uid: 'BR_5519201', defaultKills: 2 },
      { handle: 'PHT.Ghost', fullName: 'Phùng Thế Hiển', uid: 'BR_5519202', defaultKills: 1 },
      { handle: 'PHT.Specter', fullName: 'Tô Hoàng Nam', uid: 'BR_5519203', defaultKills: 1 },
      { handle: 'PHT.Wraith', fullName: 'Vương Đình Bách', uid: 'BR_5519204', defaultKills: 1 },
    ],
  },
  {
    squadId: 'sq-11',
    name: 'Hanoi Phoenix',
    tag: 'HNP',
    members: [
      { handle: 'HNP.VietHQ', fullName: 'Hoàng Quốc Việt', uid: 'BR_7720191', defaultKills: 2 },
      { handle: 'HNP.Flame', fullName: 'Lê Nhật Minh', uid: 'BR_7720192', defaultKills: 1 },
      { handle: 'HNP.Ember', fullName: 'Nguyễn Trọng Nghĩa', uid: 'BR_7720193', defaultKills: 1 },
      { handle: 'HNP.Solar', fullName: 'Đào Duy Khánh', uid: 'BR_7720194', defaultKills: 0 },
    ],
  },
  {
    squadId: 'sq-12',
    name: 'Danang Titans',
    tag: 'DNT',
    members: [
      { handle: 'DNT.QuocBao', fullName: 'Lý Quốc Bảo', uid: 'BR_8172631', defaultKills: 1 },
      { handle: 'DNT.Atlas', fullName: 'Trần Hữu Phước', uid: 'BR_8172632', defaultKills: 1 },
      { handle: 'DNT.Kronos', fullName: 'Huỳnh Tấn Phát', uid: 'BR_8172633', defaultKills: 1 },
      { handle: 'DNT.Hyper', fullName: 'Đặng Minh Tâm', uid: 'BR_8172634', defaultKills: 0 },
    ],
  },
  {
    squadId: 'sq-13',
    name: 'Saigon Wolves',
    tag: 'SGW',
    members: [
      { handle: 'SGW.VanQuan', fullName: 'Mai Văn Quân', uid: 'BR_9928171', defaultKills: 1 },
      { handle: 'SGW.Fang', fullName: 'Võ Thành Danh', uid: 'BR_9928172', defaultKills: 1 },
      { handle: 'SGW.Alpha', fullName: 'Nguyễn Bá Lộc', uid: 'BR_9928173', defaultKills: 0 },
      { handle: 'SGW.Howl', fullName: 'Lê Minh Khang', uid: 'BR_9928174', defaultKills: 0 },
    ],
  },
];

const ROLES: Array<BrPlayerContestant['roleInSquad']> = [
  'Đội trưởng',
  'Xạ thủ',
  'Đột kích',
  'Hỗ trợ',
];

function createInitial52Players(): BrPlayerContestant[] {
  const players: BrPlayerContestant[] = [];
  let seed = 1;
  for (const sq of SQUAD_DEFINITIONS) {
    sq.members.forEach((m, idx) => {
      players.push({
        id: `br-player-${seed}`,
        seedNumber: seed,
        playerName: m.fullName,
        gamerHandle: m.handle,
        uid: m.uid,
        squadId: sq.squadId,
        squadName: sq.name,
        squadTag: sq.tag,
        roleInSquad: ROLES[idx] || 'Đột kích',
        kills: m.defaultKills,
        isEliminated: false,
        finalRank: null,
        eliminatedAtOrder: null,
      });
      seed += 1;
    });
  }
  return players;
}

/**
 * Tạo ảnh chụp màn hình điện thoại (16:9 - 640x360) do Tuyển thủ (SOLO) hoặc Đội trưởng (SQUAD)
 * chụp kết quả cuối trận Battle Royale và gửi lên hệ thống để Operator đối chiếu.
 */
function buildBrResultScreenshotDataUri(params: {
  mode: BrCompetitionMode;
  tag: string;
  title: string;
  submitterHandle: string;
  rank: number | null;
  isAlive: boolean;
  totalKills: number;
  totalPoints: number;
  members?: Array<{ handle: string; kills: number; isAlive: boolean }>;
}): string {
  const {
    mode,
    tag,
    title,
    submitterHandle,
    rank,
    isAlive,
    totalKills,
    totalPoints,
    members,
  } = params;

  const isTop1 = rank === 1;
  const isTop2 = rank === 2;
  const isTop3 = rank === 3;

  const bannerColor = isTop1
    ? '#fde047'
    : isTop2
      ? '#38bdf8'
      : isTop3
        ? '#f59e0b'
        : isAlive
          ? '#10b981'
          : '#94a3b8';

  const accentColor = isTop1 ? '#f6c453' : '#00f2fe';

  const bannerHeadline = isTop1
    ? 'BOOYAH! • #1 SUPREME SURVIVAL CHAMPION'
    : rank
      ? `BẢNG KẾT QUẢ SINH TỒN • HẠNG #${rank} / ${mode === 'SOLO' ? '52' : '13'}`
      : 'LIVE TELEMETRY • ẢNH KẾT QUẢ NGƯỜI CHƠI GỬI LÊN';

  const safeTitle = title.replace(/&/g, 'and').replace(/</g, '').replace(/>/g, '');
  const safeSub = submitterHandle.replace(/&/g, 'and').replace(/</g, '').replace(/>/g, '');

  const memberRowsSvg =
    members && members.length > 0
      ? members
          .slice(0, 4)
          .map((m, idx) => {
            const y = 140 + idx * 38;
            const safeM = m.handle.replace(/&/g, 'and').replace(/</g, '').replace(/>/g, '');
            return `
              <rect x="20" y="${y}" width="310" height="32" rx="5" fill="#09152b" stroke="${
                idx === 0 ? accentColor : '#1e293b'
              }" stroke-opacity="0.6"/>
              <text x="32" y="${y + 20}" fill="${
                m.isAlive ? '#fef08a' : '#cbd5e1'
              }" font-family="monospace" font-size="12" font-weight="800">${
                idx === 0 ? '★ ' : '• '
              }${safeM}</text>
              <text x="316" y="${
                y + 20
              }" text-anchor="end" fill="#38bdf8" font-family="monospace" font-size="12" font-weight="900">${
                m.kills
              } KILLS</text>
            `;
          })
          .join('')
      : `
          <rect x="20" y="142" width="310" height="44" rx="6" fill="#09152b" stroke="${accentColor}" stroke-opacity="0.5"/>
          <text x="32" y="169" fill="#fef08a" font-family="monospace" font-size="13.5" font-weight="900">★ ${safeSub}</text>
          <text x="316" y="169" text-anchor="end" fill="#34d399" font-family="monospace" font-size="13" font-weight="900">${totalKills} KILLS</text>

          <rect x="20" y="196" width="310" height="40" rx="6" fill="#081326"/>
          <text x="32" y="221" fill="#cbd5e1" font-family="monospace" font-size="12" font-weight="700">Chế độ thi đấu: SOLO 52 TUYỂN THỦ</text>

          <rect x="20" y="244" width="310" height="40" rx="6" fill="#081326"/>
          <text x="32" y="269" fill="#38bdf8" font-family="monospace" font-size="12" font-weight="700">Trạng thái: ${
            isTop1
              ? 'VÔ ĐỊCH SINH TỒN (#1)'
              : rank
                ? `ĐÃ DỪNG CUỘC CHƠI (HẠNG #${rank})`
                : 'ĐANG SINH TỒN TRONG BO'
          }</text>
        `;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
    <defs>
      <linearGradient id="brbg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#061024"/>
        <stop offset="52%" stop-color="#0d1e3a"/>
        <stop offset="100%" stop-color="#030712"/>
      </linearGradient>
      <radialGradient id="brglow" cx="50%" cy="20%" r="65%">
        <stop offset="0%" stop-color="${bannerColor}" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#030712" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="640" height="360" fill="url(#brbg)"/>
    <rect width="640" height="360" fill="url(#brglow)"/>

    <rect x="16" y="12" width="608" height="38" rx="6" fill="#050b18" fill-opacity="0.9" stroke="${bannerColor}" stroke-width="1.5"/>
    <text x="28" y="36" fill="${bannerColor}" font-family="monospace" font-size="14" font-weight="900">${bannerHeadline}</text>
    <text x="612" y="35" text-anchor="end" fill="#e2e8f0" font-family="monospace" font-size="11.5" font-weight="800">MAP: BERMUDA PRO • 16:9 MOBILE</text>

    <rect x="16" y="62" width="608" height="58" rx="7" fill="#09152b" fill-opacity="0.92" stroke="${accentColor}" stroke-opacity="0.55"/>
    <text x="28" y="97" fill="#ffffff" font-family="monospace" font-size="19" font-weight="900">[${tag}] ${safeTitle}</text>
    <text x="610" y="98" text-anchor="end" fill="#fde047" font-family="monospace" font-size="21" font-weight="900">${
      rank ? `HẠNG #${rank}` : 'ALIVE'
    } • ${totalKills} KILLS</text>

    ${memberRowsSvg}

    <rect x="346" y="140" width="278" height="156" rx="7" fill="#071021" stroke="${bannerColor}" stroke-opacity="0.5"/>
    <text x="362" y="168" fill="${bannerColor}" font-family="monospace" font-size="12.5" font-weight="900">BẢNG TỔNG KẾT SINH TỒN</text>
    <text x="362" y="198" fill="#e2e8f0" font-family="monospace" font-size="12" font-weight="700">• Thứ Hạng Sinh Tồn: ${
      rank ? `#${rank}` : 'Đang thi đấu'
    }</text>
    <text x="362" y="224" fill="#38bdf8" font-family="monospace" font-size="12" font-weight="700">• Tổng Số Hạ Gục: ${totalKills} Kills</text>
    <text x="362" y="250" fill="#fde047" font-family="monospace" font-size="12.5" font-weight="900">• Tổng Điểm Cộng: ${totalPoints} Điểm</text>
    <text x="362" y="276" fill="#34d399" font-family="monospace" font-size="11.5" font-weight="700">• Người chơi gửi: ${safeSub}</text>

    <rect x="16" y="314" width="608" height="32" rx="5" fill="#030711" stroke="${bannerColor}" stroke-opacity="0.55"/>
    <text x="28" y="334" fill="#34d399" font-family="monospace" font-size="11" font-weight="900">📸 ẢNH CHỤP MÀN HÌNH DO NGƯỜI CHƠI GỬI LÊN HỆ THỐNG</text>
    <text x="612" y="334" text-anchor="end" fill="#94a3b8" font-family="monospace" font-size="10.5">TỈ LỆ 16:9 • ĐÃ ĐỒNG BỘ TỰ ĐỘNG</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const BR_SURVIVAL_STYLES = `
  .br-arena-root {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 16px;
    color: #f8fafc;
  }

  /* ==========================================================================
     1. TOP COMMAND HUD: CHUYỂN ĐỔI SOLO (52 TUYỂN THỦ) / ĐỘI (13 SQUADS • 52 NGƯỜI)
     - Dải thanh ngang phẳng (Frameless Hairline Bar), không đóng khung hộp
     - Nút bấm chuẩn Cyber Chamfered (vát góc nghiêng) đồng bộ phong cách Esports
     ========================================================================== */
  .br-top-command-hud {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding: 4px 0 12px 0;
    border-radius: 0;
    background: transparent;
    border: none;
    border-bottom: 1px solid rgba(148, 163, 184, 0.16);
    box-shadow: none;
  }

  .br-hud-left {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }

  .br-mode-switcher {
    display: inline-flex;
    background: transparent;
    border: none;
    padding: 0;
    border-radius: 0;
    gap: 6px;
  }

  .br-mode-btn {
    border: 1px solid rgba(148, 163, 184, 0.3);
    background: rgba(11, 18, 34, 0.85);
    color: #94a3b8;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 900;
    letter-spacing: 0.03em;
    padding: 7px 14px;
    border-radius: 7px;
    cursor: pointer;
    transition: all 0.18s ease;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    text-transform: uppercase;
    clip-path: polygon(7px 0, 100% 0, calc(100% - 7px) 100%, 0 100%);
  }

  .br-mode-btn:hover {
    color: #f8fafc;
    border-color: rgba(0, 242, 254, 0.55);
  }

  .br-mode-btn.active {
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.24), rgba(37, 99, 235, 0.28));
    color: #00f2fe;
    border: 1.5px solid rgba(0, 242, 254, 0.75);
    box-shadow: 0 0 16px rgba(0, 242, 254, 0.26);
  }

  .br-live-radar-strip {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .br-radar-pill {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    padding: 5px 11px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
  }

  .br-radar-pill.alive {
    background: rgba(16, 185, 129, 0.15);
    border: 1px solid rgba(16, 185, 129, 0.55);
    color: #34d399;
    box-shadow: 0 0 12px rgba(16, 185, 129, 0.18);
  }

  .br-radar-pill.eliminated {
    background: rgba(239, 68, 68, 0.14);
    border: 1px solid rgba(239, 68, 68, 0.45);
    color: #f87171;
  }

  .br-radar-pill.kills {
    background: rgba(246, 196, 83, 0.14);
    border: 1px solid rgba(246, 196, 83, 0.45);
    color: #fde047;
  }

  .br-hud-right {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .br-sim-btn {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    letter-spacing: 0.03em;
    padding: 6.5px 13px;
    border-radius: 7px;
    cursor: pointer;
    transition: all 0.16s ease;
    white-space: nowrap;
    text-transform: uppercase;
    border: 1px solid rgba(148, 163, 184, 0.35);
    background: rgba(15, 23, 42, 0.88);
    color: #e2e8f0;
    clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
  }

  .br-sim-btn:hover:not(:disabled) {
    border-color: #00f2fe;
    color: #ffffff;
    background: rgba(0, 242, 254, 0.16);
    transform: translateY(-1px);
  }

  /* ==========================================================================
     2. ĐÀI VINH DANH 3 TOP ĐẦU HIỂN THỊ SẴN (LIVE PROGRESSIVE PODIUM REVEAL)
     - Hiệu ứng phân bậc giảm dần y hệt bên Sơ Đồ Nhánh Đấu:
       + TOP 1 SUPREME (100% FX): Viền vàng Plasma nhấp nháy + Sunburst xoay + 2 vòng Halo + Huy hiệu 6 cánh
       + TOP 2 RUNNER-UP (50% FX): Viền Bạc Ánh Lam + 1 vòng Halo + Huy hiệu 4 cánh
       + TOP 3 HẠNG BA (20% FX): Viền Đồng trầm ấm + Huy hiệu 2 cánh tĩnh
     - Khi chưa lộ diện: hiển thị trạng thái "ĐANG TRANH ĐOẠT TRONG VÒNG BO"
     - Khi Operator tick bị loại tới vị trí thứ 3 -> Ô TOP 3 lập tức phát sáng hiện tên!
     - Khi Operator tick bị loại tới vị trí thứ 2 -> Ô TOP 2 & Ô TOP 1 đồng loạt lộ diện!
     ========================================================================== */
  @keyframes brHoloSweep {
    0% { transform: translateX(-140%) skewX(-25deg); }
    45%, 100% { transform: translateX(240%) skewX(-25deg); }
  }

  @keyframes brHaloSpin {
    0% { transform: translate(-50%, -50%) rotate(0deg); }
    100% { transform: translate(-50%, -50%) rotate(360deg); }
  }

  @keyframes brHaloSpinReverse {
    0% { transform: translate(-50%, -50%) rotate(360deg); }
    100% { transform: translate(-50%, -50%) rotate(0deg); }
  }

  @keyframes brRank1SupremePulse {
    0%, 100% {
      border-color: rgba(253, 224, 71, 0.95);
      box-shadow:
        0 20px 48px rgba(0, 0, 0, 0.9),
        0 0 38px rgba(246, 196, 83, 0.42),
        inset 0 0 24px rgba(246, 196, 83, 0.22);
    }
    50% {
      border-color: #ffffff;
      box-shadow:
        0 24px 58px rgba(0, 0, 0, 0.95),
        0 0 54px rgba(253, 224, 71, 0.72),
        inset 0 0 34px rgba(253, 224, 71, 0.34);
    }
  }

  @keyframes brRevealPop {
    0% {
      transform: scale(0.92);
      filter: brightness(1.8);
    }
    60% {
      transform: scale(1.02);
    }
    100% {
      transform: scale(1);
      filter: brightness(1);
    }
  }

  .br-podium-stage-board {
    position: relative;
    padding: 4px 0 14px;
    border-radius: 0;
    background: transparent;
    border: none;
    border-bottom: 1px solid rgba(246, 196, 83, 0.22);
    box-shadow: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
    overflow: visible;
  }

  .br-podium-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding-bottom: 4px;
    border-bottom: none;
  }

  .br-podium-title-group {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .br-podium-kicker {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 900;
    padding: 4px 10px;
    border-radius: 5px;
    background: linear-gradient(135deg, #f6c453 0%, #f59e0b 100%);
    color: #040812;
    letter-spacing: 0.08em;
    clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
  }

  .br-podium-title {
    font-size: 14.5px;
    font-weight: 900;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    background: linear-gradient(90deg, #ffffff 0%, #fde68a 55%, #f6c453 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .br-podium-progress-hint {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 800;
    color: #fde68a;
    padding: 4px 11px;
    border-radius: 8px;
    background: rgba(246, 196, 83, 0.14);
    border: 1px solid rgba(246, 196, 83, 0.42);
  }

  .br-podium-pillars-grid {
    display: grid;
    grid-template-columns: 0.96fr 1.28fr 0.92fr;
    gap: 16px;
    align-items: end;
  }

  @media (max-width: 900px) {
    .br-podium-pillars-grid {
      grid-template-columns: 1fr;
    }
  }

  .br-podium-card {
    position: relative;
    border-radius: 14px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: rgba(9, 15, 30, 0.92);
    border: 1px solid rgba(148, 163, 184, 0.25);
    transition: all 0.28s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .br-podium-card.is-revealed {
    animation: brRevealPop 0.45s cubic-bezier(0.16, 1, 0.3, 1);
  }

  /* Trạng thái CHỜ LỘ DIỆN (Khi chưa tick bị loại tới Top 3 / Top 2 / Top 1) */
  .br-podium-card.is-locked.rank-1 {
    border: 1.5px dashed rgba(253, 224, 71, 0.48);
    background: linear-gradient(180deg, rgba(28, 22, 8, 0.72) 0%, rgba(8, 13, 26, 0.92) 100%);
  }

  .br-podium-card.is-locked.rank-2 {
    border: 1.5px dashed rgba(56, 189, 248, 0.42);
    background: linear-gradient(180deg, rgba(12, 22, 40, 0.72) 0%, rgba(7, 12, 24, 0.92) 100%);
  }

  .br-podium-card.is-locked.rank-3 {
    border: 1.5px dashed rgba(217, 119, 6, 0.42);
    background: linear-gradient(180deg, rgba(24, 16, 10, 0.72) 0%, rgba(7, 11, 20, 0.92) 100%);
  }

  /* TIER 1 (100% FX): 👑 TOP 1 SUPREME KHI ĐÃ LỘ DIỆN */
  .br-podium-card.is-revealed.rank-1 {
    background:
      radial-gradient(circle at 50% 24%, rgba(253, 224, 71, 0.38), rgba(245, 158, 11, 0.14) 48%, transparent 72%),
      linear-gradient(180deg, rgba(42, 31, 8, 0.98) 0%, rgba(10, 15, 30, 0.99) 100%);
    border: 2px solid #fde047;
    animation: brRevealPop 0.45s cubic-bezier(0.16, 1, 0.3, 1), brRank1SupremePulse 3s ease-in-out infinite;
    z-index: 4;
  }

  .br-podium-card.is-revealed.rank-1::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 52%;
    background: linear-gradient(90deg, transparent 0%, rgba(253, 224, 71, 0.24) 50%, transparent 100%);
    pointer-events: none;
    animation: brHoloSweep 3.2s ease-in-out infinite;
  }

  /* TIER 2 (50% FX): 🥈 TOP 2 RUNNER-UP KHI ĐÃ LỘ DIỆN */
  .br-podium-card.is-revealed.rank-2 {
    background:
      radial-gradient(circle at 50% 15%, rgba(56, 189, 248, 0.2), transparent 62%),
      linear-gradient(180deg, rgba(12, 23, 42, 0.96) 0%, rgba(7, 12, 24, 0.99) 100%);
    border: 1.5px solid rgba(56, 189, 248, 0.65);
    box-shadow:
      0 12px 26px rgba(0, 0, 0, 0.65),
      0 0 18px rgba(56, 189, 248, 0.18);
  }

  .br-podium-card.is-revealed.rank-2::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 38%;
    background: linear-gradient(90deg, transparent 0%, rgba(125, 211, 252, 0.08) 50%, transparent 100%);
    pointer-events: none;
    animation: brHoloSweep 7.5s ease-in-out infinite;
  }

  /* TIER 3 (20% FX): 🥉 TOP 3 HẠNG BA KHI ĐÃ LỘ DIỆN */
  .br-podium-card.is-revealed.rank-3 {
    background:
      radial-gradient(circle at 50% 15%, rgba(217, 119, 6, 0.14), transparent 55%),
      linear-gradient(180deg, rgba(20, 15, 11, 0.94) 0%, rgba(7, 10, 18, 0.98) 100%);
    border: 1px solid rgba(217, 119, 6, 0.55);
    box-shadow: 0 8px 18px rgba(0, 0, 0, 0.52);
  }

  .br-podium-inner {
    position: relative;
    z-index: 2;
    padding: 13px 15px 11px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 8px;
  }

  .br-podium-card.rank-1 .br-podium-inner {
    padding: 18px 18px 14px;
    gap: 10px;
  }

  .br-podium-top-row {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .br-rank-badge {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    letter-spacing: 0.05em;
    padding: 3px 9px;
    border-radius: 5px;
    text-transform: uppercase;
    clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
  }

  .br-rank-badge.gold {
    background: linear-gradient(135deg, #fef08a 0%, #f6c453 45%, #d97706 100%);
    color: #040812;
    box-shadow: 0 0 12px rgba(246, 196, 83, 0.45);
  }

  .br-rank-badge.silver {
    background: linear-gradient(135deg, #e2e8f0 0%, #38bdf8 100%);
    color: #040812;
  }

  .br-rank-badge.bronze {
    background: linear-gradient(135deg, #fcd34d 0%, #b45309 100%);
    color: #040812;
  }

  .br-prize-chip {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 900;
    padding: 2px 8px;
    border-radius: 5px;
    background: rgba(4, 8, 18, 0.85);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: #fde047;
  }

  .br-crest-stage {
    position: relative;
    width: 74px;
    height: 54px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .br-podium-card.rank-1 .br-crest-stage {
    width: 118px;
    height: 76px;
  }

  .br-halo-outer {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 92px;
    height: 92px;
    border-radius: 50%;
    border: 1.5px dashed rgba(253, 224, 71, 0.65);
    animation: brHaloSpinReverse 12s linear infinite;
    pointer-events: none;
  }

  .br-halo-inner {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 72px;
    height: 72px;
    border-radius: 50%;
    border: 1.5px dotted rgba(246, 196, 83, 0.85);
    animation: brHaloSpin 8s linear infinite;
    pointer-events: none;
  }

  .br-podium-card.rank-2 .br-halo-inner {
    width: 58px;
    height: 58px;
    border-color: rgba(56, 189, 248, 0.45);
    animation-duration: 18s;
  }

  .br-podium-name-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    min-width: 0;
  }

  .br-podium-tag {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 900;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(246, 196, 83, 0.16);
    border: 1px solid rgba(246, 196, 83, 0.48);
    color: #fde047;
    flex-shrink: 0;
  }

  .br-podium-winner-name {
    font-size: 14.5px;
    font-weight: 900;
    color: #f8fafc;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .br-podium-card.rank-1 .br-podium-winner-name {
    font-size: 17.5px;
    background: linear-gradient(180deg, #ffffff 0%, #fef08a 55%, #f6c453 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .br-podium-locked-placeholder {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 800;
    color: #94a3b8;
    padding: 6px 12px;
    border-radius: 8px;
    background: rgba(15, 23, 42, 0.78);
    border: 1px dashed rgba(148, 163, 184, 0.32);
  }

  .br-podium-telemetry-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .br-podium-stat-pill {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 800;
    padding: 2.5px 8px;
    border-radius: 5px;
    background: rgba(4, 9, 20, 0.85);
    border: 1px solid rgba(148, 163, 184, 0.25);
    color: #cbd5e1;
  }

  .br-podium-stat-pill.gold {
    border-color: rgba(246, 196, 83, 0.55);
    color: #fde047;
    background: rgba(246, 196, 83, 0.14);
  }

  .br-podium-step-base {
    width: 100%;
    padding: 5px 12px;
    font-family: var(--font-mono);
    font-size: 9px;
    font-weight: 900;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    display: flex;
    align-items: center;
    justify-content: space-between;
    box-sizing: border-box;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(4, 8, 18, 0.88);
    color: #94a3b8;
  }

  .br-podium-card.is-revealed.rank-1 .br-podium-step-base {
    background: linear-gradient(90deg, rgba(246, 196, 83, 0.28), rgba(245, 158, 11, 0.14));
    color: #fef08a;
    border-top-color: rgba(253, 224, 71, 0.45);
  }

  /* ==========================================================================
     3. DANH SÁCH 52 TUYỂN THỦ (SOLO) & 13 SQUADS × 4 NGƯỜI (ĐỘI)
     - Tự động sắp xếp lại ngay khi Operator tick [💀 BỊ LOẠI]:
       + Các ô đạt bậc TOP 1 / TOP 2 / TOP 3 giữ ở đầu danh sách với hiệu ứng Vàng / Bạc / Đồng
       + Các ô ĐANG SỐNG SÓT nằm phía trên, sáng rõ
       + Các ô ĐÃ BỊ LOẠI tự động thụt xuống dưới danh sách và LÀM MẤT MÀU (grayscale + mờ)
     ========================================================================== */
  .br-roster-filter-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding: 8px 0 10px 0;
    border-radius: 0;
    background: transparent;
    border: none;
    border-bottom: 1px solid rgba(148, 163, 184, 0.16);
  }

  .br-search-input {
    background: rgba(6, 11, 24, 0.92);
    border: 1px solid rgba(0, 242, 254, 0.35);
    border-radius: 7px;
    padding: 7px 13px;
    color: #f8fafc;
    font-size: 12px;
    min-width: 280px;
    outline: none;
    clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
  }

  .br-search-input:focus {
    border-color: #00f2fe;
    box-shadow: 0 0 10px rgba(0, 242, 254, 0.22);
  }

  /* ==========================================================================
     NHÓM CHAT NHANH BATTLE ROYALE (52 TUYỂN THỦ + 1 NGƯỜI PHỤ TRÁCH = 53 NGƯỜI)
     ========================================================================== */
  .br-chat-toggle-btn {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    letter-spacing: 0.03em;
    padding: 6.5px 13px;
    border-radius: 7px;
    cursor: pointer;
    transition: all 0.16s ease;
    white-space: nowrap;
    text-transform: uppercase;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    border: 1.5px solid rgba(0, 242, 254, 0.55);
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.16), rgba(37, 99, 235, 0.2));
    color: #00f2fe;
    clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
  }

  .br-chat-toggle-btn:hover,
  .br-chat-toggle-btn.active {
    background: linear-gradient(135deg, rgba(0, 242, 254, 0.28), rgba(37, 99, 235, 0.34));
    border-color: #00f2fe;
    color: #ffffff;
    box-shadow: 0 0 16px rgba(0, 242, 254, 0.28);
  }

  .br-chat-online-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #10b981;
    box-shadow: 0 0 8px #10b981;
  }

  .br-quick-chat-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
    border-radius: 10px;
    background: linear-gradient(180deg, rgba(7, 13, 28, 0.92) 0%, rgba(4, 8, 18, 0.96) 100%);
    border: 1px solid rgba(0, 242, 254, 0.35);
    border-left: 3.5px solid #00f2fe;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
  }

  .br-chat-panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding-bottom: 8px;
    border-bottom: 1px solid rgba(148, 163, 184, 0.16);
  }

  .br-chat-roster-pills {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .br-chat-member-chip {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 800;
    padding: 2px 8px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .br-chat-member-chip.op {
    background: rgba(246, 196, 83, 0.16);
    border: 1px solid rgba(246, 196, 83, 0.45);
    color: #fde047;
  }

  .br-chat-member-chip.players {
    background: rgba(0, 242, 254, 0.12);
    border: 1px solid rgba(0, 242, 254, 0.35);
    color: #00f2fe;
  }

  .br-chat-member-chip.squads {
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(16, 185, 129, 0.4);
    color: #34d399;
  }

  .br-chat-feed {
    max-height: 175px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-right: 4px;
  }

  .br-chat-msg-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 10px;
    border-radius: 7px;
    font-size: 11.5px;
    line-height: 1.38;
  }

  .br-chat-msg-item.role-system {
    background: rgba(15, 23, 42, 0.78);
    border-left: 2.5px solid #38bdf8;
    color: #cbd5e1;
  }

  .br-chat-msg-item.role-operator {
    background: linear-gradient(90deg, rgba(246, 196, 83, 0.16), rgba(15, 23, 42, 0.88));
    border-left: 3px solid #fde047;
    color: #f8fafc;
  }

  .br-chat-msg-item.role-player {
    background: rgba(0, 242, 254, 0.08);
    border-left: 2.5px solid #00f2fe;
    color: #e2e8f0;
  }

  .br-chat-msg-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 800;
  }

  .br-chat-controls-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 6px;
    border-top: 1px solid rgba(148, 163, 184, 0.14);
  }

  .br-chat-presets {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .br-chat-preset-btn {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 800;
    padding: 4px 9px;
    border-radius: 5px;
    border: 1px solid rgba(0, 242, 254, 0.32);
    background: rgba(11, 19, 36, 0.9);
    color: #7dd3fc;
    cursor: pointer;
    transition: all 0.15s ease;
    clip-path: polygon(4px 0, 100% 0, calc(100% - 4px) 100%, 0 100%);
  }

  .br-chat-preset-btn:hover {
    background: rgba(0, 242, 254, 0.2);
    border-color: #00f2fe;
    color: #ffffff;
  }

  .br-chat-input-group {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 260px;
  }

  .br-chat-input {
    flex: 1;
    min-width: 0;
    background: rgba(4, 8, 18, 0.92);
    border: 1px solid rgba(0, 242, 254, 0.35);
    border-radius: 6px;
    padding: 6px 11px;
    color: #f8fafc;
    font-size: 11.5px;
    outline: none;
  }

  .br-chat-input:focus {
    border-color: #00f2fe;
    box-shadow: 0 0 10px rgba(0, 242, 254, 0.22);
  }

  .br-chat-send-btn {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 900;
    padding: 6px 13px;
    border-radius: 6px;
    border: 1px solid rgba(0, 242, 254, 0.75);
    background: linear-gradient(135deg, #00f2fe, #38bdf8);
    color: #040812;
    cursor: pointer;
    white-space: nowrap;
    clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%);
  }

  .br-section-divider {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 12px;
    border-radius: 8px;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 900;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .br-section-divider.alive-zone {
    background: linear-gradient(90deg, rgba(16, 185, 129, 0.16), rgba(0, 242, 254, 0.06), transparent);
    border-left: 3px solid #10b981;
    color: #34d399;
  }

  .br-section-divider.eliminated-zone {
    background: linear-gradient(90deg, rgba(100, 116, 139, 0.18), transparent);
    border-left: 3px solid #64748b;
    color: #94a3b8;
    margin-top: 6px;
  }

  /* LƯỚI SOLO 52 TUYỂN THỦ */
  .br-solo-52-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(265px, 1fr));
    gap: 10px;
  }

  .br-contestant-card {
    position: relative;
    border-radius: 10px;
    padding: 10px 12px;
    background: linear-gradient(165deg, rgba(13, 22, 42, 0.96) 0%, rgba(6, 11, 24, 0.99) 100%);
    border: 1px solid rgba(0, 242, 254, 0.28);
    border-left: 3.5px solid #00f2fe;
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5);
    display: flex;
    flex-direction: column;
    gap: 8px;
    transition:
      transform 0.2s cubic-bezier(0.16, 1, 0.3, 1),
      border-color 0.2s ease,
      box-shadow 0.2s ease,
      opacity 0.25s ease,
      filter 0.25s ease;
    overflow: hidden;
  }

  /* LỚP ẢNH CHỤP MÀN HÌNH 16:9 DO NGƯỜI CHƠI GỬI LÊN HỆ THỐNG LÀM NỀN CHO THẺ */
  .br-card-shot-bg {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
    background-repeat: no-repeat;
    opacity: 0.28;
    filter: saturate(1.1);
    transition: opacity 0.22s ease;
    pointer-events: none;
    z-index: 0;
  }

  .br-contestant-card:hover .br-card-shot-bg {
    opacity: 0.45;
  }

  .br-card-shot-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(4, 9, 20, 0.88) 0%,
      rgba(4, 9, 20, 0.58) 50%,
      rgba(4, 9, 20, 0.9) 100%
    );
    pointer-events: none;
    z-index: 1;
  }

  .br-card-foreground {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  /* Nút Kính Lúp 🔍 mở xem rõ ảnh chụp màn hình 16:9 do người chơi gửi lên hệ thống */
  .br-zoom-shot-btn {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    border: 1px solid rgba(0, 242, 254, 0.55);
    background: rgba(5, 11, 24, 0.9);
    color: #00f2fe;
    font-size: 13px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.6);
    transition: all 0.16s ease;
  }

  .br-zoom-shot-btn:hover {
    transform: scale(1.08);
    background: linear-gradient(135deg, #fde047, #f59e0b);
    border-color: #fef08a;
    color: #040812;
    box-shadow: 0 0 14px rgba(246, 196, 83, 0.65);
  }

  /* Lightbox 16:9 xem ảnh chụp màn hình do người chơi gửi lên hệ thống */
  .br-shot-lightbox-backdrop {
    position: fixed;
    inset: 0;
    z-index: 100020;
    background: rgba(2, 6, 15, 0.88);
    backdrop-filter: blur(10px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }

  .br-shot-lightbox-box {
    width: min(860px, 95vw);
    background: linear-gradient(180deg, rgba(11, 19, 38, 0.98) 0%, rgba(5, 9, 20, 0.99) 100%);
    border: 1.5px solid rgba(0, 242, 254, 0.55);
    border-radius: 14px;
    box-shadow:
      0 24px 64px rgba(0, 0, 0, 0.92),
      0 0 36px rgba(0, 242, 254, 0.22);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .br-shot-lightbox-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    background: rgba(5, 10, 22, 0.95);
    border-bottom: 1px solid rgba(148, 163, 184, 0.2);
  }

  .br-shot-lightbox-frame {
    width: 100%;
    aspect-ratio: 16 / 9;
    background: #030712;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  .br-shot-lightbox-frame img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  .br-contestant-card:hover {
    transform: translateY(-2px);
    border-color: #00f2fe;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.7), 0 0 14px rgba(0, 242, 254, 0.22);
  }

  /* HIỆU ỨNG Ô ĐẠT BẬC TOP 1 / TOP 2 / TOP 3 TRONG DANH SÁCH (TƯƠNG TỰ BÊN THI ĐẤU KIA) */
  .br-contestant-card.is-top-1 {
    background:
      radial-gradient(circle at 50% 0%, rgba(253, 224, 71, 0.35), transparent 70%),
      linear-gradient(165deg, rgba(42, 31, 8, 0.98) 0%, rgba(10, 15, 30, 0.99) 100%);
    border: 2px solid #fde047;
    border-left: 4px solid #fef08a;
    animation: brRank1SupremePulse 3s ease-in-out infinite;
    z-index: 3;
  }

  .br-contestant-card.is-top-1::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 48%;
    background: linear-gradient(90deg, transparent 0%, rgba(253, 224, 71, 0.22) 50%, transparent 100%);
    pointer-events: none;
    animation: brHoloSweep 3.2s ease-in-out infinite;
  }

  .br-contestant-card.is-top-2 {
    background:
      radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.22), transparent 68%),
      linear-gradient(165deg, rgba(14, 27, 50, 0.97) 0%, rgba(7, 13, 26, 0.99) 100%);
    border: 1.5px solid rgba(56, 189, 248, 0.75);
    border-left: 4px solid #38bdf8;
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.65), 0 0 16px rgba(56, 189, 248, 0.22);
  }

  .br-contestant-card.is-top-3 {
    background:
      radial-gradient(circle at 50% 0%, rgba(217, 119, 6, 0.18), transparent 65%),
      linear-gradient(165deg, rgba(24, 17, 11, 0.96) 0%, rgba(8, 11, 20, 0.99) 100%);
    border: 1.5px solid rgba(217, 119, 6, 0.65);
    border-left: 4px solid #f59e0b;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
  }

  /* HIỆU ỨNG BỊ LOẠI (HẠNG #4..#52): THỤT XUỐNG DƯỚI & LÀM MẤT MÀU */
  .br-contestant-card.is-eliminated-out {
    filter: grayscale(0.92) saturate(0.15);
    opacity: 0.46;
    background: rgba(6, 10, 18, 0.78);
    border-color: rgba(100, 116, 139, 0.2);
    border-left: 3px solid rgba(100, 116, 139, 0.45);
    box-shadow: none;
  }

  .br-contestant-card.is-eliminated-out:hover {
    opacity: 0.75;
    filter: grayscale(0.5);
    border-color: rgba(148, 163, 184, 0.4);
  }

  .br-card-row-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .br-card-id-group {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .br-seed-pill {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(15, 23, 42, 0.9);
    border: 1px solid rgba(148, 163, 184, 0.28);
    color: #94a3b8;
    flex-shrink: 0;
  }

  .br-tag-chip {
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 900;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(0, 242, 254, 0.12);
    border: 1px solid rgba(0, 242, 254, 0.35);
    color: #00f2fe;
    flex-shrink: 0;
  }

  .br-card-row-mid {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .br-player-ident {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .br-player-handle {
    font-size: 13px;
    font-weight: 900;
    color: #f8fafc;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .br-contestant-card.is-top-1 .br-player-handle {
    color: #fef08a;
  }

  .br-player-sub {
    font-size: 10.5px;
    color: #94a3b8;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .br-card-row-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 6px;
    border-top: 1px solid rgba(148, 163, 184, 0.12);
  }

  .br-kills-stepper {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: rgba(4, 8, 18, 0.88);
    border: 1px solid rgba(148, 163, 184, 0.24);
    border-radius: 6px;
    padding: 2px 5px;
  }

  .br-kill-step-btn {
    border: none;
    background: rgba(30, 41, 59, 0.8);
    color: #cbd5e1;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 900;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }

  .br-kill-step-btn:hover:not(:disabled) {
    background: rgba(0, 242, 254, 0.25);
    color: #ffffff;
  }

  .br-kill-readout {
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 800;
    color: #fde047;
    min-width: 48px;
    text-align: center;
  }

  /* Nút Tick Bị Loại (Operator Elimination Checkbox Button) */
  .br-tick-eliminate-btn {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 900;
    padding: 4.5px 9px;
    border-radius: 6px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: all 0.15s ease;
    white-space: nowrap;
  }

  .br-tick-eliminate-btn.alive-tick {
    background: rgba(239, 68, 68, 0.15);
    border: 1px solid rgba(239, 68, 68, 0.5);
    color: #fca5a5;
  }

  .br-tick-eliminate-btn.alive-tick:hover {
    background: linear-gradient(135deg, #ef4444, #b91c1c);
    border-color: #fca5a5;
    color: #ffffff;
    box-shadow: 0 0 12px rgba(239, 68, 68, 0.5);
  }

  .br-tick-eliminate-btn.undo-tick {
    background: rgba(30, 41, 59, 0.85);
    border: 1px solid rgba(148, 163, 184, 0.35);
    color: #cbd5e1;
  }

  .br-tick-eliminate-btn.undo-tick:hover {
    border-color: #00f2fe;
    color: #00f2fe;
  }

  /* LƯỚI SQUAD (13 ĐỘI × 4 TUYỂN THỦ = 52 TUYỂN THỦ) */
  .br-squad-13-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
    gap: 12px;
  }

  .br-squad-members-mini-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    padding-top: 2px;
  }

  .br-mini-member-pill {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 4px 8px;
    border-radius: 6px;
    background: rgba(6, 11, 22, 0.85);
    border: 1px solid rgba(148, 163, 184, 0.2);
    font-size: 11px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .br-mini-member-pill:hover {
    border-color: rgba(239, 68, 68, 0.55);
  }

  .br-mini-member-pill.member-dead {
    filter: grayscale(0.95);
    opacity: 0.42;
    text-decoration: line-through;
    border-color: rgba(100, 116, 139, 0.18);
  }

  .br-action-dock {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 12px;
    padding: 12px 0 4px;
    border-radius: 0;
    background: transparent;
    border: none;
    border-top: 1px solid rgba(148, 163, 184, 0.16);
  }

  .br-finalize-hud-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-family: var(--font-mono);
    font-size: 11.5px;
    font-weight: 900;
    letter-spacing: 0.04em;
    padding: 9px 18px;
    border-radius: 8px;
    border: 1.5px solid rgba(253, 224, 71, 0.85);
    background: linear-gradient(135deg, #fde047 0%, #f59e0b 55%, #10b981 100%);
    color: #040812;
    cursor: pointer;
    text-transform: uppercase;
    box-shadow: 0 0 18px rgba(246, 196, 83, 0.35);
    clip-path: polygon(7px 0, 100% 0, calc(100% - 7px) 100%, 0 100%);
    transition: all 0.18s ease;
  }

  .br-finalize-hud-btn:hover:not(:disabled) {
    transform: translateY(-1.5px);
    box-shadow: 0 0 26px rgba(246, 196, 83, 0.65);
  }
`;

interface BrPeekingScreenshot {
  title: string;
  subtitle: string;
  imageUrl: string;
}

export function BrPlacementEditor() {
  const { showToast } = useToast();
  const [mode, setMode] = useState<BrCompetitionMode>('SOLO');
  const [players, setPlayers] = useState<BrPlayerContestant[]>(() => createInitial52Players());
  const [squadEliminationMap, setSquadEliminationMap] = useState<
    Record<string, { finalRank: number; order: number; timestamp: string }>
  >({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lifecycleState, setLifecycleState] = useState<'DRAFT' | 'PROVISIONAL' | 'FINAL'>('DRAFT');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [peekingScreenshot, setPeekingScreenshot] = useState<BrPeekingScreenshot | null>(null);
  const [isMounted, setIsMounted] = useState<boolean>(false);

  // Nhóm Chat Nhanh Battle Royale (52 Tuyển Thủ + 1 Người phụ trách = 53 Thành viên)
  const [showBrChat, setShowBrChat] = useState<boolean>(true);
  const [brChatInput, setBrChatInput] = useState<string>('');
  const [brChatMessages, setBrChatMessages] = useState<
    Array<{
      id: string;
      sender: string;
      role: 'SYSTEM' | 'OPERATOR' | 'PLAYER';
      time: string;
      text: string;
    }>
  >([
    {
      id: 'br-msg-1',
      sender: 'HỆ THỐNG GIẢI ĐẤU',
      role: 'SYSTEM',
      time: '19:45',
      text: 'Đã tự động khởi tạo nhóm chat nhanh Phòng Đấu #BR-01 gồm đủ 52 tuyển thủ (13 Squads) và Người phụ trách (53/53 thành viên).',
    },
    {
      id: 'br-msg-2',
      sender: 'Hoàng Nam (Người phụ trách)',
      role: 'OPERATOR',
      time: '19:47',
      text: '🔑 Phòng Lobby #BR-01: ID 8829104 • Pass: SURVIVAL52. Mời 52 tuyển thủ vào đúng vị trí slot trước 19:55. Khi kết thúc hoặc dừng cuộc chơi, các bạn chụp màn hình kết quả gửi lên hệ thống để đối chiếu.',
    },
    {
      id: 'br-msg-3',
      sender: 'DSC.DatVua ([DSC] Dragon Slayer Club)',
      role: 'PLAYER',
      time: '19:49',
      text: 'Team Dragon Slayer Club (4/4 tuyển thủ) đã vào đủ phòng và kiểm tra ping ổn định rồi ạ!',
    },
    {
      id: 'br-msg-4',
      sender: 'SFA.VinhPro ([SFA] Saigon Flash Academy)',
      role: 'PLAYER',
      time: '19:50',
      text: 'Saigon Flash Academy đã sẵn sàng trong Lobby! Đã bật chế độ tự động chụp màn hình kết quả cuối trận.',
    },
  ]);

  const handleSendBrChatMessage = (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed) return;
    const nowStr = new Date().toTimeString().slice(0, 5);
    setBrChatMessages((prev) => [
      ...prev,
      {
        id: `br-msg-${Date.now()}`,
        sender: 'Hoàng Nam (Người phụ trách)',
        role: 'OPERATOR',
        time: nowStr,
        text: trimmed,
      },
    ]);
    setBrChatInput('');
  };

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const nowTimeStr = () => {
    const d = new Date();
    return d.toTimeString().slice(0, 8);
  };

  // ============================================================================
  // 1. LOGIC CHẾ ĐỘ SOLO (52 TUYỂN THỦ ĐỘC LẬP)
  // ============================================================================
  const soloAlivePlayers = useMemo(
    () => players.filter((p) => !p.isEliminated),
    [players]
  );
  const soloEliminatedPlayers = useMemo(
    () => players.filter((p) => p.isEliminated),
    [players]
  );

  // Khi chỉ còn đúng 1 tuyển thủ sống sót (51 người đã bị loại #52..#2) -> người cuối cùng chính thức đạt TOP 1!
  const soloTop1Player = useMemo(() => {
    if (soloAlivePlayers.length === 1 && soloEliminatedPlayers.length === 51) {
      return soloAlivePlayers[0];
    }
    return players.find((p) => p.finalRank === 1) || null;
  }, [players, soloAlivePlayers, soloEliminatedPlayers]);

  const soloTop2Player = useMemo(
    () => players.find((p) => p.finalRank === 2) || null,
    [players]
  );

  const soloTop3Player = useMemo(
    () => players.find((p) => p.finalRank === 3) || null,
    [players]
  );

  // Tick loại 1 tuyển thủ trong chế độ SOLO (52 tuyển thủ)
  const handleTickSoloEliminate = (playerId: string) => {
    if (lifecycleState === 'FINAL') return;
    const target = players.find((p) => p.id === playerId);
    if (!target) return;

    // Nếu chưa bị loại -> Tick BỊ LOẠI
    if (!target.isEliminated) {
      const currentAlive = players.filter((p) => !p.isEliminated);
      if (currentAlive.length <= 1) {
        showToast({
          type: 'info',
          title: '👑 Đã xác định Nhà Vô Địch Sinh Tồn!',
          message: `${target.gamerHandle} là người sống sót cuối cùng (TOP 1 SUPREME)!`,
        });
        return;
      }

      const assignedRank = currentAlive.length; // Ví dụ: người đầu tiên bị loại nhận Hạng #52; còn 3 người bị loại nhận Hạng #3 (TOP 3)
      const nextOrder = players.filter((p) => p.isEliminated).length + 1;
      const ts = nowTimeStr();

      setPlayers((prev) => {
        const updated = prev.map((p) =>
          p.id === playerId
            ? {
                ...p,
                isEliminated: true,
                finalRank: assignedRank,
                eliminatedAtOrder: nextOrder,
                eliminatedTimestamp: ts,
              }
            : p
        );

        // Nếu vừa tick loại vị trí Hạng #2 (chỉ còn 1 người sống sót cuối cùng) -> Tự động phong vương Hạng #1 cho người cuối cùng!
        if (assignedRank === 2) {
          const lastSurvivor = updated.find((p) => !p.isEliminated);
          if (lastSurvivor) {
            return updated.map((p) =>
              p.id === lastSurvivor.id
                ? { ...p, finalRank: 1 }
                : p
            );
          }
        }
        return updated;
      });

      if (assignedRank === 3) {
        showToast({
          type: 'success',
          title: `🥉 LỘ DIỆN TOP 3 HẠNG BA: [${target.squadTag}] ${target.gamerHandle}!`,
          message: `Đài Vinh Danh TOP 3 đã mở khóa! Chỉ còn 2 tuyển thủ cuối cùng tranh ngôi Vô Địch!`,
        });
      } else if (assignedRank === 2) {
        const survivor = currentAlive.find((p) => p.id !== playerId);
        showToast({
          type: 'success',
          title: `👑 BOOYAH! [${survivor?.squadTag}] ${survivor?.gamerHandle} ĐĂNG QUANG TOP 1!`,
          message: `Á Quân (TOP 2): ${target.gamerHandle} • Quán Quân (TOP 1): ${survivor?.gamerHandle}!`,
        });
      } else {
        showToast({
          type: 'info',
          title: `💀 Đã loại ${target.gamerHandle} (Hạng #${assignedRank}/52)`,
          message: `Tuyển thủ đã được chuyển xuống nhóm Đã Bị Loại phía dưới. Còn ${assignedRank - 1} người sống sót.`,
        });
      }
    } else {
      // Hoàn tác (Hồi sinh tuyển thủ vừa tick nhầm)
      setPlayers((prev) =>
        prev.map((p) => {
          if (p.id === playerId) {
            return {
              ...p,
              isEliminated: false,
              finalRank: null,
              eliminatedAtOrder: null,
              eliminatedTimestamp: undefined,
            };
          }
          // Nếu mở lại khi đã có Top 1 thì xóa cờ finalRank=1 tạm thời của người sống sót cuối
          if (!p.isEliminated && p.finalRank === 1) {
            return { ...p, finalRank: null };
          }
          return p;
        })
      );
    }
  };

  // ============================================================================
  // 2. LOGIC CHẾ ĐỘ ĐỘI / SQUAD (13 ĐỘI × 4 TUYỂN THỦ = 52 TUYỂN THỦ)
  // ============================================================================
  const squadGroups: BrSquadGroup[] = useMemo(() => {
    return SQUAD_DEFINITIONS.map((sqDef, idx) => {
      const members = players.filter((p) => p.squadId === sqDef.squadId);
      const totalKills = members.reduce((acc, m) => acc + m.kills, 0);
      const aliveMemberCount = members.filter((m) => !m.isEliminated).length;
      const elimInfo = squadEliminationMap[sqDef.squadId];
      const isEliminated = Boolean(elimInfo) || aliveMemberCount === 0;

      return {
        squadId: sqDef.squadId,
        squadNumber: idx + 1,
        squadName: sqDef.name,
        squadTag: sqDef.tag,
        captainName: sqDef.members[0]?.fullName || '',
        captainUid: sqDef.members[0]?.uid || '',
        members,
        totalKills,
        aliveMemberCount,
        isEliminated,
        finalRank: elimInfo ? elimInfo.finalRank : null,
        eliminatedAtOrder: elimInfo ? elimInfo.order : null,
        eliminatedTimestamp: elimInfo?.timestamp,
        evidenceHash: `9f8a${idx + 10}c4e21b`,
      };
    });
  }, [players, squadEliminationMap]);

  const aliveSquads = useMemo(
    () => squadGroups.filter((sq) => !sq.isEliminated),
    [squadGroups]
  );
  const eliminatedSquads = useMemo(
    () => squadGroups.filter((sq) => sq.isEliminated),
    [squadGroups]
  );

  const squadTop1 = useMemo(() => {
    if (aliveSquads.length === 1 && eliminatedSquads.length === 12) {
      return aliveSquads[0];
    }
    return squadGroups.find((sq) => sq.finalRank === 1) || null;
  }, [squadGroups, aliveSquads, eliminatedSquads]);

  const squadTop2 = useMemo(
    () => squadGroups.find((sq) => sq.finalRank === 2) || null,
    [squadGroups]
  );

  const squadTop3 = useMemo(
    () => squadGroups.find((sq) => sq.finalRank === 3) || null,
    [squadGroups]
  );

  // Tick loại cả Đội (Squad Wipe) hoặc khôi phục Đội trong chế độ SQUAD
  const handleTickSquadEliminate = (squadId: string) => {
    if (lifecycleState === 'FINAL') return;
    const targetSquad = squadGroups.find((sq) => sq.squadId === squadId);
    if (!targetSquad) return;

    if (!targetSquad.isEliminated) {
      const currentAliveSquads = squadGroups.filter((sq) => !sq.isEliminated);
      if (currentAliveSquads.length <= 1) {
        showToast({
          type: 'info',
          title: '👑 Đã xác định Đội Vô Địch Sinh Tồn!',
          message: `[${targetSquad.squadTag}] ${targetSquad.squadName} là Squad sống sót cuối cùng (TOP 1)!`,
        });
        return;
      }

      const assignedRank = currentAliveSquads.length; // 13 -> 2
      const nextOrder = Object.keys(squadEliminationMap).length + 1;
      const ts = nowTimeStr();

      setSquadEliminationMap((prev) => {
        const nextMap = {
          ...prev,
          [squadId]: { finalRank: assignedRank, order: nextOrder, timestamp: ts },
        };
        if (assignedRank === 2) {
          const lastAlive = currentAliveSquads.find((sq) => sq.squadId !== squadId);
          if (lastAlive) {
            nextMap[lastAlive.squadId] = {
              finalRank: 1,
              order: nextOrder + 1,
              timestamp: ts,
            };
          }
        }
        return nextMap;
      });

      // Đánh dấu 4 thành viên của đội đó đã bị hạ gục
      setPlayers((prev) =>
        prev.map((p) => (p.squadId === squadId ? { ...p, isEliminated: true } : p))
      );

      if (assignedRank === 3) {
        showToast({
          type: 'success',
          title: `🥉 LỘ DIỆN ĐỘI TOP 3 HẠNG BA: [${targetSquad.squadTag}] ${targetSquad.squadName}!`,
          message: `Ô Bậc TOP 3 trên Đài Vinh Danh đã hiện tên! Còn 2 Đội cuối cùng tranh Ngôi Vương!`,
        });
      } else if (assignedRank === 2) {
        const winnerSq = currentAliveSquads.find((sq) => sq.squadId !== squadId);
        showToast({
          type: 'success',
          title: `👑 BOOYAH! [${winnerSq?.squadTag}] ${winnerSq?.squadName} ĐĂNG QUANG TOP 1!`,
          message: `Á Quân (TOP 2): ${targetSquad.squadName} • Quán Quân (TOP 1): ${winnerSq?.squadName}!`,
        });
      } else {
        showToast({
          type: 'info',
          title: `💀 Đội [${targetSquad.squadTag}] ${targetSquad.squadName} bị loại (Hạng #${assignedRank}/13)`,
          message: `Đội đã thụt xuống nhóm Đã Bị Loại và làm mất màu. Còn ${assignedRank - 1} đội sống sót.`,
        });
      }
    } else {
      // Hoàn tác (Hồi sinh Đội)
      setSquadEliminationMap((prev) => {
        const next = { ...prev };
        delete next[squadId];
        // Nếu trước đó đã tự động gán finalRank=1 cho đội cuối cùng thì mở khóa lại
        Object.keys(next).forEach((k) => {
          if (next[k]?.finalRank === 1) {
            delete next[k];
          }
        });
        return next;
      });
      setPlayers((prev) =>
        prev.map((p) => (p.squadId === squadId ? { ...p, isEliminated: false } : p))
      );
    }
  };

  // Tick hạ gục từng thành viên lẻ bên trong thẻ Đội (4 thành viên đều bị hạ = tự động loại cả Đội!)
  const handleToggleMemberInSquadMode = (player: BrPlayerContestant) => {
    if (lifecycleState === 'FINAL') return;
    const squad = squadGroups.find((sq) => sq.squadId === player.squadId);
    if (!squad) return;

    if (!player.isEliminated) {
      // Nếu đây là thành viên sống sót cuối cùng của Đội -> loại chính thức cả Đội!
      if (squad.aliveMemberCount <= 1 && !squad.isEliminated) {
        handleTickSquadEliminate(squad.squadId);
        return;
      }
      setPlayers((prev) =>
        prev.map((p) => (p.id === player.id ? { ...p, isEliminated: true } : p))
      );
    } else {
      // Hồi sinh thành viên
      if (squad.isEliminated) {
        handleTickSquadEliminate(squad.squadId);
      } else {
        setPlayers((prev) =>
          prev.map((p) => (p.id === player.id ? { ...p, isEliminated: false } : p))
        );
      }
    }
  };

  // Điều chỉnh số Kills của tuyển thủ
  const handleAdjustPlayerKills = (playerId: string, delta: number) => {
    if (lifecycleState === 'FINAL') return;
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === playerId ? { ...p, kills: Math.max(0, p.kills + delta) } : p
      )
    );
  };

  // ============================================================================
  // 3. CÔNG CỤ GIẢ LẬP NHANH CHO OPERATOR (TEST LỘ DIỆN TOP 3 -> TOP 2 -> TOP 1)
  // ============================================================================
  const handleSimulateToFinal4 = () => {
    const ts = nowTimeStr();
    if (mode === 'SOLO') {
      // Giữ lại 4 tuyển thủ đầu tiên (Hạt giống #1..#4) còn sống sót, loại 48 tuyển thủ (#52..#5)
      setPlayers((prev) =>
        prev.map((p, idx) => {
          if (idx < 4) {
            return {
              ...p,
              isEliminated: false,
              finalRank: null,
              eliminatedAtOrder: null,
              eliminatedTimestamp: undefined,
            };
          }
          const assignedRank = 52 - (idx - 4); // idx=4 -> Hạng 52 ... idx=51 -> Hạng 5
          return {
            ...p,
            isEliminated: true,
            finalRank: assignedRank,
            eliminatedAtOrder: idx - 3,
            eliminatedTimestamp: ts,
          };
        })
      );
      showToast({
        type: 'info',
        title: '⚡ Đã tua nhanh tới Vòng Bo Cuối (Còn 4 Tuyển Thủ Sống Sót)!',
        message:
          'Bây giờ bạn hãy tick loại lần lượt: người thứ 4 -> người thứ 3 (lộ diện TOP 3) -> người thứ 2 (lộ diện TOP 2 & TOP 1)!',
      });
    } else {
      // Chế độ SQUAD: Giữ lại 4 Đội đầu tiên còn sống, loại 9 Đội (#13..#5)
      const nextMap: Record<string, { finalRank: number; order: number; timestamp: string }> = {};
      SQUAD_DEFINITIONS.forEach((sq, idx) => {
        if (idx >= 4) {
          const assignedRank = 13 - (idx - 4); // idx=4 -> Hạng 13 ... idx=12 -> Hạng 5
          nextMap[sq.squadId] = {
            finalRank: assignedRank,
            order: idx - 3,
            timestamp: ts,
          };
        }
      });
      setSquadEliminationMap(nextMap);
      setPlayers((prev) =>
        prev.map((p) => {
          const sqIdx = SQUAD_DEFINITIONS.findIndex((s) => s.squadId === p.squadId);
          return {
            ...p,
            isEliminated: sqIdx >= 4,
          };
        })
      );
      showToast({
        type: 'info',
        title: '⚡ Đã tua nhanh tới Vòng Bo Cuối (Còn 4 Đội Sống Sót)!',
        message:
          'Bây giờ bạn hãy tick loại Đội thứ 4 -> Đội thứ 3 (Ô TOP 3 hiện tên) -> Đội thứ 2 (Ô TOP 2 & TOP 1 hiện tên)!',
      });
    }
  };

  const handleEliminateBatch5 = () => {
    const ts = nowTimeStr();
    if (mode === 'SOLO') {
      const alive = players.filter((p) => !p.isEliminated);
      if (alive.length <= 4) {
        handleSimulateToFinal4();
        return;
      }
      const countToElim = Math.min(5, alive.length - 4);
      const victims = alive.slice(-countToElim);
      let curAliveCount = alive.length;
      let curOrder = players.filter((p) => p.isEliminated).length;
      const victimMap = new Map<string, { rank: number; order: number }>();

      victims.forEach((v) => {
        curOrder += 1;
        victimMap.set(v.id, { rank: curAliveCount, order: curOrder });
        curAliveCount -= 1;
      });

      setPlayers((prev) =>
        prev.map((p) => {
          const hit = victimMap.get(p.id);
          if (!hit) return p;
          return {
            ...p,
            isEliminated: true,
            finalRank: hit.rank,
            eliminatedAtOrder: hit.order,
            eliminatedTimestamp: ts,
          };
        })
      );
    } else {
      const alive = squadGroups.filter((sq) => !sq.isEliminated);
      if (alive.length <= 4) return;
      const countToElim = Math.min(3, alive.length - 4);
      const victims = alive.slice(-countToElim);
      let curAliveCount = alive.length;
      let curOrder = Object.keys(squadEliminationMap).length;
      const nextMap = { ...squadEliminationMap };
      const victimIds = new Set<string>();

      victims.forEach((v) => {
        curOrder += 1;
        nextMap[v.squadId] = { finalRank: curAliveCount, order: curOrder, timestamp: ts };
        victimIds.add(v.squadId);
        curAliveCount -= 1;
      });

      setSquadEliminationMap(nextMap);
      setPlayers((prev) =>
        prev.map((p) => (victimIds.has(p.squadId) ? { ...p, isEliminated: true } : p))
      );
    }
  };

  const handleResetAllSurvival = () => {
    setPlayers(createInitial52Players());
    setSquadEliminationMap({});
    setLifecycleState('DRAFT');
    showToast({
      type: 'info',
      title: '↺ Đã khôi phục 52/52 Tuyển Thủ Sinh Tồn',
      message: 'Toàn bộ 52 tuyển thủ (13 Squads) đã trở lại trạng thái Đang Sống Sót (Alive).',
    });
  };

  // ============================================================================
  // 4. SẮP XẾP DANH SÁCH TỰ ĐỘNG (TOP 1-2-3 & ĐANG SỐNG Ở TRÊN -> ĐÃ BỊ LOẠI THỤT XUỐNG DƯỚI)
  // ============================================================================
  const sortedSoloList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? players.filter(
          (p) =>
            p.gamerHandle.toLowerCase().includes(q) ||
            p.playerName.toLowerCase().includes(q) ||
            p.squadTag.toLowerCase().includes(q) ||
            p.squadName.toLowerCase().includes(q)
        )
      : players;

    // Nhóm 1: Các tuyển thủ đạt TOP 1, TOP 2, TOP 3 (đã lộ diện) hoặc đang còn sống sót
    // Nhóm 2: Các tuyển thủ đã bị loại (Hạng #4 .. #52) thụt xuống dưới
    return [...filtered].sort((a, b) => {
      const aIsTop3 = a.finalRank !== null && a.finalRank <= 3;
      const bIsTop3 = b.finalRank !== null && b.finalRank <= 3;

      const aInBottomElim = a.isEliminated && !aIsTop3;
      const bInBottomElim = b.isEliminated && !bIsTop3;

      if (aInBottomElim !== bInBottomElim) {
        return aInBottomElim ? 1 : -1; // Đã bị loại (#4..#52) luôn thụt xuống dưới
      }

      // Nếu cả 2 ở nhóm trên (Đang sống hoặc đạt Top 1-2-3):
      if (!aInBottomElim && !bInBottomElim) {
        if (aIsTop3 && bIsTop3) {
          return (a.finalRank || 99) - (b.finalRank || 99); // Top 1 -> Top 2 -> Top 3
        }
        if (aIsTop3 !== bIsTop3) {
          return aIsTop3 ? -1 : 1; // Đạt Top 1-2-3 nổi lên đầu
        }
        // Cùng đang sống sót: xếp theo Kills giảm dần, rồi tới Hạt giống
        if (b.kills !== a.kills) return b.kills - a.kills;
        return a.seedNumber - b.seedNumber;
      }

      // Nếu cả 2 ở nhóm Đã Bị Loại (#4..#52): xếp theo thứ hạng tốt hơn ở trên (#4 -> #52)
      return (a.finalRank || 99) - (b.finalRank || 99);
    });
  }, [players, searchQuery]);

  const sortedSquadList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? squadGroups.filter(
          (sq) =>
            sq.squadName.toLowerCase().includes(q) ||
            sq.squadTag.toLowerCase().includes(q) ||
            sq.members.some(
              (m) =>
                m.gamerHandle.toLowerCase().includes(q) ||
                m.playerName.toLowerCase().includes(q)
            )
        )
      : squadGroups;

    return [...filtered].sort((a, b) => {
      const aIsTop3 = a.finalRank !== null && a.finalRank <= 3;
      const bIsTop3 = b.finalRank !== null && b.finalRank <= 3;

      const aInBottomElim = a.isEliminated && !aIsTop3;
      const bInBottomElim = b.isEliminated && !bIsTop3;

      if (aInBottomElim !== bInBottomElim) {
        return aInBottomElim ? 1 : -1; // Đội bị loại (#4..#13) thụt xuống dưới
      }

      if (!aInBottomElim && !bInBottomElim) {
        if (aIsTop3 && bIsTop3) {
          return (a.finalRank || 99) - (b.finalRank || 99);
        }
        if (aIsTop3 !== bIsTop3) {
          return aIsTop3 ? -1 : 1;
        }
        if (b.totalKills !== a.totalKills) return b.totalKills - a.totalKills;
        return a.squadNumber - b.squadNumber;
      }

      return (a.finalRank || 99) - (b.finalRank || 99);
    });
  }, [squadGroups, searchQuery]);

  // Thông tin Top 1 / Top 2 / Top 3 hiển thị trên Đài Vinh Danh theo chế độ hiện tại
  const activeTop1 = useMemo(() => {
    if (mode === 'SOLO') {
      if (!soloTop1Player) return null;
      return {
        tag: soloTop1Player.squadTag,
        name: soloTop1Player.gamerHandle,
        sub: `${soloTop1Player.playerName} • ${soloTop1Player.squadName}`,
        kills: soloTop1Player.kills,
        points: calculatePlacementPoints(1) + soloTop1Player.kills,
      };
    }
    if (!squadTop1) return null;
    return {
      tag: squadTop1.squadTag,
      name: squadTop1.squadName,
      sub: `Đội trưởng: ${squadTop1.captainName} (4 Tuyển thủ)`,
      kills: squadTop1.totalKills,
      points: calculatePlacementPoints(1) + squadTop1.totalKills,
    };
  }, [mode, soloTop1Player, squadTop1]);

  const activeTop2 = useMemo(() => {
    if (mode === 'SOLO') {
      if (!soloTop2Player) return null;
      return {
        tag: soloTop2Player.squadTag,
        name: soloTop2Player.gamerHandle,
        sub: `${soloTop2Player.playerName} • ${soloTop2Player.squadName}`,
        kills: soloTop2Player.kills,
        points: calculatePlacementPoints(2) + soloTop2Player.kills,
      };
    }
    if (!squadTop2) return null;
    return {
      tag: squadTop2.squadTag,
      name: squadTop2.squadName,
      sub: `Đội trưởng: ${squadTop2.captainName} (4 Tuyển thủ)`,
      kills: squadTop2.totalKills,
      points: calculatePlacementPoints(2) + squadTop2.totalKills,
    };
  }, [mode, soloTop2Player, squadTop2]);

  const activeTop3 = useMemo(() => {
    if (mode === 'SOLO') {
      if (!soloTop3Player) return null;
      return {
        tag: soloTop3Player.squadTag,
        name: soloTop3Player.gamerHandle,
        sub: `${soloTop3Player.playerName} • ${soloTop3Player.squadName}`,
        kills: soloTop3Player.kills,
        points: calculatePlacementPoints(3) + soloTop3Player.kills,
      };
    }
    if (!squadTop3) return null;
    return {
      tag: squadTop3.squadTag,
      name: squadTop3.squadName,
      sub: `Đội trưởng: ${squadTop3.captainName} (4 Tuyển thủ)`,
      kills: squadTop3.totalKills,
      points: calculatePlacementPoints(3) + squadTop3.totalKills,
    };
  }, [mode, soloTop3Player, squadTop3]);

  const totalKillsAll52 = useMemo(
    () => players.reduce((acc, p) => acc + p.kills, 0),
    [players]
  );

  const currentAliveCount = mode === 'SOLO' ? soloAlivePlayers.length : aliveSquads.length;
  const currentTotalCount = mode === 'SOLO' ? 52 : 13;
  const currentElimCount = currentTotalCount - currentAliveCount;

  return (
    <section className="ops-panel br-arena-root">
      <style>{BR_SURVIVAL_STYLES}</style>

      {/* =================================================================== */}
      {/* 1. TOP COMMAND HUD: CHUYỂN ĐỔI CHẾ ĐỘ & MỞ NHÓM CHAT 52 TUYỂN THỦ   */}
      {/* =================================================================== */}
      <div className="br-top-command-hud">
        <div className="br-hud-left">
          <div className="br-mode-switcher" role="tablist" aria-label="Chế độ thi đấu Battle Royale">
            <button
              type="button"
              className={`br-mode-btn ${mode === 'SOLO' ? 'active' : ''}`}
              onClick={() => setMode('SOLO')}
            >
              👤 SOLO SINH TỒN (52 TUYỂN THỦ)
            </button>
            <button
              type="button"
              className={`br-mode-btn ${mode === 'SQUAD' ? 'active' : ''}`}
              onClick={() => setMode('SQUAD')}
            >
              🛡️ ĐỘI / SQUAD (13 ĐỘI • 52 TUYỂN THỦ)
            </button>
          </div>
        </div>

        <div className="br-hud-right">
          <button
            type="button"
            className={`br-chat-toggle-btn ${showBrChat ? 'active' : ''}`}
            onClick={() => setShowBrChat((prev) => !prev)}
            title="Ẩn / Hiện nhóm chat nhanh của trận Battle Royale (52 tuyển thủ + Người phụ trách)"
          >
            <span className="br-chat-online-dot" />
            💬 NHÓM CHAT KÍN #BR-01 (52 TUYỂN THỦ + OPERATOR) {showBrChat ? '▲' : '▼'}
          </button>

          <HelpPopover
            align="right"
            title="Hướng Dẫn Điều Hành Giải Đấu Battle Royale"
            summary="Quản lý trực tiếp trạng thái sinh tồn của 52 Tuyển Thủ (SOLO) hoặc 13 Đội / 52 Tuyển Thủ (SQUAD) kèm nhóm chat 53 thành viên và ảnh chụp màn hình kết quả do người chơi gửi lên."
            bullets={[
              'Nhóm Chat Nhanh (52 Tuyển Thủ + Người phụ trách): Tự động khởi tạo cho phòng đấu #BR-01 để Operator gửi ID phòng, mật khẩu và nhắc 52 tuyển thủ gửi ảnh chụp màn hình kết quả.',
              'Tick Loại & Tự Động Sắp Xếp: Mỗi khi có tuyển thủ hoặc đội chính thức bị loại, bấm [☐ 💀 Tick Bị Loại] ➔ thẻ sẽ tự động thụt xuống nhóm Đã Bị Loại phía dưới và làm mất màu.',
              'Lộ Diện Đài Vinh Danh Top 3 ➔ Top 2 ➔ Top 1: Khi tick loại đến vị trí sống sót thứ 3 thì Ô Bậc TOP 3 lập tức sáng tên; tick vị trí thứ 2 thì Ô TOP 2 và Quán Quân TOP 1 đồng loạt lộ diện.',
              'Ảnh Chụp Màn Hình Người Chơi (16:9): Ảnh kết quả do người chơi gửi lên hệ thống được áp làm nền thẻ. Bấm nút kính lúp [🔍] trên thẻ để phóng to kiểm tra.',
              'Hệ Số Điểm Sinh Tồn: Top 1 = 15đ, Top 2 = 12đ, Top 3 = 10đ, Top 4 = 8đ, Top 5 = 6đ... Cộng thêm 1 Kill = 1 điểm.',
            ]}
          />
        </div>
      </div>

      {/* =================================================================== */}
      {/* 1B. NHÓM CHAT NHANH TRẬN BATTLE ROYALE (52 TUYỂN THỦ + OPERATOR)     */}
      {/* =================================================================== */}
      {showBrChat && (
        <div className="br-quick-chat-panel">
          <div className="br-chat-panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11.5px',
                  fontWeight: 900,
                  color: '#00f2fe',
                }}
              >
                💬 NHÓM CHAT NHANH PHÒNG ĐẤU #BR-01
              </span>
              <div className="br-chat-roster-pills">
                <span className="br-chat-member-chip op">👨‍⚖️ 1 Người phụ trách</span>
                <span className="br-chat-member-chip players">👥 52/52 Tuyển thủ Online</span>
                <span className="br-chat-member-chip squads">🛡️ 13 Đội (Squads)</span>
              </div>
            </div>

            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '10px',
                fontWeight: 800,
                color: '#34d399',
              }}
            >
              🟢 TỔNG 53 THÀNH VIÊN TRONG NHÓM
            </span>
          </div>

          <div className="br-chat-feed">
            {brChatMessages.map((msg) => {
              const roleClass =
                msg.role === 'OPERATOR'
                  ? 'role-operator'
                  : msg.role === 'PLAYER'
                    ? 'role-player'
                    : 'role-system';
              const senderColor =
                msg.role === 'OPERATOR'
                  ? '#fde047'
                  : msg.role === 'PLAYER'
                    ? '#00f2fe'
                    : '#38bdf8';

              return (
                <div key={msg.id} className={`br-chat-msg-item ${roleClass}`}>
                  <div className="br-chat-msg-top">
                    <span style={{ color: senderColor }}>{msg.sender}</span>
                    <span style={{ color: '#64748b' }}>{msg.time}</span>
                  </div>
                  <div>{msg.text}</div>
                </div>
              );
            })}
          </div>

          <div className="br-chat-controls-row">
            <div className="br-chat-presets">
              <button
                type="button"
                className="br-chat-preset-btn"
                onClick={() =>
                  handleSendBrChatMessage(
                    '🔑 ID Phòng #BR-01: 8829104 | Pass: SURVIVAL52 — Mời 52 tuyển thủ (13 Squads) vào đúng slot!'
                  )
                }
              >
                🔑 Gửi ID Phòng & Pass (52 người)
              </button>
              <button
                type="button"
                className="br-chat-preset-btn"
                onClick={() =>
                  handleSendBrChatMessage(
                    '📢 Phòng đấu #BR-01 sẽ khởi tranh sau 3 phút nữa. Đề nghị 52 tuyển thủ kiểm tra lại vị trí slot!'
                  )
                }
              >
                📢 Thông báo sắp khởi tranh
              </button>
              <button
                type="button"
                className="br-chat-preset-btn"
                onClick={() =>
                  handleSendBrChatMessage(
                    '📸 Nhắc 52 tuyển thủ / 13 Đội trưởng: Sau khi kết thúc trận đấu, vui lòng chụp màn hình kết quả và gửi lên hệ thống để đối chiếu thứ hạng & số Kills!'
                  )
                }
              >
                📸 Yêu cầu gửi ảnh chụp KQ
              </button>
            </div>

            <div className="br-chat-input-group">
              <input
                type="text"
                className="br-chat-input"
                placeholder="Gửi thông báo tới toàn bộ 52 tuyển thủ trong trận #BR-01..."
                value={brChatInput}
                onChange={(e) => setBrChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSendBrChatMessage(brChatInput);
                  }
                }}
              />
              <button
                type="button"
                className="br-chat-send-btn"
                onClick={() => handleSendBrChatMessage(brChatInput)}
              >
                GỬI ↵
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. ĐÀI VINH DANH 3 TOP ĐẦU HIỂN THỊ SẴN (LỘ DIỆN DẦN KHI TICK LOẠI) */}
      {/* =================================================================== */}
      <div className="br-podium-stage-board">
        <div className="br-podium-header">
          <div className="br-podium-title-group">
            <span className="br-podium-kicker">🔥 SURVIVAL HALL OF FAME</span>
            <span className="br-podium-title">
              ĐÀI VINH DANH SINH TỒN TOP 1 • TOP 2 • TOP 3 ({mode === 'SOLO' ? 'SOLO 52 TUYỂN THỦ' : '13 SQUADS • 52 TUYỂN THỦ'})
            </span>
          </div>

          <span className="br-podium-progress-hint">
            {activeTop1
              ? `👑 QUÁN QUÂN SINH TỒN: [${activeTop1.tag}] ${activeTop1.name}`
              : activeTop3
                ? `⚔️ ĐÃ LỘ DIỆN TOP 3 (${activeTop3.name}) • CÒN 2 TRANH NGÔI VƯƠNG`
                : `⏳ ĐANG SINH TỒN ${currentAliveCount}/${currentTotalCount}`}
          </span>
        </div>

        <div className="br-podium-pillars-grid">
          {/* 🥈 TOP 2: Á QUÂN SINH TỒN (50% FX - HIỆN TÊN KHI TICK LOẠI VỊ TRÍ THỨ 2) */}
          <div className={`br-podium-card rank-2 ${activeTop2 ? 'is-revealed' : 'is-locked'}`}>
            <div className="br-podium-inner">
              <div className="br-podium-top-row">
                <span className="br-rank-badge silver">🥈 TOP 2 • Á QUÂN</span>
                <span className="br-prize-chip" style={{ color: '#7dd3fc' }}>+200 V</span>
              </div>

              <div className="br-crest-stage" aria-hidden="true">
                {activeTop2 && <div className="br-halo-inner" />}
                <svg width="76" height="52" viewBox="0 0 96 64" fill="none">
                  <path d="M8 18 L32 25 L26 36 L11 27 Z" fill="rgba(56, 189, 248, 0.42)" stroke="#7dd3fc" strokeWidth="1.2" />
                  <path d="M88 18 L64 25 L70 36 L85 27 Z" fill="rgba(56, 189, 248, 0.42)" stroke="#7dd3fc" strokeWidth="1.2" />
                  <path d="M16 34 L34 33 L29 43 L18 42 Z" fill="rgba(148, 163, 184, 0.45)" />
                  <path d="M80 34 L62 33 L67 43 L78 42 Z" fill="rgba(148, 163, 184, 0.45)" />
                  <polygon points="48,8 62,18 57,46 48,55 39,46 34,18" fill="rgba(12, 23, 42, 0.96)" stroke="#7dd3fc" strokeWidth="1.8" />
                  <text x="48" y="38" textAnchor="middle" fill="#e2e8f0" fontSize="14" fontWeight="900" fontFamily="monospace">II</text>
                </svg>
              </div>

              {activeTop2 ? (
                <>
                  <div className="br-podium-name-row">
                    <span className="br-podium-tag" style={{ color: '#7dd3fc', borderColor: 'rgba(56,189,248,0.5)', background: 'rgba(56,189,248,0.14)' }}>
                      [{activeTop2.tag}]
                    </span>
                    <div className="br-podium-winner-name" title={activeTop2.name}>
                      {activeTop2.name}
                    </div>
                  </div>
                  <div className="br-podium-telemetry-row">
                    <span className="br-podium-stat-pill">⚔️ {activeTop2.kills} KILLS</span>
                    <span className="br-podium-stat-pill" style={{ color: '#7dd3fc' }}>
                      ★ {activeTop2.points} ĐIỂM
                    </span>
                  </div>
                </>
              ) : (
                <div className="br-podium-locked-placeholder">
                  {activeTop3
                    ? '⚔️ ĐANG GIAO TRANH CHUNG KẾT (1v1)'
                    : '🔒 CHỜ LỘ DIỆN Á QUÂN (#2)'}
                </div>
              )}
            </div>

            <div className="br-podium-step-base">
              <span>STAGE II • Á QUÂN SINH TỒN</span>
            </div>
          </div>

          {/* 👑 TOP 1: QUÁN QUÂN SINH TỒN (100% SUPREME FX - ĐĂNG QUANG KHI CÒN 1 SỐNG SÓT CUỐI CÙNG) */}
          <div className={`br-podium-card rank-1 ${activeTop1 ? 'is-revealed' : 'is-locked'}`}>
            <div className="br-podium-inner">
              <div className="br-podium-top-row">
                <span className="br-rank-badge gold">👑 TOP 1 • SUPREME SURVIVOR</span>
                <span className="br-prize-chip">+500 V</span>
              </div>

              <div className="br-crest-stage" aria-hidden="true">
                {activeTop1 && (
                  <>
                    <div className="br-halo-outer" />
                    <div className="br-halo-inner" />
                  </>
                )}
                <svg width="124" height="78" viewBox="0 0 132 84" fill="none">
                  <path d="M2 14 L44 28 L36 41 L8 25 Z" fill="#fef08a" opacity={activeTop1 ? 0.95 : 0.45} />
                  <path d="M130 14 L88 28 L96 41 L124 25 Z" fill="#fef08a" opacity={activeTop1 ? 0.95 : 0.45} />
                  <path d="M8 31 L42 38 L35 51 L12 43 Z" fill="rgba(246, 196, 83, 0.65)" stroke="#fde047" strokeWidth="1.5" />
                  <path d="M124 31 L90 38 L97 51 L120 43 Z" fill="rgba(246, 196, 83, 0.65)" stroke="#fde047" strokeWidth="1.5" />
                  <path d="M20 53 L44 47 L39 60 L22 61 Z" fill="#f59e0b" opacity="0.88" />
                  <path d="M112 53 L88 47 L93 60 L110 61 Z" fill="#f59e0b" opacity="0.88" />
                  <polygon points="66,4 88,19 81,62 66,76 51,62 44,19" fill="rgba(20, 15, 4, 0.98)" stroke="#fef08a" strokeWidth="2.6" />
                  <path d="M54 29 L60 35 L66 24 L72 35 L78 29 L74 44 L58 44 Z" fill="#fef08a" />
                  <rect x="59" y="47" width="14" height="4.5" rx="2" fill="#f59e0b" />
                </svg>
              </div>

              {activeTop1 ? (
                <>
                  <div className="br-podium-name-row">
                    <span className="br-podium-tag">[{activeTop1.tag}]</span>
                    <div className="br-podium-winner-name" title={activeTop1.name}>
                      {activeTop1.name}
                    </div>
                  </div>
                  <div className="br-podium-telemetry-row">
                    <span className="br-podium-stat-pill gold">
                      🔥 BOOYAH • {activeTop1.kills} KILLS
                    </span>
                    <span className="br-podium-stat-pill gold">
                      👑 TỔNG: {activeTop1.points} ĐIỂM
                    </span>
                  </div>
                </>
              ) : (
                <div className="br-podium-locked-placeholder" style={{ borderColor: 'rgba(253, 224, 71, 0.45)', color: '#fde68a' }}>
                  {activeTop3
                    ? '🔥 2 ĐỐI THỦ CUỐI ĐANG TRANH NGÔI VƯƠNG'
                    : `⏳ CÒN ${currentAliveCount} ĐỐI THỦ TRANH NGÔI VƯƠNG (#1)`}
                </div>
              )}
            </div>

            <div className="br-podium-step-base">
              <span>👑 STAGE I • SUPREME SURVIVAL CHAMPION</span>
            </div>
          </div>

          {/* 🥉 TOP 3: HẠNG BA SINH TỒN (20% FX - HIỆN TÊN NGAY KHI TICK LOẠI VỊ TRÍ THỨ 3) */}
          <div className={`br-podium-card rank-3 ${activeTop3 ? 'is-revealed' : 'is-locked'}`}>
            <div className="br-podium-inner">
              <div className="br-podium-top-row">
                <span className="br-rank-badge bronze">🥉 TOP 3 • HẠNG BA</span>
                <span className="br-prize-chip" style={{ color: '#fbbf24' }}>+100 V</span>
              </div>

              <div className="br-crest-stage" aria-hidden="true">
                <svg width="64" height="44" viewBox="0 0 82 58" fill="none">
                  <path d="M10 20 L26 25 L21 35 L11 30 Z" fill="rgba(217, 119, 6, 0.34)" stroke="#d97706" strokeWidth="1.2" />
                  <path d="M72 20 L56 25 L61 35 L71 30 Z" fill="rgba(217, 119, 6, 0.34)" stroke="#d97706" strokeWidth="1.2" />
                  <polygon points="41,9 53,18 49,42 41,49 33,42 29,18" fill="rgba(22, 14, 9, 0.96)" stroke="#d97706" strokeWidth="1.7" />
                  <text x="41" y="34" textAnchor="middle" fill="#fcd34d" fontSize="12.5" fontWeight="900" fontFamily="monospace">III</text>
                </svg>
              </div>

              {activeTop3 ? (
                <>
                  <div className="br-podium-name-row">
                    <span className="br-podium-tag" style={{ color: '#fbbf24', borderColor: 'rgba(217,119,6,0.55)', background: 'rgba(217,119,6,0.16)' }}>
                      [{activeTop3.tag}]
                    </span>
                    <div className="br-podium-winner-name" title={activeTop3.name}>
                      {activeTop3.name}
                    </div>
                  </div>
                  <div className="br-podium-telemetry-row">
                    <span className="br-podium-stat-pill">⚔️ {activeTop3.kills} KILLS</span>
                    <span className="br-podium-stat-pill" style={{ color: '#fbbf24' }}>
                      ★ {activeTop3.points} ĐIỂM
                    </span>
                  </div>
                </>
              ) : (
                <div className="br-podium-locked-placeholder">
                  🔒 CHỜ LỘ DIỆN HẠNG BA (#3)
                </div>
              )}
            </div>

            <div className="br-podium-step-base">
              <span>STAGE III • HẠNG BA SINH TỒN</span>
            </div>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 3. THANH THÔNG TIN SINH TỒN & LỌC TÌM KIẾM (NẰM DƯỚI ĐÀI VINH DANH & NGAY TRÊN DANH SÁCH TUYỂN THỦ) */}
      {/* =================================================================== */}
      <div className="br-roster-filter-bar">
        <div className="br-live-radar-strip">
          <span className="br-radar-pill alive">
            ● ĐANG SỐNG SÓT: {currentAliveCount} / {currentTotalCount}{' '}
            {mode === 'SOLO' ? 'TUYỂN THỦ' : 'ĐỘI'}
          </span>
          <span className="br-radar-pill eliminated">
            💀 ĐÃ BỊ LOẠI: {currentElimCount}
          </span>
          <span className="br-radar-pill kills">
            ⚔️ TỔNG KILLS (52 TUYỂN THỦ): {totalKillsAll52}
          </span>
        </div>

        <div className="br-hud-right">
          <input
            type="text"
            className="br-search-input"
            placeholder={
              mode === 'SOLO'
                ? '🔍 Tìm trong 52 tuyển thủ (Tên, In-game, TAG)...'
                : '🔍 Tìm trong 13 Đội / 52 tuyển thủ...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <button
            type="button"
            className="br-sim-btn"
            onClick={handleResetAllSurvival}
            title="Khôi phục toàn bộ 52 tuyển thủ về trạng thái sống sót ban đầu"
          >
            ↺ Đặt Lại 52/52
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 4A. DANH SÁCH CHẾ ĐỘ SOLO: ĐỦ 52 TUYỂN THỦ SINH TỒN                 */}
      {/* =================================================================== */}
      {mode === 'SOLO' && (
        <>
          <div className="br-section-divider alive-zone">
            <span>
              🔥 NHÓM ĐANG SINH TỒN & ĐẠT BẬC TOP ({soloAlivePlayers.length}/52 TUYỂN THỦ ĐANG SỐNG SÓT)
            </span>
            <span>XẾP THEO BẬC TOP 1-2-3 & HẠ GỤC (KILLS)</span>
          </div>

          <div className="br-solo-52-grid">
            {sortedSoloList
              .filter((p) => !p.isEliminated || (p.finalRank !== null && p.finalRank <= 3))
              .map((player) => {
                const isTop1 =
                  player.finalRank === 1 ||
                  (soloTop1Player && soloTop1Player.id === player.id);
                const isTop2 = player.finalRank === 2;
                const isTop3 = player.finalRank === 3;
                const effectiveRank = isTop1 ? 1 : player.finalRank;
                const totalPts =
                  calculatePlacementPoints(effectiveRank) + player.kills;
                const shotUrl = buildBrResultScreenshotDataUri({
                  mode: 'SOLO',
                  tag: player.squadTag,
                  title: player.gamerHandle,
                  submitterHandle: player.gamerHandle,
                  rank: effectiveRank,
                  isAlive: !player.isEliminated,
                  totalKills: player.kills,
                  totalPoints: totalPts,
                });

                return (
                  <div
                    key={player.id}
                    className={[
                      'br-contestant-card',
                      isTop1 ? 'is-top-1' : '',
                      isTop2 ? 'is-top-2' : '',
                      isTop3 ? 'is-top-3' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {/* Ảnh chụp màn hình 16:9 do tuyển thủ gửi lên hệ thống làm nền ô */}
                    <div
                      className="br-card-shot-bg"
                      style={{ backgroundImage: `url("${shotUrl}")` }}
                      aria-hidden="true"
                    />
                    <div className="br-card-shot-scrim" aria-hidden="true" />

                    <div className="br-card-foreground">
                      <div className="br-card-row-top">
                        <div className="br-card-id-group">
                          <span className="br-seed-pill">
                            #{player.seedNumber.toString().padStart(2, '0')}
                          </span>
                          <span className="br-tag-chip">[{player.squadTag}]</span>
                        </div>

                        {isTop1 ? (
                          <span className="br-rank-badge gold">👑 TOP 1 • CHAMPION</span>
                        ) : isTop2 ? (
                          <span className="br-rank-badge silver">🥈 TOP 2 • Á QUÂN</span>
                        ) : isTop3 ? (
                          <span className="br-rank-badge bronze">🥉 TOP 3 • HẠNG BA</span>
                        ) : (
                          <span
                            className="gamer-stamp-pill ready"
                            style={{
                              fontSize: '9px',
                              padding: '2px 7px',
                              background: 'rgba(16, 185, 129, 0.16)',
                              color: '#34d399',
                              border: '1px solid rgba(16, 185, 129, 0.45)',
                              borderRadius: '4px',
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 900,
                            }}
                          >
                            🔥 SỐNG SÓT
                          </span>
                        )}
                      </div>

                      <div className="br-card-row-mid">
                        <div className="br-player-ident">
                          <div className="br-player-handle" title={player.gamerHandle}>
                            {player.gamerHandle}
                          </div>
                          <div className="br-player-sub">{player.squadName}</div>
                        </div>

                        {effectiveRank && (
                          <div
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '11px',
                              fontWeight: 900,
                              color: '#fde047',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {totalPts} Đ
                          </div>
                        )}
                      </div>

                      <div className="br-card-row-bottom">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <div className="br-kills-stepper">
                            <button
                              type="button"
                              className="br-kill-step-btn"
                              onClick={() => handleAdjustPlayerKills(player.id, -1)}
                              title="Giảm Kill"
                            >
                              -
                            </button>
                            <span className="br-kill-readout">⚔️ {player.kills} Kills</span>
                            <button
                              type="button"
                              className="br-kill-step-btn"
                              onClick={() => handleAdjustPlayerKills(player.id, 1)}
                              title="Tăng Kill"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            className="br-zoom-shot-btn"
                            onClick={() =>
                              setPeekingScreenshot({
                                title: `📸 ẢNH KẾT QUẢ DO TUYỂN THỦ [${player.squadTag}] ${player.gamerHandle} GỬI LÊN`,
                                subtitle: `${player.squadName} • ${player.kills} Kills${
                                  effectiveRank ? ` • Hạng #${effectiveRank}` : ''
                                }`,
                                imageUrl: shotUrl,
                              })
                            }
                            title={`Mở xem rõ ảnh chụp màn hình do tuyển thủ ${player.gamerHandle} gửi lên hệ thống`}
                            aria-label={`Xem ảnh kết quả của ${player.gamerHandle}`}
                          >
                            🔍
                          </button>
                        </div>

                        {player.isEliminated ? (
                          <button
                            type="button"
                            className="br-tick-eliminate-btn undo-tick"
                            onClick={() => handleTickSoloEliminate(player.id)}
                            title="Hoàn tác trạng thái bị loại"
                          >
                            ↺ Hoàn tác #{player.finalRank}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="br-tick-eliminate-btn alive-tick"
                            onClick={() => handleTickSoloEliminate(player.id)}
                            title="Tick xác nhận tuyển thủ này chính thức bị loại"
                          >
                            ☐ 💀 Tick Bị Loại
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* NHÓM ĐÃ BỊ LOẠI (HẠNG #4 .. #52): THỤT XUỐNG DƯỚI & MẤT MÀU */}
          {sortedSoloList.some(
            (p) => p.isEliminated && (p.finalRank === null || p.finalRank > 3)
          ) && (
            <>
              <div className="br-section-divider eliminated-zone">
                <span>
                  💀 DANH SÁCH ĐÃ BỊ LOẠI — ĐÃ THỤT XUỐNG DƯỚI & MẤT MÀU (
                  {
                    players.filter(
                      (p) => p.isEliminated && (p.finalRank === null || p.finalRank > 3)
                    ).length
                  }{' '}
                  TUYỂN THỦ)
                </span>
                <span>THỨ HẠNG TỪ #4 ĐẾN #52</span>
              </div>

              <div className="br-solo-52-grid">
                {sortedSoloList
                  .filter(
                    (p) => p.isEliminated && (p.finalRank === null || p.finalRank > 3)
                  )
                  .map((player) => {
                    const totalPts =
                      calculatePlacementPoints(player.finalRank) + player.kills;
                    const shotUrl = buildBrResultScreenshotDataUri({
                      mode: 'SOLO',
                      tag: player.squadTag,
                      title: player.gamerHandle,
                      submitterHandle: player.gamerHandle,
                      rank: player.finalRank,
                      isAlive: false,
                      totalKills: player.kills,
                      totalPoints: totalPts,
                    });

                    return (
                      <div
                        key={player.id}
                        className="br-contestant-card is-eliminated-out"
                      >
                        <div
                          className="br-card-shot-bg"
                          style={{ backgroundImage: `url("${shotUrl}")` }}
                          aria-hidden="true"
                        />
                        <div className="br-card-shot-scrim" aria-hidden="true" />

                        <div className="br-card-foreground">
                          <div className="br-card-row-top">
                            <div className="br-card-id-group">
                              <span className="br-seed-pill">
                                #{player.seedNumber.toString().padStart(2, '0')}
                              </span>
                              <span className="br-tag-chip">[{player.squadTag}]</span>
                            </div>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '9.5px',
                                fontWeight: 900,
                                padding: '2px 7px',
                                borderRadius: '4px',
                                background: 'rgba(239, 68, 68, 0.2)',
                                border: '1px solid rgba(239, 68, 68, 0.4)',
                                color: '#fca5a5',
                              }}
                            >
                              💀 ĐÃ LOẠI • HẠNG #{player.finalRank}
                            </span>
                          </div>

                          <div className="br-card-row-mid">
                            <div className="br-player-ident">
                              <div
                                className="br-player-handle"
                                style={{ textDecoration: 'line-through', color: '#94a3b8' }}
                              >
                                {player.gamerHandle}
                              </div>
                              <div className="br-player-sub">{player.squadName}</div>
                            </div>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '11px',
                                fontWeight: 800,
                                color: '#cbd5e1',
                              }}
                            >
                              {totalPts} Đ
                            </span>
                          </div>

                          <div className="br-card-row-bottom">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: '10.5px',
                                  color: '#94a3b8',
                                }}
                              >
                                ⚔️ {player.kills} Kills
                              </span>
                              <button
                                type="button"
                                className="br-zoom-shot-btn"
                                onClick={() =>
                                  setPeekingScreenshot({
                                    title: `📸 ẢNH KẾT QUẢ DO TUYỂN THỦ [${player.squadTag}] ${player.gamerHandle} GỬI LÊN`,
                                    subtitle: `${player.squadName} • Hạng #${player.finalRank} • ${player.kills} Kills`,
                                    imageUrl: shotUrl,
                                  })
                                }
                                title={`Mở xem rõ ảnh chụp màn hình do tuyển thủ ${player.gamerHandle} gửi lên hệ thống`}
                              >
                                🔍
                              </button>
                            </div>
                            <button
                              type="button"
                              className="br-tick-eliminate-btn undo-tick"
                              onClick={() => handleTickSoloEliminate(player.id)}
                            >
                              ☑ ↺ Hồi Sinh
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* 4B. DANH SÁCH CHẾ ĐỘ ĐỘI / SQUAD: 13 ĐỘI × 4 NGƯỜI = 52 TUYỂN THỦ   */}
      {/* =================================================================== */}
      {mode === 'SQUAD' && (
        <>
          <div className="br-section-divider alive-zone">
            <span>
              🛡️ ĐỘI ĐANG SINH TỒN & ĐẠT BẬC TOP ({aliveSquads.length}/13 ĐỘI • TỔNG 52 TUYỂN THỦ)
            </span>
            <span>TICK LOẠI TỪNG THÀNH VIÊN HOẶC TICK LOẠI CẢ ĐỘI</span>
          </div>

          <div className="br-squad-13-grid">
            {sortedSquadList
              .filter((sq) => !sq.isEliminated || (sq.finalRank !== null && sq.finalRank <= 3))
              .map((sq) => {
                const isTop1 =
                  sq.finalRank === 1 ||
                  (squadTop1 && squadTop1.squadId === sq.squadId);
                const isTop2 = sq.finalRank === 2;
                const isTop3 = sq.finalRank === 3;
                const effectiveRank = isTop1 ? 1 : sq.finalRank;
                const totalPts =
                  calculatePlacementPoints(effectiveRank) + sq.totalKills;
                const captainHandle = sq.members[0]?.gamerHandle || sq.captainName;
                const shotUrl = buildBrResultScreenshotDataUri({
                  mode: 'SQUAD',
                  tag: sq.squadTag,
                  title: sq.squadName,
                  submitterHandle: captainHandle,
                  rank: effectiveRank,
                  isAlive: !sq.isEliminated,
                  totalKills: sq.totalKills,
                  totalPoints: totalPts,
                  members: sq.members.map((m) => ({
                    handle: m.gamerHandle,
                    kills: m.kills,
                    isAlive: !m.isEliminated || Boolean(isTop1),
                  })),
                });

                return (
                  <div
                    key={sq.squadId}
                    className={[
                      'br-contestant-card',
                      isTop1 ? 'is-top-1' : '',
                      isTop2 ? 'is-top-2' : '',
                      isTop3 ? 'is-top-3' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {/* Ảnh chụp màn hình 16:9 do Đội trưởng gửi lên hệ thống làm nền ô Đội */}
                    <div
                      className="br-card-shot-bg"
                      style={{ backgroundImage: `url("${shotUrl}")` }}
                      aria-hidden="true"
                    />
                    <div className="br-card-shot-scrim" aria-hidden="true" />

                    <div className="br-card-foreground">
                      <div className="br-card-row-top">
                        <div className="br-card-id-group">
                          <span className="br-seed-pill">
                            #{sq.squadNumber.toString().padStart(2, '0')}
                          </span>
                          <span className="br-tag-chip">[{sq.squadTag}]</span>
                          <strong style={{ fontSize: '13.5px', color: isTop1 ? '#fef08a' : '#f8fafc' }}>
                            {sq.squadName}
                          </strong>
                        </div>

                        {isTop1 ? (
                          <span className="br-rank-badge gold">👑 TOP 1 • CHAMPION</span>
                        ) : isTop2 ? (
                          <span className="br-rank-badge silver">🥈 TOP 2 • Á QUÂN</span>
                        ) : isTop3 ? (
                          <span className="br-rank-badge bronze">🥉 TOP 3 • HẠNG BA</span>
                        ) : (
                          <span
                            style={{
                              fontSize: '9.5px',
                              padding: '2px 7px',
                              background: 'rgba(16, 185, 129, 0.16)',
                              color: '#34d399',
                              border: '1px solid rgba(16, 185, 129, 0.45)',
                              borderRadius: '4px',
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 900,
                            }}
                          >
                            🔥 {sq.aliveMemberCount}/4 SỐNG SÓT
                          </span>
                        )}
                      </div>

                      {/* Danh sách 4 tuyển thủ trong Đội (13 × 4 = 52 tuyển thủ) */}
                      <div className="br-squad-members-mini-grid">
                        {sq.members.map((m) => (
                          <div
                            key={m.id}
                            className={`br-mini-member-pill ${
                              m.isEliminated && !isTop1 ? 'member-dead' : ''
                            }`}
                            onClick={() => handleToggleMemberInSquadMode(m)}
                            title={`Click để đánh dấu hạ gục / hồi sinh tuyển thủ ${m.gamerHandle}`}
                          >
                            <span style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {m.isEliminated && !isTop1 ? '💀 ' : '🟢 '}
                              {m.gamerHandle}
                            </span>
                            <span className="font-mono" style={{ color: '#fde047', fontSize: '10px', flexShrink: 0 }}>
                              {m.kills}K
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="br-card-row-bottom">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="font-mono" style={{ fontSize: '11px', fontWeight: 900, color: '#fde047' }}>
                            ⚔️ {sq.totalKills} Kills • ★ {totalPts} Điểm
                          </span>
                          <button
                            type="button"
                            className="br-zoom-shot-btn"
                            onClick={() =>
                              setPeekingScreenshot({
                                title: `📸 ẢNH KẾT QUẢ DO ĐỘI TRƯỞNG [${sq.squadTag}] ${captainHandle} GỬI LÊN`,
                                subtitle: `${sq.squadName} • Tổng ${sq.totalKills} Kills • ${totalPts} Điểm`,
                                imageUrl: shotUrl,
                              })
                            }
                            title={`Mở xem rõ ảnh chụp màn hình do Đội trưởng [${sq.squadTag}] gửi lên hệ thống`}
                            aria-label={`Xem ảnh kết quả của đội ${sq.squadName}`}
                          >
                            🔍
                          </button>
                        </div>

                        {sq.isEliminated ? (
                          <button
                            type="button"
                            className="br-tick-eliminate-btn undo-tick"
                            onClick={() => handleTickSquadEliminate(sq.squadId)}
                          >
                            ↺ Hoàn tác #{sq.finalRank}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="br-tick-eliminate-btn alive-tick"
                            onClick={() => handleTickSquadEliminate(sq.squadId)}
                          >
                            ☐ 💀 Tick Loại Đội
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>

          {/* NHÓM ĐỘI ĐÃ BỊ LOẠI (HẠNG #4 .. #13): THỤT XUỐNG DƯỚI & MẤT MÀU */}
          {sortedSquadList.some(
            (sq) => sq.isEliminated && (sq.finalRank === null || sq.finalRank > 3)
          ) && (
            <>
              <div className="br-section-divider eliminated-zone">
                <span>
                  💀 ĐỘI ĐÃ BỊ LOẠI — ĐÃ THỤT XUỐNG DƯỚI & MẤT MÀU (
                  {
                    squadGroups.filter(
                      (sq) => sq.isEliminated && (sq.finalRank === null || sq.finalRank > 3)
                    ).length
                  }{' '}
                  ĐỘI)
                </span>
                <span>THỨ HẠNG TỪ #4 ĐẾN #13</span>
              </div>

              <div className="br-squad-13-grid">
                {sortedSquadList
                  .filter(
                    (sq) => sq.isEliminated && (sq.finalRank === null || sq.finalRank > 3)
                  )
                  .map((sq) => {
                    const totalPts =
                      calculatePlacementPoints(sq.finalRank) + sq.totalKills;
                    const captainHandle = sq.members[0]?.gamerHandle || sq.captainName;
                    const shotUrl = buildBrResultScreenshotDataUri({
                      mode: 'SQUAD',
                      tag: sq.squadTag,
                      title: sq.squadName,
                      submitterHandle: captainHandle,
                      rank: sq.finalRank,
                      isAlive: false,
                      totalKills: sq.totalKills,
                      totalPoints: totalPts,
                      members: sq.members.map((m) => ({
                        handle: m.gamerHandle,
                        kills: m.kills,
                        isAlive: false,
                      })),
                    });

                    return (
                      <div
                        key={sq.squadId}
                        className="br-contestant-card is-eliminated-out"
                      >
                        <div
                          className="br-card-shot-bg"
                          style={{ backgroundImage: `url("${shotUrl}")` }}
                          aria-hidden="true"
                        />
                        <div className="br-card-shot-scrim" aria-hidden="true" />

                        <div className="br-card-foreground">
                          <div className="br-card-row-top">
                            <div className="br-card-id-group">
                              <span className="br-seed-pill">
                                #{sq.squadNumber.toString().padStart(2, '0')}
                              </span>
                              <span className="br-tag-chip">[{sq.squadTag}]</span>
                              <strong style={{ fontSize: '13px', textDecoration: 'line-through', color: '#94a3b8' }}>
                                {sq.squadName}
                              </strong>
                            </div>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '9.5px',
                                fontWeight: 900,
                                padding: '2px 7px',
                                borderRadius: '4px',
                                background: 'rgba(239, 68, 68, 0.2)',
                                border: '1px solid rgba(239, 68, 68, 0.4)',
                                color: '#fca5a5',
                              }}
                            >
                              💀 ĐÃ LOẠI • HẠNG #{sq.finalRank}
                            </span>
                          </div>

                          <div className="br-squad-members-mini-grid">
                            {sq.members.map((m) => (
                              <div key={m.id} className="br-mini-member-pill member-dead">
                                <span>💀 {m.gamerHandle}</span>
                                <span className="font-mono">{m.kills}K</span>
                              </div>
                            ))}
                          </div>

                          <div className="br-card-row-bottom">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span className="font-mono" style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                                ⚔️ {sq.totalKills} Kills • {totalPts} Điểm
                              </span>
                              <button
                                type="button"
                                className="br-zoom-shot-btn"
                                onClick={() =>
                                  setPeekingScreenshot({
                                    title: `📸 ẢNH KẾT QUẢ DO ĐỘI TRƯỞNG [${sq.squadTag}] ${captainHandle} GỬI LÊN`,
                                    subtitle: `${sq.squadName} • Hạng #${sq.finalRank} • ${sq.totalKills} Kills`,
                                    imageUrl: shotUrl,
                                  })
                                }
                                title={`Mở xem rõ ảnh chụp màn hình do Đội trưởng [${sq.squadTag}] gửi lên hệ thống`}
                              >
                                🔍
                              </button>
                            </div>
                            <button
                              type="button"
                              className="br-tick-eliminate-btn undo-tick"
                              onClick={() => handleTickSquadEliminate(sq.squadId)}
                            >
                              ☑ ↺ Hồi Sinh Đội
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </>
          )}
        </>
      )}

      {/* =================================================================== */}
      {/* 5. FOOTER COMMAND DOCK (CHỐT KẾT QUẢ CHÍNH THỨC)                     */}
      {/* =================================================================== */}
      <div className="br-action-dock">
        <LoadingButton
          type="button"
          className="br-finalize-hud-btn"
          isLoading={isSubmitting}
          loadingText="Đang chốt sổ cái..."
          onClick={async () => {
            setIsSubmitting(true);
            await new Promise((r) => setTimeout(r, 500));
            setLifecycleState('FINAL');
            setIsSubmitting(false);
            showToast({
              type: 'success',
              title: '🏆 Đã khóa sổ kết quả Battle Royale (FINAL)!',
              message: activeTop1
                ? `Quán quân sinh tồn: [${activeTop1.tag}] ${activeTop1.name} (${activeTop1.points} điểm)!`
                : 'Đã lưu biên bản xếp hạng sinh tồn vào hệ thống Audit Log.',
            });
          }}
        >
          🏆 CHỐT KẾT QUẢ CHÍNH THỨC (FINALIZE BR)
        </LoadingButton>
      </div>

      {/* LIGHTBOX 16:9 MỞ XEM RÕ ẢNH CHỤP MÀN HÌNH DO NGƯỜI CHƠI GỬI LÊN HỆ THỐNG */}
      {isMounted &&
        peekingScreenshot &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="br-shot-lightbox-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPeekingScreenshot(null);
            }}
          >
            <div
              className="br-shot-lightbox-box"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="br-shot-lightbox-header">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '12px',
                      fontWeight: 900,
                      color: '#00f2fe',
                    }}
                  >
                    {peekingScreenshot.title}
                  </span>
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                    {peekingScreenshot.subtitle}
                  </span>
                </div>

                <button
                  type="button"
                  className="br-zoom-shot-btn"
                  onClick={() => setPeekingScreenshot(null)}
                  title="Đóng ảnh"
                >
                  ✕
                </button>
              </div>

              <div className="br-shot-lightbox-frame">
                <img
                  src={peekingScreenshot.imageUrl}
                  alt={peekingScreenshot.title}
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
