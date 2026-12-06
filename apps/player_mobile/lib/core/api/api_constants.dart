import 'package:flutter/foundation.dart';

/// Configuration constants for Tournament Platform Mobile API
class ApiConstants {
  ApiConstants._();

  /// Default API base URL with auto-detection for platform
  static String get baseUrl {
    const fromEnv = String.fromEnvironment('API_BASE_URL');
    if (fromEnv.isNotEmpty) return fromEnv;

    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      // Android emulator loopback alias
      return 'http://10.0.2.2:3000/api/v1';
    }
    // Desktop (Windows/macOS/Linux), iOS simulator, and Web
    return 'http://127.0.0.1:3000/api/v1';
  }

  // Auth endpoints
  static const String login = '/auth/login';
  static const String register = '/auth/register';
  static const String me = '/users/me';

  // Tournament endpoints
  static const String tournaments = '/tournaments';
  static String tournamentDetail(String id) => '/tournaments/instances/$id';
  static String tournamentAttendance(String id) => '/tournaments/instances/$id/attendance';
  static String tournamentCheckIn(String id) => '/tournaments/instances/$id/attendance/check-in';

  // Game Account endpoints
  static const String games = '/games';
  static const String myGameAccounts = '/users/me/game-accounts';
  static String gameAccountDetail(String id) => '/users/me/game-accounts/$id';

  // Wallet endpoints
  static const String wallet = '/wallet';
  static const String walletLedger = '/wallet/ledger';
}
