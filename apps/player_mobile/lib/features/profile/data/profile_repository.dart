import 'package:flutter/foundation.dart';
import '../../../app/runtime_mode.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/api_constants.dart';
import '../../../core/storage/token_storage.dart';
import 'profile_model.dart';

/// Repository for authenticating player and loading profile credentials
class ProfileRepository {
  final ApiClient _api = ApiClient();
  final TokenStorage _tokenStorage = TokenStorage();

  static const PlayerProfileModel _unconnectedProfile = PlayerProfileModel(
    id: 'UNVERIFIED',
    email: '',
    username: 'Chưa xác thực',
    emailVerified: false,
    accountStatus: 'UNAUTHENTICATED',
  );

  static const PlayerProfileModel _fallbackProfile = PlayerProfileModel(
    id: 'USR-99201',
    email: 'player@tournament.local',
    username: 'Lai Bâng',
    emailVerified: true,
    accountStatus: 'ACTIVE',
  );

  /// Fetch the current player's profile
  Future<PlayerProfileModel> getProfile() async {
    try {
      final res = await _api.get(ApiConstants.me);
      if (res.statusCode == 200 && res.data is Map) {
        final body = res.data as Map;
        final rawData = body['data'];
        if (rawData is Map) {
          final profile = PlayerProfileModel.fromJson(Map<String, dynamic>.from(rawData));
          await _tokenStorage.saveTokens(
            accessToken: await _tokenStorage.getAccessToken() ?? '',
            userId: profile.id,
            username: profile.username,
          );
          return profile;
        }
      }
    } catch (e) {
      debugPrint('[ProfileRepository] Failed to read profile ($e)');
    }
    return isEffectiveDemoMode ? _fallbackProfile : _unconnectedProfile;
  }

  /// Log in with email and password, saving tokens securely
  Future<bool> login(String email, String password) async {
    try {
      final res = await _api.post(
        ApiConstants.login,
        data: {'email': email, 'password': password},
      );
      if (res.statusCode == 200 && res.data is Map) {
        final body = res.data as Map;
        final data = body['data'] as Map?;
        final token = data?['access_token']?.toString();
        final refresh = data?['refresh_token']?.toString();
        if (token != null) {
          await _tokenStorage.saveTokens(
            accessToken: token,
            refreshToken: refresh,
          );
          return true;
        }
      }
    } catch (e) {
      debugPrint('[ProfileRepository] Login failed: $e');
    }
    return false;
  }

  /// Register a new player account
  Future<bool> register(String email, String password, String username) async {
    try {
      final res = await _api.post(
        ApiConstants.register,
        data: {
          'email': email,
          'password': password,
          'username': username,
        },
      );
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (e) {
      debugPrint('[ProfileRepository] Registration failed: $e');
      return false;
    }
  }

  /// Logout and clear saved tokens
  Future<void> logout() async {
    try {
      await _api.post('/auth/logout', data: {});
    } catch (_) {}
    await _tokenStorage.clear();
    runtimeSession.resetToGate();
  }
}
