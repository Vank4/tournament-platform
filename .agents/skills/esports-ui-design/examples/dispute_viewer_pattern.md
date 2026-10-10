# Component Pattern: SideBySideDisputeViewer (React / Web)

Mẫu chuẩn giao diện đối chiếu bằng chứng tranh chấp tỷ số cho Tournament Operator (`apps/operator_web`).
Ánh xạ trực tiếp với mục 9.5 & 13.5 của System Specification v1.2.

---

## 1. Yêu cầu nghiệp vụ & UX
- **Đối chiếu song song (Side-by-Side)**: Chia 2 cột cân xứng cho Captain A và Captain B.
- **Bằng chứng hình ảnh**: Hiển thị ảnh chụp màn hình kết thúc trận, hỗ trợ phóng to xem chi tiết kill, vàng, timestamp.
- **Quyết định thẩm quyền L1**: Các nút quyết định chính thức:
  - `Phê duyệt Team A thắng` (Winner A).
  - `Phê duyệt Team B thắng` (Winner B).
  - `Yêu cầu đấu lại / Huỷ kết quả` (Rematch).
- **Audit bắt buộc**: Có ô nhập lý do phân xử trước khi bấm xác nhận.

---

## 2. Mã nguồn React / Tailwind CSS mẫu

```tsx
import React, { useState } from 'react';

interface SubmissionData {
  captainName: string;
  teamName: string;
  claimedScore: string;
  screenshotUrl: string;
  submittedAt: string;
}

interface DisputeViewerProps {
  matchId: string;
  submissionA: SubmissionData;
  submissionB: SubmissionData;
  onResolve: (winnerTeam: 'A' | 'B' | 'REMATCH', reason: string) => void;
}

export const SideBySideDisputeViewer: React.FC<DisputeViewerProps> = ({
  matchId,
  submissionA,
  submissionB,
  onResolve,
}) => {
  const [selectedWinner, setSelectedWinner] = useState<'A' | 'B' | 'REMATCH' | null>(null);
  const [reason, setReason] = useState('');

  return (
    <div className="bg-surface-z1 border border-surface-border rounded-lg p-6 max-w-6xl mx-auto shadow-2xl">
      {/* Header cảnh báo tranh chấp */}
      <div className="flex items-center justify-between border-b border-surface-border pb-4 mb-6">
        <div>
          <span className="bg-state-danger/15 text-state-danger text-xs font-bold px-3 py-1 rounded-sm border border-state-danger uppercase tracking-wider">
            Xung đột kết quả (RESULT_CONFLICT)
          </span>
          <h2 className="text-xl font-bold text-text-primary mt-2">
            Đối soát bằng chứng - Trận #{matchId}
          </h2>
        </div>
        <p className="text-text-secondary text-sm">
          Operator phân xử cấp L1 • Quyết định sẽ tạo bản ghi Audit bất biến
        </p>
      </div>

      {/* Grid Side-by-Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Cột Team A */}
        <div className={`p-4 rounded-md border ${selectedWinner === 'A' ? 'border-primary-cyan bg-surface-z2' : 'border-surface-border bg-surface-z0'}`}>
          <div className="flex justify-between items-center mb-3">
            <div>
              <h3 className="text-lg font-bold text-text-primary">{submissionA.teamName}</h3>
              <p className="text-xs text-text-secondary">Đội trưởng: {submissionA.captainName}</p>
            </div>
            <div className="text-right">
              <span className="text-xs text-text-muted">Khai báo:</span>
              <p className="font-mono text-xl font-extrabold text-primary-cyan">{submissionA.claimedScore}</p>
            </div>
          </div>
          
          <div className="relative group rounded overflow-hidden border border-surface-border aspect-video bg-black/50">
            <img 
              src={submissionA.screenshotUrl} 
              alt="Evidence A" 
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
            <a 
              href={submissionA.screenshotUrl} 
              target="_blank" 
              rel="noreferrer"
              className="absolute bottom-2 right-2 bg-surface-z2/80 text-xs px-2 py-1 rounded text-white backdrop-blur-sm"
            >
              Phóng to ảnh ↗
            </a>
          </div>
          <p className="text-xs text-text-muted mt-2">Gửi lúc: {submissionA.submittedAt}</p>
          
          <button
            onClick={() => setSelectedWinner('A')}
            className={`w-full mt-4 py-2 font-bold rounded text-sm transition-colors ${
              selectedWinner === 'A' 
                ? 'bg-primary-cyan text-surface-z0' 
                : 'bg-surface-z2 text-text-primary hover:bg-surface-border'
            }`}
          >
            ✓ Chọn {submissionA.teamName} Thắng
          </button>
        </div>

        {/* Cột Team B */}
        <div className={`p-4 rounded-md border ${selectedWinner === 'B' ? 'border-primary-cyan bg-surface-z2' : 'border-surface-border bg-surface-z0'}`}>
          <div className="flex justify-between items-center mb-3">
            <div>
              <h3 className="text-lg font-bold text-text-primary">{submissionB.teamName}</h3>
              <p className="text-xs text-text-secondary">Đội trưởng: {submissionB.captainName}</p>
            </div>
            <div className="text-right">
              <span className="text-xs text-text-muted">Khai báo:</span>
              <p className="font-mono text-xl font-extrabold text-primary-cyan">{submissionB.claimedScore}</p>
            </div>
          </div>
          
          <div className="relative group rounded overflow-hidden border border-surface-border aspect-video bg-black/50">
            <img 
              src={submissionB.screenshotUrl} 
              alt="Evidence B" 
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
            <a 
              href={submissionB.screenshotUrl} 
              target="_blank" 
              rel="noreferrer"
              className="absolute bottom-2 right-2 bg-surface-z2/80 text-xs px-2 py-1 rounded text-white backdrop-blur-sm"
            >
              Phóng to ảnh ↗
            </a>
          </div>
          <p className="text-xs text-text-muted mt-2">Gửi lúc: {submissionB.submittedAt}</p>

          <button
            onClick={() => setSelectedWinner('B')}
            className={`w-full mt-4 py-2 font-bold rounded text-sm transition-colors ${
              selectedWinner === 'B' 
                ? 'bg-primary-cyan text-surface-z0' 
                : 'bg-surface-z2 text-text-primary hover:bg-surface-border'
            }`}
          >
            ✓ Chọn {submissionB.teamName} Thắng
          </button>
        </div>
      </div>

      {/* Khu vực Nhập Lý Do & Xác Nhận Quyết Định */}
      <div className="mt-6 pt-6 border-t border-surface-border">
        <label className="block text-sm font-semibold text-text-primary mb-2">
          Lý do phân xử của Operator (Bắt buộc):
        </label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ví dụ: Team A cung cấp ảnh màn hình Victory hợp lệ có timestamp khớp thời gian trận..."
          className="w-full bg-surface-z0 border border-surface-border rounded-md p-3 text-text-primary text-sm focus:outline-none focus:border-primary-cyan"
          rows={3}
        />

        <div className="flex justify-end gap-3 mt-4">
          <button
            onClick={() => setSelectedWinner('REMATCH')}
            className="px-4 py-2 bg-surface-z2 text-state-warning border border-state-warning/30 font-semibold rounded text-sm hover:bg-state-warning/10"
          >
            Yêu cầu đấu lại (Rematch)
          </button>
          <button
            disabled={!selectedWinner || !reason.trim()}
            onClick={() => selectedWinner && onResolve(selectedWinner, reason)}
            className="px-6 py-2 bg-state-success text-surface-z0 font-bold rounded text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-state-success/90"
          >
            Chốt Quyết Định Phân Xử
          </button>
        </div>
      </div>
    </div>
  );
};
```
