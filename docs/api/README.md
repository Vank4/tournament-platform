# API Integration Hub

Điểm bắt đầu cho frontend: [Frontend Quickstart & Local Setup](../frontend/quickstart.md). Baseline System/Backend/Frontend **v2.5**, tiến độ **30/10/2026**, [CCR-020](proposals/CCR-020-frontend-integration-tooling.md). **Không phải chứng nhận production.**

[CCR-030: 10 query thuộc 8 nhóm backoffice](../frontend/backoffice-queries.md) đã có route/SDK. [CCR-031–034](../security/local-reviewed-results.md) bổ sung BR có policy gốc được duyệt, HTTP khiếu nại, head results và thống kê từ FINAL. BR legacy vẫn chỉ đọc; SLA vẫn chưa có dữ liệu đo.

CCR-035–040 thêm case queue/phân trang bằng chứng, kế hoạch bù nghĩa vụ sau quyết toán, correction kết quả miễn phí và 5 GET Tournament. `GET /tournaments` dùng decimal-string V, format code và dữ liệu cấu hình thật; frontend cần cập nhật formatter. SDK không cấp quyền chi tiền/PLAYER_FAULT. [Phạm vi mới và các gate](../security/local-reviewed-results.md).

[CCR-042](proposals/CCR-042-legacy-route-review.md) ghi nhận rà soát đủ [38 route legacy](legacy-route-review.json), khóa đường ghi tiền cũ và siết quyền đọc quyết toán. [CCR-043](proposals/CCR-043-paid-result-correction-assessment.md) bổ sung đánh giá chênh lệch thưởng cho đề xuất sửa kết quả trận chung kết có phí; đây là read-only, luôn `execution_allowed=false`. Paid correction approval và payout chưa được mở.

**04/11 — [CCR-044](proposals/CCR-044-legacy-state-integrity.md)/[CCR-045](proposals/CCR-045-paid-correction-funded-plan.md):** chặn legacy auto-DQ, khôi phục account mù và season finality thiếu nguồn; bảo vệ snapshot/frozen ranking bằng SQL. Ba API kế hoạch bù cho phép chọn nguồn PLATFORM cùng instance, duyệt ngân sách độc lập và giải phóng budget. Chỉ metadata, luôn `execution_allowed=false`; chưa có lệnh chi bù. Nguồn khác/chi tiền/PUSH thật vẫn cần điều kiện riêng.

[CCR-028](../security/local-exception-postgres.md) nối adapter PostgreSQL bằng service nội bộ, không thêm route execution/correction vào SDK. Contract đọc nghĩa vụ/collection bổ sung `WAIVED`/`ADJUSTED` cùng số được miễn/hoàn; không được diễn giải thành tiền đã thu hay quyền chi thưởng. Genuine proof ingestion vẫn chưa bật.

## Một đầu mối, hai mức thẩm quyền

| Artifact | Dùng để làm gì |
| --- | --- |
| [openapi.yaml](openapi.yaml) | Contract bootstrap đã công bố; hiện chỉ health/live/ready. Không ghi đè bằng các proposal. |
| [frontend-sources.json](frontend-sources.json) | Manifest nguồn local được chọn, winner khi trùng route, loại trừ và lý do. Sửa nguồn/CCR trước, không sửa generated output. |
| [generated/openapi.local.json](generated/openapi.local.json) | Bundle OpenAPI 3.1 độc lập: **139 operations** = 3 bootstrap + 136 draft-local experimental. Refs đã đóng gói; schema/security có namespace riêng. |
| [generated/catalog.json](generated/catalog.json) | **191 operations** đã đối chiếu: 139 đưa vào bundle/SDK, **52 excluded**; mỗi operation giữ source/status/reason/superseded contracts. |
| [generated/http-coverage.json](generated/http-coverage.json) | **190 HTTP operations**, 190 khớp catalog, **0 chưa catalogued**; **51 HTTP excluded**, trong đó **38 legacy quarantine** đã capture metadata/DTO và có finding từng route. Rà soát không đồng nghĩa đã sửa hết hoặc chứng nhận tích hợp. |
| [packages/api-contracts](../../packages/api-contracts/README.md) | SDK TypeScript có typed fetch + generated types. Dùng chung Admin/Operator; chưa có generated Dart SDK. |

`int-001-*` và CCR cũ có thể được dùng làm supporting schema nhưng không tự trở thành route integration. Các contract local vẫn ở `proposals/`; bundle là **derived view**, không nâng chúng thành approved. Không phải mọi chức năng mô tả trong System Spec đã có HTTP API.

## Swagger UI cục bộ

Từ root, sau `npm.cmd ci`:

```powershell
npm.cmd run api:docs
```

Mở **http://127.0.0.1:3300**. Chọn “LOCAL integration — experimental” hoặc “Approved bootstrap ONLY”. Thanh tìm kiếm lọc theo route/nhóm; mở operation để đọc body/headers/responses; schemas nằm cuối trang. Link inventory giúp kiểm tra route bị khóa; `/http-coverage.json` liệt kê phần chưa có contract.

UI chỉ bind loopback, dùng asset trong `node_modules`, **không CDN/online validator**, không lưu Authorization. **Try it out được tắt chủ động** để tránh thao tác staff/finance ngoài ý muốn; đây là trình đọc contract, không phải backend proxy. Dùng SDK hoặc công cụ HTTP cục bộ với session riêng để kiểm thử. Cổng 3300 **không phải API base URL**. Đổi cổng docs bằng `$env:API_DOCS_PORT='3301'` trước khi chạy nếu cần; không kill process chưa rõ chủ sở hữu.

## Sinh và kiểm tra contract/SDK

```powershell
npm.cmd run api:generate
npm.cmd run api:check
npm.cmd run contracts:lint
npm.cmd run typecheck
```

Generator không kết nối DB, không seed/grant, không khởi động API và không đọc `.env`. Output xác định, không timestamp ngẫu nhiên. `api:check` bắt drift, reference hỏng, thiếu source winner, contract local không có controller, và kiểm tra server docs. Toolchain generator TypeScript 5 được cô lập ở `tools/api-tooling`; ứng dụng giữ TypeScript 7. Không dùng `--force`/`--legacy-peer-deps` để ép tương thích.

Khi sửa contract: cập nhật CCR/source → manifest/source winner/exclusion nếu cần → `api:generate` → `api:check`/typecheck/tests → review thay đổi generated artifacts cùng code. 38 route legacy quarantine vẫn excluded khỏi SDK; cần review từng route với backend trước khi nối. Catalogued không đồng nghĩa đã được duyệt hay HTTP handler đã bị vô hiệu hóa.

## Trạng thái tích hợp hiện tại

| Nhóm | Có thể làm cục bộ | Điều kiện/giới hạn |
| --- | --- | --- |
| Identity/session | Register → Mailpit verify → login → me → refresh/logout | Local Auth bật, PostgreSQL/Redis/Mailpit; refresh single-flight, không dùng token giả. |
| Rules/GameAccount/Wallet | Read/accept current rules, own game accounts, zero-wallet/read ledger | Policy/game config hợp lệ, account ownership, exact version/hash/revision. Không có public funding API. |
| Operator/qualification/assignment | Nối theo các route có trong bundle | Backend cấp capability + MFA, policy/qualification hợp lệ. Required verification không tự pass khi chưa có provider. |
| Reviewed policy/terms/lifecycle | Author/reviewer riêng, publish/accept terms, leave, approve/lock/cancel/finalize/complete | Nguồn canonical và các gate vẫn áp; start/readiness/no-show/scheduler chưa đầy đủ. |
| Sandbox settlement | Capture/allocate/settle/reconcile trong phạm vi đã hỗ trợ | FAKE_V; reviewed fixed prizes/full roster; financial proof. Không là payout tiền thật. |
| Participation restrictions | Read own reasons/debts/payment; staff scope authoring | Không có production obligation producer. Debt fixtures chỉ trong isolated tests. |
| Readiness CCR-021 | Own response + assigned Operator attention; notification intents | Cần original reviewed readiness policy; không là check-in/no-show. Chưa bật delivery/scheduler. [Guide](../security/local-readiness.md). |
| Create/join/eligibility proposal | **Không nối như happy path** | Create/join HTTP vẫn `REGISTRATION_CONTRACT_NOT_READY`; eligibility proposal chưa có controller. |
| Reward progress/claim/season finance/tax/payout | **Không tích hợp thành công giả** | Excluded theo catalog: canonical source/provider chưa có. |
| Legacy profile/match/community/leaderboard routes ngoài catalog | Chưa được SDK này chứng nhận | Xem coverage inventory; cần đối chiếu source/authorization/schema trước. |

## Quy ước frontend bắt buộc

- Base URL REST: `http://127.0.0.1:3000/api/v1`; path SDK **không lặp `/api/v1`**. Không nối endpoint bằng tên component/FSL.
- JSON success thông thường `{success:true,data,meta}`; lỗi `{success:false,error:{code,message},meta}`. Health là ngoại lệ raw object; đọc schema từng route. `meta` có request/correlation ID, không dùng chúng làm quyền truy cập.
- Money là decimal **string**; không `parseFloat`, không tính tiền/eligibility/hold/result finality ở client. Thời gian ISO UTC, chỉ format theo locale; server quyết định deadline.
- `Idempotency-Key` là header và **chỉ bắt buộc khi operation khai báo**. Tạo một key cho một ý định; retry cùng payload dùng lại key. Không tự retry mutation bằng key mới. SDK không auto-retry hoặc auto-refresh.
- Bearer access token không prefix trong callback SDK; refresh token không đặt Authorization. Không token/password/MFA secret trong URL, console, telemetry, Git, localStorage ví dụ hay NEXT_PUBLIC env. Production session storage cần contract/security review riêng.
- 401: xử lý refresh single-flight một lần hoặc về login; 403: quyền/MFA/account, không tự nâng quyền; 409: refetch conflict; 422: hiển thị business reason, không bypass; 429: dừng lặp; 503: dependency/gate, không chuyển sang mock để báo thành công.
- Staff Rules Admin, Operator reviewer và local staff capability là **các quyền khác nhau**. Tài khoản Player hoặc UI có tab Admin không chứng minh có quyền; không sửa SQL/claim/JWT để vượt gate.

## Nguồn công cụ và release caveat

[openapi-typescript/openapi-fetch](https://openapi-ts.dev/openapi-fetch/) cung cấp type generation và typed fetch; [Swagger UI configuration](https://swagger.io/docs/open-source-tools/swagger-ui/usage/configuration/) mô tả validator/authorization/Try-it-out. Cấu hình repo đã tắt validator ngoài, token persistence và submit methods.

Online npm audit ngày 24/10 ghi nhận **7 cảnh báo dependency nền hiện có** (1 critical, 5 high, 1 moderate; Next/Nest và các dependency liên quan/Nodemailer), không thuộc ba thư viện tooling mới. Không chạy `audit fix --force` hoặc tự đổi major trong task tài liệu. Chưa chứng nhận production/security rollout; cần task nâng cấp/đối chiếu riêng. Audit offline có thể thiếu advisory, không dùng kết quả offline “0” để kết luận an toàn.
