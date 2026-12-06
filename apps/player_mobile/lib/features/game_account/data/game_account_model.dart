/// Model representing an available esports game catalog item
class GameCatalogModel {
  final String id;
  final String code;
  final String name;
  final List<GameServerConfig> servers;

  const GameCatalogModel({
    required this.id,
    required this.code,
    required this.name,
    required this.servers,
  });

  factory GameCatalogModel.fromJson(Map<String, dynamic> json) {
    final rawServers = json['servers'] as List? ?? [];
    return GameCatalogModel(
      id: json['id'] as String? ?? '',
      code: json['code'] as String? ?? '',
      name: json['name'] as String? ?? '',
      servers: rawServers
          .map((s) => GameServerConfig.fromJson(Map<String, dynamic>.from(s as Map)))
          .toList(),
    );
  }
}

class GameServerConfig {
  final String server;
  final String identifierKind; // 'DECIMAL' or 'ASCII_TOKEN'
  final String policyVersion;

  const GameServerConfig({
    required this.server,
    required this.identifierKind,
    required this.policyVersion,
  });

  factory GameServerConfig.fromJson(Map<String, dynamic> json) {
    return GameServerConfig(
      server: json['server'] as String? ?? 'VN',
      identifierKind: json['identifier_kind'] as String? ?? 'ASCII_TOKEN',
      policyVersion: json['policy_version'] as String? ?? 'v1',
    );
  }
}

/// Model representing a player's linked game account
class GameAccountModel {
  final String id;
  final String gameId;
  final String gameCode;
  final String server;
  final String uid;
  final String ign;
  final String verificationState;
  final int revision;
  final DateTime? createdAt;

  const GameAccountModel({
    required this.id,
    required this.gameId,
    required this.gameCode,
    required this.server,
    required this.uid,
    required this.ign,
    required this.verificationState,
    required this.revision,
    this.createdAt,
  });

  factory GameAccountModel.fromJson(Map<String, dynamic> json, {String? defaultGameCode}) {
    return GameAccountModel(
      id: json['id'] as String? ?? '',
      gameId: json['game_id'] as String? ?? json['gameId'] as String? ?? '',
      gameCode: json['gameCode'] as String? ?? defaultGameCode ?? 'AOV',
      server: json['server'] as String? ?? 'VN',
      uid: json['uid'] as String? ?? '',
      ign: json['ign'] as String? ?? '',
      verificationState: json['verification_state'] as String? ?? 'UNVERIFIED',
      revision: (json['revision'] as num?)?.toInt() ?? 0,
      createdAt: json['created_at'] != null ? DateTime.tryParse(json['created_at'].toString()) : null,
    );
  }
}
