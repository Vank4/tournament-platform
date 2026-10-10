# Realtime

WebSocket gateway cho authenticated subscriptions và semantic event fan-out.

- `src/gateways/`: connection/channel gateways.
- `src/auth/`: connection và resource subscription authorization.
- `src/subscriptions/`: channel membership/presence.
- `src/shared/`: event transport và observability.

Realtime không phải source of truth. Client phải refetch REST khi reconnect hoặc phát hiện aggregate-version gap.

