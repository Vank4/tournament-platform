'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { adminFetchJson } from '../../lib/api-client';
import { playApprovalChime } from '../../lib/tactical-sfx';
import {
  ADMIN_ROLE_MODULES,
  calculateAgeFromDob,
  type CreatedStaffReceipt,
  type ManagedAccount,
  type StaffRole,
} from './accounts-types';

interface StaffProvisionModalProps {
  open: boolean;
  existingAdmins: ManagedAccount[];
  canModifyAdmins: boolean;
  onClose: () => void;
  onProvisioned: (newAdmin: ManagedAccount, receipt: CreatedStaffReceipt) => void;
  onToast: (msg: string) => void;
}

export function StaffProvisionModal({
  open,
  existingAdmins,
  canModifyAdmins,
  onClose,
  onProvisioned,
  onToast,
}: StaffProvisionModalProps) {
  const [receipt, setReceipt] = useState<CreatedStaffReceipt | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Phòng Điều Hành Giải Đấu');
  const [dob, setDob] = useState('1998-06-15');
  const [targetRole, setTargetRole] = useState<StaffRole>('OPERATOR_REVIEWER');
  const [hiringNote, setHiringNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open || typeof document === 'undefined') return null;

  const resetAndClose = () => {
    setReceipt(null);
    setFullName('');
    setEmail('');
    setEmployeeCode('');
    setPhone('');
    setDepartment('Phòng Điều Hành Giải Đấu');
    setDob('1998-06-15');
    setTargetRole('OPERATOR_REVIEWER');
    setHiringNote('');
    setErrorMsg(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!canModifyAdmins) {
      setErrorMsg('Chỉ tài khoản SUPREME_MASTER mới có quyền khởi tạo nhân sự quản trị nội bộ.');
      return;
    }
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanEmpCode =
      employeeCode.trim().toUpperCase() || `EMP-TVP-2026-${String(existingAdmins.length + 1).padStart(2, '0')}`;
    const cleanPhone = phone.trim();
    const exactAge = calculateAgeFromDob(dob);

    if (cleanName.length < 2) {
      setErrorMsg('Vui lòng nhập họ và tên nhân viên (tối thiểu 2 ký tự).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Email công ty không hợp lệ (VD: ten@tvp.vn).');
      return;
    }
    if (existingAdmins.some((a) => a.email.toLowerCase() === cleanEmail)) {
      setErrorMsg('Email này đã tồn tại trong danh sách Quản trị viên.');
      return;
    }
    if (exactAge !== null && exactAge < 18) {
      setErrorMsg(`Nhân sự nội bộ phải đủ 18 tuổi lao động (hiện tại ${exactAge} tuổi).`);
      return;
    }

    setBusy(true);
    try {
      const hiringNoteText = hiringNote.trim() || `Tuyển dụng nhân sự nội bộ (${department})`;
      const provisionRes = await adminFetchJson<{
        data?: {
          accountId?: string;
          totpSetupSecret?: string;
          otpauthUri?: string;
          capabilities?: string[];
        };
      }>('/admin/accounts/staff-provision', {
        method: 'POST',
        body: {
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          employeeCode: cleanEmpCode,
          department,
          dateOfBirth: dob,
          role: targetRole,
          hiringNote: hiringNoteText,
        },
      });

      if (!provisionRes.ok || !provisionRes.data?.data?.accountId) {
        setErrorMsg(
          provisionRes.error ||
            `Backend từ chối khởi tạo (HTTP ${provisionRes.status}). Hãy đảm bảo API đang chạy và bạn đã xác thực MFA Tier-0.`,
        );
        return;
      }

      playApprovalChime();
      const createdId = provisionRes.data.data.accountId;

      // Grant official Sovereign Staff Frame using the exact backend payload schema
      await adminFetchJson('/admin/frames/grant', {
        method: 'POST',
        idempotencyKey: crypto.randomUUID(),
        body: {
          userId: createdId,
          frameKey: 'TVP_SOVEREIGN_SEAL',
          grantSource: 'STAFF_OFFICIAL',
          equipNow: true,
          reason: `Cấp Khung Hoàng Đế Quản Trị khi khởi tạo nhân sự ${cleanEmpCode} (${targetRole})`,
        },
      });

      const newAdmin: ManagedAccount = {
        id: createdId,
        code: cleanEmpCode,
        username: cleanName,
        email: cleanEmail,
        category: 'STAFF',
        role: targetRole,
        status: 'ACTIVE',
        dateOfBirth: dob,
        kycVerified: true,
        mfaEnabled: true,
        availableV: 0,
        heldV: 0,
        pendingWithdrawV: 0,
        penaltyDebtV: 0,
        activeSessions: 0,
        lastActiveAt: `${department} • Chờ kích hoạt MFA`,
        trustScore: 100,
        department,
        phoneMasked: cleanPhone || null,
        equippedFrameKey: 'TVP_SOVEREIGN_SEAL',
        rbacModules: ADMIN_ROLE_MODULES[targetRole],
        capabilities: provisionRes.data.data.capabilities ?? [],
        linkedGames: [],
      };

      const nextReceipt: CreatedStaffReceipt = {
        accountId: createdId,
        employeeCode: cleanEmpCode,
        fullName: cleanName,
        email: cleanEmail,
        department,
        role: targetRole,
        totpSetupSecret: provisionRes.data.data.totpSetupSecret ?? null,
        otpauthUri: provisionRes.data.data.otpauthUri ?? null,
        persistedToDb: true,
      };

      setReceipt(nextReceipt);
      onProvisioned(newAdmin, nextReceipt);
      onToast(`👑 [LIVE API] Đã tạo tài khoản Quản trị ${cleanName} (${cleanEmpCode}) & ghi khóa TOTP vào DB!`);
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" onClick={() => !busy && resetAndClose()}>
      <div className="modal-card" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="font-mono" style={{ fontSize: '10.5px', color: '#ff2a5f', fontWeight: 800 }}>
              TIER-0 HR STAFF PROVISIONING • MFA BẮT BUỘC
            </div>
            <h3 style={{ margin: '4px 0 0', fontSize: '16.5px', color: '#f8fafc' }}>
              {receipt ? '✓ Khởi Tạo Nhân Sự Thành Công' : '➕ Tạo Tài Khoản Quản Trị Nội Bộ'}
            </h3>
          </div>
          <button type="button" className="btn-icon-sm" disabled={busy} onClick={resetAndClose}>
            ✕
          </button>
        </div>

        {receipt ? (
          <>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="modal-summary-box">
                <div className="sum-row">
                  <span>Nhân sự / Mã NV</span>
                  <strong>
                    {receipt.fullName} ({receipt.employeeCode})
                  </strong>
                </div>
                <div className="sum-row">
                  <span>Email đăng nhập</span>
                  <strong className="font-mono">{receipt.email}</strong>
                </div>
                <div className="sum-row">
                  <span>Phòng ban / Vai trò RBAC</span>
                  <strong className="font-mono" style={{ color: '#ff4d79' }}>
                    {receipt.department} • {receipt.role}
                  </strong>
                </div>
                <div className="sum-row">
                  <span>Khung nhận diện</span>
                  <strong style={{ color: '#ffc300' }}>Khung Hoàng Đế Quản Trị (Đã trang bị)</strong>
                </div>
              </div>

              {receipt.totpSetupSecret && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(0, 230, 118, 0.08)',
                    border: '1px solid rgba(0, 230, 118, 0.35)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: 700 }}>
                      KHÓA TOTP MFA (CHỈ HIỂN THỊ 1 LẦN — NẠP VÀO GOOGLE AUTHENTICATOR)
                    </div>
                    <div
                      className="font-mono"
                      style={{ fontSize: '14px', fontWeight: 800, color: '#00e676', marginTop: '4px', wordBreak: 'break-all' }}
                    >
                      {receipt.totpSetupSecret}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => {
                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                        navigator.clipboard.writeText(
                          `Email: ${receipt.email}\nTOTP Secret: ${receipt.totpSetupSecret}\nURI: ${receipt.otpauthUri ?? ''}`,
                        );
                        onToast('📋 Đã sao chép thông tin kích hoạt TOTP MFA!');
                      }
                    }}
                  >
                    📋 Sao chép
                  </button>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-primary" onClick={resetAndClose}>
                Hoàn tất
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', color: '#cbd5e1' }}>
                  <span>Họ và tên <strong style={{ color: '#ff2a5f' }}>*</strong></span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="VD: Vũ Ngọc Khánh Linh"
                    className="expand-audit-input"
                    style={{ width: '100%', flex: 'none', height: '38px' }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', color: '#cbd5e1' }}>
                  <span>Mã nhân viên (HR ID)</span>
                  <input
                    type="text"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                    placeholder={`EMP-TVP-2026-${String(existingAdmins.length + 1).padStart(2, '0')}`}
                    className="expand-audit-input"
                    style={{ width: '100%', flex: 'none', height: '38px' }}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', color: '#cbd5e1' }}>
                  <span>Email công ty <strong style={{ color: '#ff2a5f' }}>*</strong></span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ten.nhanvien@tvp.vn"
                    className="expand-audit-input"
                    style={{ width: '100%', flex: 'none', height: '38px' }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', color: '#cbd5e1' }}>
                  <span>Số điện thoại</span>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0908 441 726"
                    className="expand-audit-input"
                    style={{ width: '100%', flex: 'none', height: '38px' }}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', color: '#cbd5e1' }}>
                  <span>Ngày sinh <strong style={{ color: '#ff2a5f' }}>*</strong></span>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="expand-audit-input"
                    style={{ width: '100%', flex: 'none', height: '38px' }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', color: '#cbd5e1' }}>
                  <span>Phòng ban</span>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="enterprise-filter-select"
                    style={{ width: '100%', flex: 'none', height: '38px' }}
                  >
                    <option value="Phòng Điều Hành Giải Đấu">Phòng Điều Hành Giải Đấu</option>
                    <option value="Phòng Kho Bạc & Kế Toán">Phòng Kho Bạc & Kế Toán</option>
                    <option value="Phòng Pháp Chế & Nội Quy">Phòng Pháp Chế & Nội Quy</option>
                    <option value="Ban Giám Đốc / Tier-0">Ban Giám Đốc / Tier-0</option>
                  </select>
                </label>
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', color: '#cbd5e1' }}>
                <span>Vai trò phân quyền (RBAC) <strong style={{ color: '#ff2a5f' }}>*</strong></span>
                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value as StaffRole)}
                  className="enterprise-filter-select"
                  style={{ width: '100%', flex: 'none', height: '38px' }}
                >
                  <option value="OPERATOR_REVIEWER">OPERATOR_REVIEWER — Vận hành giải, Trọng tài & Tranh chấp L2</option>
                  <option value="TREASURY_STAFF">TREASURY_STAFF — Kho bạc, Sổ cái & Duyệt rút thưởng</option>
                  <option value="RULES_ADMIN">RULES_ADMIN — Nội quy SHA-256 & Pháp chế</option>
                  <option value="SUPREME_MASTER">SUPREME_MASTER — Toàn quyền hệ thống Tier-0</option>
                </select>
                <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                  Phạm vi: {ADMIN_ROLE_MODULES[targetRole].join(' • ')}
                </div>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11.5px', color: '#cbd5e1' }}>
                <span>Ghi chú quyết định tuyển dụng</span>
                <input
                  type="text"
                  value={hiringNote}
                  onChange={(e) => setHiringNote(e.target.value)}
                  placeholder="VD: HĐLĐ 2026/TVP-088"
                  className="expand-audit-input"
                  style={{ width: '100%', flex: 'none', height: '38px' }}
                />
              </label>

              {errorMsg && (
                <div style={{ fontSize: '12px', color: '#ff4d79', fontWeight: 600 }}>
                  ⛔ {errorMsg}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn-secondary" disabled={busy} onClick={resetAndClose}>
                Hủy
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Đang khởi tạo...' : '✓ Tạo Tài Khoản & Sinh Khóa MFA'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}

