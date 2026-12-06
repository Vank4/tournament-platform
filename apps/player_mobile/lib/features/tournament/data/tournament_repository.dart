import 'package:flutter/foundation.dart';
import '../../../app/runtime_mode.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/api_constants.dart';
import 'tournament_model.dart';

/// Repository for tournament discovery and detail retrieval
class TournamentRepository {
  final ApiClient _api = ApiClient();

  /// Fallback demo tournaments for offline or disconnected resilience
  static final List<TournamentModel> _fallbackTournaments = [
    TournamentModel(
      id: '66666666-0000-4000-8000-000000000001',
      instanceNo: 1,
      title: 'LIÊN QUÂN CỘNG ĐỒNG - MÙA 1 (TUẦN 2)',
      game: 'Liên Quân Mobile',
      gameCode: 'AOV',
      format: '5v5 • Single Elimination (16 Đội)',
      prizePool: 800,
      entryFee: 10,
      currentEntries: 14,
      maxEntries: 16,
      status: 'OPEN',
      phase: 'CONSOLIDATION',
      startsAt: DateTime.now().add(const Duration(hours: 3)),
    ),
    TournamentModel(
      id: '66666666-0000-4000-8000-000000000002',
      instanceNo: 2,
      title: 'FREE FIRE SINH TỒN AO LÀNG S1',
      game: 'Free Fire',
      gameCode: 'FREE_FIRE',
      format: 'Battle Royale Squad (12 Squads)',
      prizePool: 600,
      entryFee: 15,
      currentEntries: 12,
      maxEntries: 12,
      status: 'ROSTER_LOCKED',
      phase: 'ROSTER_LOCKED',
      startsAt: DateTime.now().add(const Duration(hours: 5)),
    ),
  ];

  /// Fetch active and scheduled tournaments from PostgreSQL database
  Future<List<TournamentModel>> getTournaments() async {
    try {
      final res = await _api.get(ApiConstants.tournaments);
      if (res.statusCode == 200 && res.data is Map) {
        final body = res.data as Map;
        final rawList = body['data'];
        if (rawList is List) {
          return rawList
              .whereType<Map>()
              .map((item) => TournamentModel.fromJson(Map<String, dynamic>.from(item)))
              .toList();
        }
        if (rawList is Map && rawList['items'] is List) {
          final items = rawList['items'] as List;
          return items
              .whereType<Map>()
              .map((item) => TournamentModel.fromJson(Map<String, dynamic>.from(item)))
              .toList();
        }
      }
    } catch (e) {
      debugPrint('[TournamentRepository] Network notice ($e)');
    }
    return isEffectiveDemoMode ? _fallbackTournaments : const [];
  }

  /// Find a specific tournament instance by ID
  Future<TournamentModel?> getTournamentById(String id) async {
    final list = await getTournaments();
    for (final tournament in list) {
      if (tournament.id == id) {
        return tournament;
      }
    }
    return null;
  }
}
