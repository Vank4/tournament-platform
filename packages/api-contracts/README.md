# API Contracts

SDK TypeScript tập trung cho frontend local; [API Hub](../../docs/api/README.md) · [Quickstart](../../docs/frontend/quickstart.md). Source authority vẫn là bootstrap OpenAPI + các CCR được chọn trong `docs/api/frontend-sources.json`; generated view không là production approval.

```typescript
import {createTournamentClient} from '@tournament/api-contracts';
const api = createTournamentClient({
  baseUrl: 'http://127.0.0.1:3000/api/v1',
  getAccessToken: () => sessionAccessToken, // memory, không prefix Bearer
});
const profile = await api.GET('/users/me');
```

Root commands: `npm.cmd run api:generate`, `npm.cmd run api:check`, `npm.cmd run typecheck --workspace @tournament/api-contracts`. `src/generated/local.ts` được sinh tự động, không edit tay. `src/index.ts` là wrapper handwritten có chủ đích, không được generator ghi đè. Các web apps đã khai báo workspace dependency và transpilation; chưa tự thay mọi mock panel thành API thật.

98 operations có types, gồm CCR-026 future walkover prize plan; 13 gated/contract-only operations không có trong SDK paths, gồm 2 caller-selected stats mutations đã khóa. 44 controller operations chưa catalogued không tự được chứng nhận. `params.path/query/header` và body tuân theo schema từng operation. Mutation Idempotency-Key chỉ áp dụng khi contract yêu cầu. Errors được trả nguyên trạng cho caller, không auto-refresh/retry. Cần single-flight refresh và user-bound cache ở application layer. PLAYER_FAULT vẫn chặn do chưa có PUSH; prize plan payout_authorized:false, no-show proof financial_finality:false, không là full completion. `/wallet/ledger` purpose union gồm no-show/penalty/tournament journals, không suy diễn mọi entry là funding.

Client chỉ nhận loopback HTTP `/api/v1`, không URL chứa credential/query/hash; credentials omitted, redirect error, no-store. Không lưu token hay log PII. Không tạo global mutable token instance dùng chung giữa users trên server/SSR. Package exports TypeScript source dành cho monorepo; chưa là gói npm phát hành hay compiled distribution cho dự án ngoài.

Toolchain generator ở `tools/api-tooling` dùng TypeScript 5 tương thích peer dependency; application TypeScript 7 giữ nguyên. Flutter dùng cùng OpenAPI làm contract, **chưa có generated Dart SDK hoặc REST wiring**; không tuyên bố API integration chỉ từ demo UI.

