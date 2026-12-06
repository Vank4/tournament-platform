/// Model representing a tournament instance from PostgreSQL
class TournamentModel {
  final String id;
  final int instanceNo;
  final String title;
  final String game;
  final String gameCode;
  final String format;
  final int prizePool;
  final int entryFee;
  final int currentEntries;
  final int maxEntries;
  final String status;
  final String phase;
  final DateTime startsAt;
  final DateTime? opensAt;
  final DateTime? finalLockAt;

  const TournamentModel({
    required this.id,
    required this.instanceNo,
    required this.title,
    required this.game,
    required this.gameCode,
    required this.format,
    required this.prizePool,
    required this.entryFee,
    required this.currentEntries,
    required this.maxEntries,
    required this.status,
    required this.phase,
    required this.startsAt,
    this.opensAt,
    this.finalLockAt,
  });

  static int _parseInt(dynamic value, int fallback) {
    if (value == null) return fallback;
    if (value is num) return value.toInt();
    final parsed = double.tryParse(value.toString().trim());
    return parsed != null ? parsed.round() : fallback;
  }

  static String _normalizeFormatLabel(String rawFormat, String gameCode) {
    final upper = rawFormat.trim().toUpperCase();
    if (upper == 'SINGLE_ELIMINATION_5V5' || upper == 'SINGLE_ELIMINATION') {
      return '5v5 • Single Elimination';
    }
    if (upper == 'BATTLE_ROYALE_SQUAD' || upper == 'BR_SQUAD') {
      return 'Battle Royale Squad (12 Squads)';
    }
    if (upper == 'CLASH_SQUAD_4V4') {
      return '4v4 • Clash Squad';
    }
    if (rawFormat.trim().isNotEmpty) return rawFormat;
    return gameCode.toUpperCase().contains('FREE')
        ? 'Battle Royale Squad (12 Squads)'
        : '5v5 • Single Elimination';
  }

  factory TournamentModel.fromJson(Map<String, dynamic> json) {
    final rawGameCode = (json['gameCode'] ?? json['game_code'] ?? 'AOV').toString();
    final rawFormat = (json['format'] ?? json['format_code'] ?? '').toString();

    return TournamentModel(
      id: (json['id'] ?? '').toString(),
      instanceNo: _parseInt(json['instanceNo'] ?? json['instance_no'], 1),
      title: (json['title'] ?? json['name'] ?? 'Giải đấu Thể thao Điện tử').toString(),
      game: (json['game'] ?? json['game_name'] ?? 'Liên Quân Mobile').toString(),
      gameCode: rawGameCode,
      format: _normalizeFormatLabel(rawFormat, rawGameCode),
      prizePool: _parseInt(json['prizePool'] ?? json['prize_pool_v'], 800),
      entryFee: _parseInt(json['entryFee'] ?? json['entry_fee_v'], 10),
      currentEntries: _parseInt(json['currentEntries'] ?? json['current_entries'], 0),
      maxEntries: _parseInt(json['maxEntries'] ?? json['max_entries'], 16),
      status: (json['status'] ?? json['state'] ?? 'OPEN').toString(),
      phase: (json['phase'] ?? json['lifecycle_phase'] ?? 'FORMATION_OPEN').toString(),
      startsAt: (json['startsAt'] ?? json['starts_at']) != null
          ? DateTime.tryParse((json['startsAt'] ?? json['starts_at']).toString()) ?? DateTime.now()
          : DateTime.now(),
      opensAt: (json['opensAt'] ?? json['opens_at']) != null
          ? DateTime.tryParse((json['opensAt'] ?? json['opens_at']).toString())
          : null,
      finalLockAt: (json['finalLockAt'] ?? json['final_lock_at']) != null
          ? DateTime.tryParse((json['finalLockAt'] ?? json['final_lock_at']).toString())
          : null,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'title': title,
      'game': game,
      'gameCode': gameCode,
      'format': format,
      'prizePool': prizePool,
      'entryFee': entryFee,
      'currentEntries': currentEntries,
      'maxEntries': maxEntries,
      'status': status,
      'phase': phase,
      'startsAt': startsAt.toIso8601String(),
    };
  }
}
