import 'package:flutter/material.dart';

/// Trạng thái kết toán của Bảng Xếp Hạng Mùa Giải (Dev §18.2)
enum LeaderboardSeasonStatus {
  active,
  frozen,
  finalized,
}

extension LeaderboardSeasonStatusX on LeaderboardSeasonStatus {
  String get label {
    switch (this) {
      case LeaderboardSeasonStatus.active:
        return 'MÙA GIẢI ĐANG DIỄN RA (ACTIVE)';
      case LeaderboardSeasonStatus.frozen:
        return 'TẠM KHÓA CHỜ RÀ SOÁT (FROZEN)';
      case LeaderboardSeasonStatus.finalized:
        return 'KẾT TOÁN CHÍNH THỨC (FINAL)';
    }
  }

  Color get color {
    switch (this) {
      case LeaderboardSeasonStatus.active:
        return const Color(0xFF22C55E); // Green
      case LeaderboardSeasonStatus.frozen:
        return const Color(0xFFF59E0B); // Amber
      case LeaderboardSeasonStatus.finalized:
        return const Color(0xFF06B6D4); // Cyan
    }
  }
}

/// Mục người chơi trong Bảng Xếp Hạng
class LeaderboardEntry {
  final int rank;
  final String participantName;
  final String teamTag;
  final int points;
  final String winRate;
  final int matchesPlayed;
  final int streak;
  final String? equippedFrameId;
  final String? equippedTitle;
  final bool isCurrentUser;

  const LeaderboardEntry({
    required this.rank,
    required this.participantName,
    required this.teamTag,
    required this.points,
    required this.winRate,
    required this.matchesPlayed,
    required this.streak,
    this.equippedFrameId,
    this.equippedTitle,
    this.isCurrentUser = false,
  });
}

/// Dữ liệu Vinh danh Quán quân Mùa giải trước (Hall of Fame)
class HallOfFameSeason {
  final String seasonId;
  final String seasonName;
  final String timeline;
  final String championTeamName;
  final String mvpPlayerName;
  final String mvpRole;
  final int totalPoolV;
  final String trophyName;
  final String highlightText;

  const HallOfFameSeason({
    required this.seasonId,
    required this.seasonName,
    required this.timeline,
    required this.championTeamName,
    required this.mvpPlayerName,
    required this.mvpRole,
    required this.totalPoolV,
    required this.trophyName,
    required this.highlightText,
  });
}

/// Khung Avatar Danh vọng (VIP Prestige Frame)
class PrestigeFrameItem {
  final String id;
  final String name;
  final String seasonTag;
  final String description;
  final LinearGradient borderGradient;
  final Color glowColor;
  final bool isUnlocked;
  final bool isEquipped;

  const PrestigeFrameItem({
    required this.id,
    required this.name,
    required this.seasonTag,
    required this.description,
    required this.borderGradient,
    required this.glowColor,
    required this.isUnlocked,
    required this.isEquipped,
  });

  PrestigeFrameItem copyWith({
    bool? isEquipped,
  }) {
    return PrestigeFrameItem(
      id: id,
      name: name,
      seasonTag: seasonTag,
      description: description,
      borderGradient: borderGradient,
      glowColor: glowColor,
      isUnlocked: isUnlocked,
      isEquipped: isEquipped ?? this.isEquipped,
    );
  }
}

/// Danh hiệu (Title Badge)
class PrestigeTitleItem {
  final String id;
  final String name;
  final String description;
  final Color accentColor;
  final bool isUnlocked;
  final bool isEquipped;

  const PrestigeTitleItem({
    required this.id,
    required this.name,
    required this.description,
    required this.accentColor,
    required this.isUnlocked,
    required this.isEquipped,
  });

  PrestigeTitleItem copyWith({
    bool? isEquipped,
  }) {
    return PrestigeTitleItem(
      id: id,
      name: name,
      description: description,
      accentColor: accentColor,
      isUnlocked: isUnlocked,
      isEquipped: isEquipped ?? this.isEquipped,
    );
  }
}
