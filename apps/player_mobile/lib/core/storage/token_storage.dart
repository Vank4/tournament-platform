import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Secure token & credentials storage with in-memory fallback for desktop & testing
class TokenStorage {
  static final TokenStorage _instance = TokenStorage._internal();
  factory TokenStorage() => _instance;
  TokenStorage._internal();

  final FlutterSecureStorage _secureStorage = const FlutterSecureStorage();
  
  static const String _keyAccessToken = 'tournament_player_access_token';
  static const String _keyRefreshToken = 'tournament_player_refresh_token';
  static const String _keyUserId = 'tournament_player_user_id';
  static const String _keyUsername = 'tournament_player_username';

  // In-memory fallback cache
  final Map<String, String> _memoryCache = {};

  Future<void> saveTokens({
    required String accessToken,
    String? refreshToken,
    String? userId,
    String? username,
  }) async {
    _memoryCache[_keyAccessToken] = accessToken;
    if (refreshToken != null) _memoryCache[_keyRefreshToken] = refreshToken;
    if (userId != null) _memoryCache[_keyUserId] = userId;
    if (username != null) _memoryCache[_keyUsername] = username;

    try {
      await _secureStorage.write(key: _keyAccessToken, value: accessToken);
      if (refreshToken != null) {
        await _secureStorage.write(key: _keyRefreshToken, value: refreshToken);
      }
      if (userId != null) {
        await _secureStorage.write(key: _keyUserId, value: userId);
      }
      if (username != null) {
        await _secureStorage.write(key: _keyUsername, value: username);
      }
    } catch (e) {
      debugPrint('[TokenStorage] Notice: using memory fallback storage: $e');
    }
  }

  Future<String?> getAccessToken() async {
    if (_memoryCache.containsKey(_keyAccessToken)) {
      return _memoryCache[_keyAccessToken];
    }
    try {
      final token = await _secureStorage.read(key: _keyAccessToken);
      if (token != null) _memoryCache[_keyAccessToken] = token;
      return token;
    } catch (_) {
      return null;
    }
  }

  Future<String?> getRefreshToken() async {
    if (_memoryCache.containsKey(_keyRefreshToken)) {
      return _memoryCache[_keyRefreshToken];
    }
    try {
      final token = await _secureStorage.read(key: _keyRefreshToken);
      if (token != null) _memoryCache[_keyRefreshToken] = token;
      return token;
    } catch (_) {
      return null;
    }
  }

  Future<String?> getUserId() async {
    if (_memoryCache.containsKey(_keyUserId)) {
      return _memoryCache[_keyUserId];
    }
    try {
      final id = await _secureStorage.read(key: _keyUserId);
      if (id != null) _memoryCache[_keyUserId] = id;
      return id;
    } catch (_) {
      return null;
    }
  }

  Future<String?> getUsername() async {
    if (_memoryCache.containsKey(_keyUsername)) {
      return _memoryCache[_keyUsername];
    }
    try {
      final name = await _secureStorage.read(key: _keyUsername);
      if (name != null) _memoryCache[_keyUsername] = name;
      return name;
    } catch (_) {
      return null;
    }
  }

  Future<void> clear() async {
    _memoryCache.clear();
    try {
      await _secureStorage.deleteAll();
    } catch (_) {
      // Memory cleared is sufficient for fallback
    }
  }
}
