import 'package:flutter/foundation.dart';

// Demo is opt-in at compile time and cannot be enabled in a release build.
const bool demoMode = !kReleaseMode &&
    bool.fromEnvironment('TOURNAMENT_DEMO', defaultValue: false);

enum RuntimeConnectionMode {
  unconnectedGate,
  liveApi,
  demoPreview,
}

class RuntimeSessionController extends ValueNotifier<RuntimeConnectionMode> {
  RuntimeSessionController()
      : super(
          demoMode
              ? RuntimeConnectionMode.demoPreview
              : RuntimeConnectionMode.unconnectedGate,
        );

  bool get isGateLocked => value == RuntimeConnectionMode.unconnectedGate;
  bool get isLiveApi => value == RuntimeConnectionMode.liveApi;
  bool get isDemoPreview => value == RuntimeConnectionMode.demoPreview;

  void enterLiveApi() {
    value = RuntimeConnectionMode.liveApi;
  }

  void enterDemoPreview() {
    if (!kReleaseMode) {
      value = RuntimeConnectionMode.demoPreview;
    }
  }

  void resetToGate() {
    value = demoMode
        ? RuntimeConnectionMode.demoPreview
        : RuntimeConnectionMode.unconnectedGate;
  }
}

final RuntimeSessionController runtimeSession = RuntimeSessionController();

/// True only when compile-time `TOURNAMENT_DEMO=true` or the user explicitly entered Demo Preview.
bool get isEffectiveDemoMode => demoMode || runtimeSession.isDemoPreview;
