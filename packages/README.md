# Shared Packages

Thư mục `packages/` dành cho những package dùng chung có ownership và dependency rõ ràng. Không đưa business logic đặc thù của một module vào đây chỉ để tái sử dụng tiện lợi.

## Cấu trúc dự kiến

```text
packages/
├── api-contracts/          # TypeScript client/types sinh từ OpenAPI
├── event-contracts/        # Event names, schemas và versions dùng chung
├── ts-config/              # TypeScript configuration dùng chung
├── eslint-config/          # Lint configuration dùng chung
└── design_system/          # Flutter-native Esports UI tokens/components
```

Chỉ tạo package khi có ít nhất hai consumer thực tế hoặc cần một contract độc lập. Code chỉ phục vụ một feature nên nằm trong feature/module sở hữu nó.

## Quy tắc phụ thuộc

- Generated TypeScript API client chỉ được tạo từ `docs/api/openapi.yaml` hoặc artifact CI.
- Flutter sinh Dart client độc lập từ cùng OpenAPI source; không sử dụng TypeScript package.
- Event contracts phải được sinh hoặc xác thực từ `docs/events/event-registry.yaml`.
- Không sửa thủ công generated models/types.
- Contract package không phụ thuộc UI framework, database ORM hoặc vendor SDK.
- Domain module không import Flutter, HTTP framework, PostgreSQL driver, Redis, Firebase hoặc payment SDK.
- Adapter/infrastructure triển khai các port do application/domain định nghĩa.
- UI có thể map generated DTO sang view model riêng; component không gọi HTTP trực tiếp.

## Versioning và thay đổi contract

- Breaking change cần CCR và kế hoạch tương thích hoặc version bump.
- Event schema phải giữ `event_version`.
- Không đổi tên enum/state âm thầm.
- Cùng một idempotency key với payload khác phải trả `IDEMPOTENCY_KEY_REUSED`.
- Mock và fixtures phải sinh hoặc bám sát OpenAPI examples, không tạo schema song song.

`design_system` hiện là Flutter package chứa Esports UI tokens. Các contract/tooling package còn lại được hiện thực dần theo vertical slice sau khi OpenAPI/Event Registry baseline được khóa.

