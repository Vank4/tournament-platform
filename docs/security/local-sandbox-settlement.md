# Sandbox settlement — CCR-018 local

> Cập nhật 24/10/2026: [CCR-019 restrictions/payment](local-participation-restrictions.md) bổ sung nợ và scoped sanctions. Finance dùng sanction-only review để không tịch thu thưởng vì nợ tham gia. Nội dung dưới là phạm vi CCR-018; no-show exception source và financial finality tương ứng vẫn chưa hoàn thiện.

Trạng thái **22/10/2026**: đã nối capture → allocation → prize/commission → reconciliation → Wallet financial finality → paid lifecycle COMPLETE, trong phạm vi sandbox được mô tả dưới đây. **Create/join vẫn khóa; không provider/tiền thật; migration 0028 chưa áp dụng vào database `tournament`.**

[CCR-018](../api/proposals/CCR-018-sandbox-settlement.md) · [OpenAPI draft](../api/proposals/local-sandbox-settlement.json) · [Events draft](../events/proposals/sandbox-settlement.yaml) · [Lifecycle nền](local-registration-lifecycle.md).

## Nguồn bắt buộc

Policy authoring CCR-016 có thêm optional input:

```json
{"settlement_policy":{"policy_version":"<reviewed-version>","split":"EQUAL_USER_ID_ASC"}}
```

Đây chỉ là một phần của request authoring đầy đủ, không phải endpoint mới tự approve. Backend lấy bảng fixed prize positions từ PricingPlan canonical dưới config lock, kiểm tra không overlap/vượt capacity và tổng đúng prize allocation. Candidate, independent review, published terms và acceptance hash bao gồm **settlement policy + prize table**. Client không gửi amounts hay recipients.

Không mặc định winner-takes-all từ tổng prize. Terms cũ thiếu settlement material không đủ để capture/settle và không được sửa/backfill sau khi người chơi đã cam kết. Có thể cần queue mới và review/acceptance mới; giữ nguyên refund/history cũ. Configuration hash hiện bao gồm prize positions: nguồn cũ chưa chứa material mới không được âm thầm coi là đã duyệt.

Local support: **SINGLE_ELIMINATION, full locked roster, capacity lũy thừa 2 từ 2–128**, không bye, DQ/no-show/penalty adjustment. Prize eligibility của roster mới được đóng băng tại final-lock; roster lịch sử không được backfill eligible. Champion #1, final loser #2; losers cùng vòng chia rank range. Nếu prize #3 cần phân biệt hai semifinal losers nhưng không có nguồn tiebreak hợp lệ, settlement bị chặn/attention, không tự chọn người.

## API và thứ tự xử lý

Base `/api/v1/admin/wallet/sandbox/tournaments/{id}`. Tất cả cần verified ACTIVE staff, **FINANCE + TOURNAMENT_OPERATIONS + fresh MFA**. POST strict `{}`, không query/override, `Idempotency-Key` bắt buộc, IP/actor rate limit, no-store. GET chỉ trả aggregate financial facts, không lộ roster/UID/IGN/PII.

| API | Điều kiện/hiệu ứng |
| --- | --- |
| POST `/capture` | Canonical final-lock roster và reviewed settlement terms; instance IN_PROGRESS, actual started match evidence tại/sau original starts_at, chưa FINALIZE. Exact HELD holds → per-instance REVENUE escrow, capture journals/items bất biến; không sửa số dư trực tiếp. |
| POST `/allocate` | Kiểm chứng capture proof; REVENUE → PRIZE / OPERATOR / PLATFORM đúng original allocations. Không lấy commission từ prize và không đọc live pricing để định lại giá. |
| POST `/settle` | CCR-017 competitive FINALIZE, full FINAL bracket/dispute closure, immutable roster/prize policy. Chia cho từng eligible starter, phần dư theo user UUID tăng dần; không trả riêng Captain. Commission chỉ cho assignment gốc đã COMPLETED qua Operations. |
| POST `/reconcile` | Kiểm tra lại mọi journal/hold/payment/escrow và proof. Trả RECONCILED hoặc FINANCE_ATTENTION; không silent repair. |
| GET base | NOT_CAPTURED / CAPTURED / ALLOCATED / SETTLED và aggregate amounts/balances/proof; mismatch trả attention. |

Capture **không khởi động giải** và không bypass readiness/attendance. Happy-path start/readiness/bracket producer mới vẫn còn gate; integration finance dùng owner-only match-start/result fixtures để cô lập slice. Không coi đó là chứng nhận luồng gameplay end-to-end.

Operator allocation >0 phải có một ACTIVE assignment với reviewed scope/window/policy tại capture. Sau competitive FINALIZE, lệnh completion được ủy quyền của Operations có thể hoàn tất assignment, không phải đợi financial COMPLETED nữa; vẫn kiểm tra OPERATOR_ASSIGNMENT/MFA và ACTIVE→COMPLETED, tạo completion evidence/reliability đúng một lần. Finance không tự đổi assignment sang COMPLETED. NO_SHOW/REMOVED/unfinished không được trả commission. Đây giải quyết vòng phụ thuộc “giải chờ commission / assignment chờ giải”.

Ở sandbox này, tài khoản không đủ trạng thái nhận thưởng hoặc có blocking sanction sẽ dừng distribution và giữ allocation, ghi attention; không tịch thu/redistribute money hay tự ban thêm. Sanction I/U/D đồng bộ với recipient Identity lock, kể cả đổi state/expiry mà không đổi FK. Quyết định forfeiture/legal và unpaid-obligation policy vẫn là workflow riêng.

## Bằng chứng và transaction

- Wallet sở hữu immutable capture/allocation/distribution/entitlement/payment/finality facts; business references chứa full instance/hold/entitlement IDs, không phụ thuộc key tùy ý từ client.
- Escrow REVENUE/PRIZE/OPERATOR/PLATFORM tạo riêng theo instance bằng narrow definer function, ban đầu 0; không seed tiền hoặc dùng “clearing account đầu tiên”. USER và escrow không âm/overflow; số tiền dùng bigint/int64 string, không float. Không tạo zero journal/payment.
- Capture xác minh cả journal giữ gốc; đối soát xác minh exact reference/purpose/header hash, từng ledger line/account/bucket/direction/amount, hold linkage và source/distribution hashes. Không chỉ kiểm tra một cờ SETTLED hay tổng tiền.
- REVENUE/PRIZE/OPERATOR remaining phải 0 khi settled; PLATFORM giữ đúng published platform allocation đã nhận diện là platform revenue, không phải unpaid liability. Không tự trích season reserve, penalty/event fund hoặc tạo provider payout.
- Giao dịch lạ vào escrow dù journal cân bằng vẫn bị phát hiện. Legacy fund/prize/commission records không được trộn vào luồng mới. Completion yêu cầu proof khớp terms ID/hash, gross và competitive result hash.
- Sorted Identity → instance/queue/facts → Operations assignment → all Wallet accounts UUID-sorted → holds; bounded deadlock retries. Receipt, journals, holds, sources, entitlements/payment, Audit và outbox cùng transaction. Audit/outbox lỗi thì mọi credit/record mới rollback.
- Same-key authorized replay giữ receipt lịch sử; different-key/concurrent retry dựa trên canonical unique facts và stable business refs, không double-capture/pay. Reconcile là trạng thái hiện hành, không dùng receipt lịch sử để che mismatch.
- Lỗi reconciliation rollback trước, sau đó ghi deduplicated FINANCE_ATTENTION + Audit trong transaction được ủy quyền riêng. Không tự khôi phục hold, xóa ledger hoặc sửa proof. Attention resolution/compensation cần workflow support được duyệt riêng.

Legacy capture/settlement vẫn bị chặn cho reviewed queues. HTTP create/join không đổi. Events là draft-local; worker transport/consumers chưa bật. Không ghi lại UID, IGN, legal text hoặc danh sách người nhận vào generic receipt/Audit/outbox.

## Kiểm thử / vận hành

- `npm test`: **212 Node tests** (181 API, 19 contracts, 5 migration runner, 5 Worker, 2 Realtime), không skip. Workspace typecheck/API build và contract lint đạt; 3 example-server warnings đã có vẫn còn.
- PostgreSQL 18 tách biệt: Foundation/Operator và regression audit **21/21**, assignment **28/28**, CCR-014 **15/15**, CCR-015 **16/16** đạt với migration 0028.
- Combined CCR-016/017/018: **41/41 subcases** (TAP 42 tính parent), gồm 8 ca finance mới: frozen prize/config drift, staff/MFA/strict DTO/start gates, atomic capture rollback/concurrent retry, allocation conservation, sanction lock race, blocked-recipient attention, exact starter/commission payment rollback/retry + paid completion, mutable hold/unexplained escrow mismatch. Không coi fixture match execution là chứng nhận readiness/start end-to-end.

Chạy Redis local, sau đó PostgreSQL tạm **55432 / `tournament_test`**:

```powershell
$env:RUN_LOCAL_REVIEWED_REGISTRATION = '1' # combined CCR-016/017/018
$env:RUN_LOCAL_ASSIGNMENT_INTEGRATION = '1'
$env:RUN_LOCAL_REGISTRATION_PREREQUISITES = '1'
$env:RUN_LOCAL_PRIVILEGED_ADMIN_INTEGRATION = '1'
$env:RUN_LOCAL_SLICES_ROLLOUT_AUDIT = '1'
$env:RUN_LOCAL_OPERATOR_INTEGRATION = '1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/test-isolated-postgres.ps1
```

Fixture chỉ có người dùng/quyền/số dư sandbox giả lập trong database thử nghiệm; không fake xác minh provider, không cấp quyền tài khoản thực. Script dừng PostgreSQL sau test và giữ temporary artifacts để kiểm tra. Không chạy `db:migrate` vào `tournament` thật trong slice này. Local readiness hiện yêu cầu tới **0028**.

Gate còn lại: unpaid-obligation/restriction workflow, readiness/attendance/start và scheduler/consumers; exception/no-show/DQ/incident financial corrections; BR/Swiss placement/finality; Admin UI integration và contract/co-review/HTTP rollout. Giữ provider/real money OFF và create/join khóa cho tới khi các gate liên quan hoàn tất.
