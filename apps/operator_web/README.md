# Operator Web

Local: `npm.cmd run dev:operator` → `http://127.0.0.1:4100`. Xem [Frontend Quickstart](../../docs/frontend/quickstart.md) và [API hub/SDK](../../docs/api/README.md). Các panel demo không chứng minh API đã nối hoặc Operator đã được cấp quyền.

Desktop-first Next.js/React/TypeScript dashboard dành cho Tournament Operator.

- `src/app/`: routing, layouts và bootstrap.
- `src/features/`: assignments, attention, check-in, match room, lobby, no-show, results, evidence và announcements.
- `src/components/`: generic presentation components.
- `src/lib/`: generated client integration và cross-cutting client utilities.
- `src/styles/`: tokens và global styling.

UI tối ưu live operations và exception handling; backend authorization theo assignment luôn là authority.

