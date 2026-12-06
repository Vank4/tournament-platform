# Ví giả — backend cục bộ (v2.3)

Đây là Fake Wallet Foundation của VSL-01, không phải ví tiền thật. Thử nghiệm giao diện Admin vẫn hoãn; anh không cần cấp quyền Admin hoặc thao tác UI cho bước này. [CCR-010](../api/proposals/CCR-010-local-fake-wallet.md) · [OpenAPI draft-local](../api/proposals/local-fake-wallet.yaml).

## API đã có

| API | Hành vi |
| --- | --- |
| POST /api/v1/wallet | Body đúng `{}`, bắt buộc Idempotency-Key; ACTIVE + email verified + nội quy cộng đồng/Player hiện hành; khởi tạo hoặc trả ví hiện có |
| GET /api/v1/wallet | Chỉ ví của session; số dư đọc từ ledger và thông tin currency sandbox |
| GET /api/v1/wallet/ledger | Tối đa 50 entry mới nhất của chính mình, `cursor` cho trang kế tiếp |

Ví mới có **0 AVAILABLE, 0 HELD, 0 PENDING_WITHDRAW**. Gọi lại dù cùng key hoặc key khác không cấp thêm V, không tạo ví/Audit thứ hai. GET không ghi dữ liệu; ví chưa khởi tạo trả `WALLET_NOT_INITIALIZED` (404).

Không nhận user_id/amount/balance/currency từ client, không có SetBalance. Không có endpoint nạp/rút/chuyển V; các route đó trả 404 vì chưa triển khai, không phải dấu hiệu được phép tự thêm. Mọi tài khoản là SANDBOX/FAKE_V, `real_money_enabled=false`, `cash_redeemable=false`.

Reference `1 V = 1000 VND` là cấu hình hiển thị Alpha theo đặc tả, không phải cam kết quy đổi/rút tiền. Không có payment provider, payout hoặc giao dịch tiền thật ở bước này.

## Dữ liệu và tính đúng đắn

- V dùng BIGINT/BigInt, số tiền HTTP là **chuỗi số nguyên** (`"0"`, `"100"`); không parse bằng JS floating point. Mỗi line >0 và ≤INT64_MAX; balance user mỗi bucket trong [0,INT64_MAX].
- Journal header và entry bất biến. Constraint tại commit yêu cầu 2–100 line, debit = credit; lỗi mất cân bằng/âm/overflow rollback toàn bộ.
- Không chỉ cấm UPDATE/DELETE: journal đã commit không được chèn thêm line. XID lúc tạo header phải là transaction hiện tại khi insert entry.
- Internal posting adapter khóa account theo UUID tăng dần trước ghi; DB entry trigger cũng khóa account để chống writer bỏ qua adapter. Concurrent spend không làm số dư âm.
- Ledger/application/Audit/key receipt dùng cùng transaction; không nested transaction. Duplicate business reference cùng hash trả receipt cũ; khác payload trả SANDBOX_JOURNAL_CONFLICT (409).
- System clearing chỉ dùng làm đối ứng sandbox; runtime không được tạo loại account này. Không có clearing account hoặc nguồn tiền được seed trong database `tournament`.
- Public history không lộ account ID đối ứng, actor hay business reference riêng tư; cursor là seq decimal chính xác. Unknown query fields/invalid cursor trả 400.
- RESTRICTED được đọc nhưng không khởi tạo ví; ban/suspend/revoked session bị chặn. Retry khởi tạo vẫn kiểm tra trạng thái/nội quy hiện hành, không dùng key cũ để vượt guard.

## Contract và việc chưa triển khai

`SandboxLedgerPort` chỉ là adapter cho command/backend đã được authorize, không phải quyền tự do chuyển/nạp V. Hai purpose `SANDBOX_TEST_FUNDING` và `SANDBOX_INTERNAL_MOVEMENT` phục vụ kiểm chứng nền tảng nội bộ; không tạo ParticipationHold/Queue hay funding nghiệp vụ thật. Future commands cần contract/guard/reference đã được duyệt.

Chưa có ParticipationHold, capture/release, Tournament Fund, prize/commission, provider, refund/reversal workflow, production reconciliation/attention hay financial notifications. Chưa tuyên bố hoàn tất toàn bộ VSL-01/production finance. No real-money flag bypass; guard server hiện tại vẫn luôn từ chối capability tiền thật.

## Kiểm thử backend

```powershell
$env:RUN_LOCAL_AUTH_INTEGRATION = '1'
$env:RUN_LOCAL_GAME_ACCOUNT_INTEGRATION = '1'
$env:RUN_LOCAL_WALLET_INTEGRATION = '1'
Remove-Item Env:RUN_LOCAL_ADMIN_BROWSER -ErrorAction SilentlyContinue
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Script tạo PostgreSQL tạm loopback, dùng Redis/Mailpit cục bộ. Wallet/clearing/credit fixtures chỉ trên database hậu tố `_test`; không ghi tiền giả vào `tournament`. Temporary server được dừng khi hoàn tất, artifacts giữ để kiểm tra. Không dùng thử nghiệm này với database người dùng.

Migration `0010_local_fake_wallet.sql` chỉ seed currency display config, không seed ví hoặc số dư. Các lỗi SQL không trả raw query/credentials ra HTTP. Chi tiết bằng chứng tại [backend progress](../backend-progress.md).
