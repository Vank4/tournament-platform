# Player Mobile

Flutter/Dart application cho Player và Captain, dùng chung codebase Android/iOS. Android là target phát triển Alpha chính; Linux/macOS/Web/Windows hiện ngoài release scope.

## Source layout

- `lib/app/`: app bootstrap, router và global composition.
- `lib/core/`: API, auth, config, errors, realtime, secure storage, theme và utilities.
- `lib/features/`: feature-first business UI/state/repository boundaries.
- `lib/shared/`: widgets, animations và extensions thực sự generic.

Baseline: Riverpod, Dio, `go_router`, `flutter_secure_storage`, WebSocket, Rive và optional Lottie. Generated Dart client phải đến từ `docs/api/openapi.yaml`.

Client không tự quyết eligibility, Wallet, queue phase, result finality, bracket hoặc authorization.

