import 'package:flutter/foundation.dart';
import '../../../app/runtime_mode.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/api_constants.dart';
import 'game_account_model.dart';

/// Repository for managing supported games catalog and player's linked game identities
class GameAccountRepository {
  final ApiClient _api = ApiClient();

  static final List<GameAccountModel> _fallbackAccounts = [
    const GameAccountModel(
      id: 'acc-aov-01',
      gameId: '11111111-0000-4000-8000-000000000001',
      gameCode: 'AOV',
      server: 'VN',
      uid: '2881928412',
      ign: 'BângGG',
      verificationState: 'VERIFIED',
      revision: 1,
    ),
    const GameAccountModel(
      id: 'acc-ff-02',
      gameId: '22222222-0000-4000-8000-000000000001',
      gameCode: 'FREE_FIRE',
      server: 'VN',
      uid: '77291048',
      ign: 'SGP_Bang',
      verificationState: 'VERIFIED',
      revision: 1,
    ),
  ];

  static final List<GameCatalogModel> _fallbackGames = [
    const GameCatalogModel(
      id: '11111111-0000-4000-8000-000000000001',
      code: 'AOV',
      name: 'Liên Quân Mobile',
      servers: [GameServerConfig(server: 'VN', identifierKind: 'ASCII_TOKEN', policyVersion: 'v1')],
    ),
    const GameCatalogModel(
      id: '22222222-0000-4000-8000-000000000001',
      code: 'FREE_FIRE',
      name: 'Free Fire',
      servers: [GameServerConfig(server: 'VN', identifierKind: 'DECIMAL', policyVersion: 'v1')],
    ),
  ];

  /// Fetch supported games catalog with server policies
  Future<List<GameCatalogModel>> getGames() async {
    try {
      final res = await _api.get(ApiConstants.games);
      if (res.statusCode == 200 && res.data is Map) {
        final body = res.data as Map;
        final rawList = body['data'];
        if (rawList is List) {
          return rawList.map((g) => GameCatalogModel.fromJson(Map<String, dynamic>.from(g as Map))).toList();
        }
      }
    } catch (e) {
      debugPrint('[GameAccountRepository] Failed to fetch games catalog ($e)');
    }
    return isEffectiveDemoMode ? _fallbackGames : const [];
  }

  /// Fetch the authenticated player's linked game accounts
  Future<List<GameAccountModel>> getMyAccounts() async {
    try {
      final res = await _api.get(ApiConstants.myGameAccounts);
      if (res.statusCode == 200 && res.data is Map) {
        final body = res.data as Map;
        final rawList = body['data'];
        if (rawList is List) {
          if (rawList.isEmpty) return [];
          return rawList.map((a) => GameAccountModel.fromJson(Map<String, dynamic>.from(a as Map))).toList();
        }
      }
    } catch (e) {
      debugPrint('[GameAccountRepository] Failed to fetch linked accounts ($e)');
    }
    return isEffectiveDemoMode ? _fallbackAccounts : const [];
  }

  /// Link a new verified game account with UID and IGN
  Future<bool> linkAccount({
    required String gameId,
    required String server,
    required String uid,
    required String ign,
  }) async {
    try {
      final res = await _api.post(
        ApiConstants.myGameAccounts,
        data: {
          'game_id': gameId,
          'server': server,
          'uid': uid,
          'ign': ign,
        },
      );
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (e) {
      debugPrint('[GameAccountRepository] Failed to link account: $e');
      return false;
    }
  }
}
