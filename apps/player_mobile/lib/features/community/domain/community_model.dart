import 'package:flutter/material.dart';

/// Vai trò trong chiến đội cộng đồng
enum CommunityMemberRole {
  captain,
  coCaptain,
  coreMember,
  substitute,
}

extension CommunityMemberRoleX on CommunityMemberRole {
  String get label {
    switch (this) {
      case CommunityMemberRole.captain:
        return 'ĐỘI TRƯỞNG';
      case CommunityMemberRole.coCaptain:
        return 'ĐỘI PHÓ';
      case CommunityMemberRole.coreMember:
        return 'CHÍNH THỨC';
      case CommunityMemberRole.substitute:
        return 'DỰ BỊ';
    }
  }

  Color get color {
    switch (this) {
      case CommunityMemberRole.captain:
        return const Color(0xFFF6C453); // Gold
      case CommunityMemberRole.coCaptain:
        return const Color(0xFF22D3EE); // Cyan
      case CommunityMemberRole.coreMember:
        return const Color(0xFF8B5CF6); // Violet
      case CommunityMemberRole.substitute:
        return const Color(0xFF94A3B8); // Slate
    }
  }
}

/// Vị trí thi đấu trong game (Roles)
enum GameRole {
  jungle,
  mid,
  adCarry,
  support,
  topLane,
  flex,
}

extension GameRoleX on GameRole {
  String get label {
    switch (this) {
      case GameRole.jungle:
        return 'ĐI RỪNG';
      case GameRole.mid:
        return 'ĐƯỜNG GIỮA';
      case GameRole.adCarry:
        return 'XẠ THỦ';
      case GameRole.support:
        return 'TRỢ THỦ';
      case GameRole.topLane:
        return 'ĐƯỜNG TÀ THẦN';
      case GameRole.flex:
        return 'LINH HOẠT';
    }
  }

  IconData get icon {
    switch (this) {
      case GameRole.jungle:
        return Icons.nature_people_rounded;
      case GameRole.mid:
        return Icons.auto_fix_high_rounded;
      case GameRole.adCarry:
        return Icons.my_location_rounded;
      case GameRole.support:
        return Icons.healing_rounded;
      case GameRole.topLane:
        return Icons.shield_rounded;
      case GameRole.flex:
        return Icons.all_inclusive_rounded;
    }
  }
}

/// Thành viên trong Chiến đội cộng đồng
class CommunityTeamMember {
  final String userId;
  final String name;
  final String tag;
  final CommunityMemberRole role;
  final GameRole gameRole;
  final String winRate;
  final int matchesPlayed;
  final String? avatarUrl;
  final LinearGradient? frameGradient;
  final String? titleBadge;

  const CommunityTeamMember({
    required this.userId,
    required this.name,
    required this.tag,
    required this.role,
    required this.gameRole,
    required this.winRate,
    required this.matchesPlayed,
    this.avatarUrl,
    this.frameGradient,
    this.titleBadge,
  });
}

/// Thành tích chiến đội
class TeamTrophyItem {
  final String title;
  final String tournamentName;
  final String season;
  final String date;
  final String placement;
  final int prizeV;

  const TeamTrophyItem({
    required this.title,
    required this.tournamentName,
    required this.season,
    required this.date,
    required this.placement,
    required this.prizeV,
  });
}

/// Chiến đội cộng đồng lâu dài (Persistent Community Team - COMM-001 & COMM-002)
class CommunityTeam {
  final String id;
  final String name;
  final String tag;
  final String bio;
  final String gameName;
  final LinearGradient bannerGradient;
  final int memberCount;
  final int maxMembers;
  final bool isRecruiting;
  final String winRate;
  final int seasonPoints;
  final String rankTier;
  final List<CommunityTeamMember> members;
  final List<TeamTrophyItem> trophies;

  const CommunityTeam({
    required this.id,
    required this.name,
    required this.tag,
    required this.bio,
    required this.gameName,
    required this.bannerGradient,
    required this.memberCount,
    required this.maxMembers,
    required this.isRecruiting,
    required this.winRate,
    required this.seasonPoints,
    required this.rankTier,
    required this.members,
    required this.trophies,
  });

  bool get isFull => memberCount >= maxMembers;
}

/// Loại bài đăng tuyển mộ
enum RecruitmentType {
  lookingForMember, // LFM: Chiến đội tìm quân
  lookingForTeam,   // LFT: Tuyển thủ tìm đội
}

/// Bài đăng tuyển mộ / Tìm đội (Recruitment / LFT - COMM-003)
class RecruitmentPost {
  final String id;
  final RecruitmentType type;
  final String title;
  final String authorName;
  final String teamTag;
  final String game;
  final GameRole targetRole;
  final String minRank;
  final String description;
  final DateTime createdAt;
  final bool isClosed;

  const RecruitmentPost({
    required this.id,
    required this.type,
    required this.title,
    required this.authorName,
    required this.teamTag,
    required this.game,
    required this.targetRole,
    required this.minRank,
    required this.description,
    required this.createdAt,
    this.isClosed = false,
  });
}

/// Lý do báo cáo vi phạm an toàn (SAFE-001)
enum ReportViolationReason {
  spam,
  toxicLanguage,
  impersonation,
  matchFixing,
  other,
}

extension ReportViolationReasonX on ReportViolationReason {
  String get label {
    switch (this) {
      case ReportViolationReason.spam:
        return 'Quảng cáo, Spam bài viết';
      case ReportViolationReason.toxicLanguage:
        return 'Ngôn từ xúc phạm, quấy rối';
      case ReportViolationReason.impersonation:
        return 'Mạo danh tuyển thủ / Tổ chức';
      case ReportViolationReason.matchFixing:
        return 'Dàn xếp kết quả, gian lận thi đấu';
      case ReportViolationReason.other:
        return 'Hành vi vi phạm khác';
    }
  }
}

/// Dữ liệu mẫu Persistent Community Teams (COMM-001 & COMM-002)
final List<CommunityTeam> sampleCommunityTeams = [
  const CommunityTeam(
    id: 'team-sgp-01',
    name: 'Saigon Phantom',
    tag: 'SGP',
    bio: 'Chiến đội huyền thoại với 5 lần vô địch Quốc gia. Hướng đến đỉnh cao giải đấu Mùa 1.',
    gameName: 'Liên Quân Mobile',
    bannerGradient: LinearGradient(
      colors: [Color(0xFF1E1B18), Color(0xFFD97706), Color(0xFFFDE68A)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    memberCount: 6,
    maxMembers: 7,
    isRecruiting: true,
    winRate: '79.1%',
    seasonPoints: 3950,
    rankTier: 'Thách Đấu',
    members: [
      CommunityTeamMember(
        userId: 'usr-sgp-01',
        name: 'Lai Bâng',
        tag: 'SGP',
        role: CommunityMemberRole.captain,
        gameRole: GameRole.jungle,
        winRate: '82.4%',
        matchesPlayed: 45,
        titleBadge: 'Bá Chủ Đấu Trường',
      ),
      CommunityTeamMember(
        userId: 'usr-sgp-02',
        name: 'Fish',
        tag: 'SGP',
        role: CommunityMemberRole.coreMember,
        gameRole: GameRole.mid,
        winRate: '78.5%',
        matchesPlayed: 42,
      ),
      CommunityTeamMember(
        userId: 'usr-sgp-03',
        name: 'Red',
        tag: 'SGP',
        role: CommunityMemberRole.coreMember,
        gameRole: GameRole.adCarry,
        winRate: '77.0%',
        matchesPlayed: 40,
      ),
      CommunityTeamMember(
        userId: 'usr-sgp-04',
        name: 'Khoa',
        tag: 'SGP',
        role: CommunityMemberRole.coreMember,
        gameRole: GameRole.support,
        winRate: '76.8%',
        matchesPlayed: 39,
      ),
      CommunityTeamMember(
        userId: 'usr-sgp-05',
        name: 'Jiro',
        tag: 'SGP',
        role: CommunityMemberRole.coreMember,
        gameRole: GameRole.topLane,
        winRate: '75.2%',
        matchesPlayed: 38,
      ),
      CommunityTeamMember(
        userId: 'usr-sgp-06',
        name: 'LacLac',
        tag: 'SGP',
        role: CommunityMemberRole.substitute,
        gameRole: GameRole.flex,
        winRate: '71.0%',
        matchesPlayed: 14,
      ),
    ],
    trophies: [
      TeamTrophyItem(
        title: 'Quán Quân Giải Đấu Tiền Mùa Giải 2026',
        tournamentName: 'Genesis Open Championship',
        season: 'Pre-Season',
        date: '15/09/2026',
        placement: 'Hạng 1',
        prizeV: 40000,
      ),
      TeamTrophyItem(
        title: 'Vô Địch Tuần 2 - Clash of Titans',
        tournamentName: 'Weekly Series #02',
        season: 'Mùa 1',
        date: '12/10/2026',
        placement: 'Hạng 1',
        prizeV: 15000,
      ),
    ],
  ),
  const CommunityTeam(
    id: 'team-vgm-02',
    name: 'V Gaming',
    tag: 'VGM',
    bio: 'Những cánh chim đen bất tử. Kỷ luật thép, chiến thuật hoàn hảo.',
    gameName: 'Liên Quân Mobile',
    bannerGradient: LinearGradient(
      colors: [Color(0xFF0F172A), Color(0xFF0284C7), Color(0xFF22D3EE)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    memberCount: 5,
    maxMembers: 7,
    isRecruiting: true,
    winRate: '76.5%',
    seasonPoints: 3700,
    rankTier: 'Chiến Tướng',
    members: [
      CommunityTeamMember(
        userId: 'usr-vgm-01',
        name: 'Han',
        tag: 'VGM',
        role: CommunityMemberRole.captain,
        gameRole: GameRole.support,
        winRate: '78.2%',
        matchesPlayed: 38,
      ),
      CommunityTeamMember(
        userId: 'usr-vgm-02',
        name: 'QuangHai',
        tag: 'VGM',
        role: CommunityMemberRole.coCaptain,
        gameRole: GameRole.jungle,
        winRate: '80.1%',
        matchesPlayed: 38,
      ),
      CommunityTeamMember(
        userId: 'usr-vgm-03',
        name: 'Maris',
        tag: 'VGM',
        role: CommunityMemberRole.coreMember,
        gameRole: GameRole.mid,
        winRate: '76.4%',
        matchesPlayed: 36,
      ),
      CommunityTeamMember(
        userId: 'usr-vgm-04',
        name: 'BirdLB',
        tag: 'VGM',
        role: CommunityMemberRole.coreMember,
        gameRole: GameRole.topLane,
        winRate: '74.8%',
        matchesPlayed: 35,
      ),
      CommunityTeamMember(
        userId: 'usr-vgm-05',
        name: 'Sea',
        tag: 'VGM',
        role: CommunityMemberRole.coreMember,
        gameRole: GameRole.adCarry,
        winRate: '73.0%',
        matchesPlayed: 34,
      ),
    ],
    trophies: [
      TeamTrophyItem(
        title: 'Á Quân Giải Đấu Tiền Mùa Giải 2026',
        tournamentName: 'Genesis Open Championship',
        season: 'Pre-Season',
        date: '15/09/2026',
        placement: 'Hạng 2',
        prizeV: 25000,
      ),
    ],
  ),
  const CommunityTeam(
    id: 'team-fl-03',
    name: 'Team Flash',
    tag: 'FL',
    bio: 'Bản lĩnh của nhà vua. Tia chớp cam sẵn sàng đốt cháy mọi đấu trường.',
    gameName: 'Liên Quân Mobile',
    bannerGradient: LinearGradient(
      colors: [Color(0xFF1C0A0A), Color(0xFFEA580C), Color(0xFFFDBA74)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    memberCount: 7,
    maxMembers: 7,
    isRecruiting: false,
    winRate: '72.3%',
    seasonPoints: 3400,
    rankTier: 'Chiến Tướng',
    members: [
      CommunityTeamMember(
        userId: 'usr-fl-01',
        name: 'Elly',
        tag: 'FL',
        role: CommunityMemberRole.captain,
        gameRole: GameRole.adCarry,
        winRate: '75.0%',
        matchesPlayed: 30,
      ),
    ],
    trophies: [],
  ),
];

