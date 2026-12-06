import 'package:flutter/material.dart';

/// Trạng thái vòng đời sự kiện (Dev Frontend Work Package v2.5 §17.3)
enum EventLifecycleStatus {
  scheduled,
  active,
  paused,
  ended,
  archived,
}

extension EventLifecycleStatusX on EventLifecycleStatus {
  String get label {
    switch (this) {
      case EventLifecycleStatus.scheduled:
        return 'SẮP DIỄN RA';
      case EventLifecycleStatus.active:
        return 'ĐANG DIỄN RA';
      case EventLifecycleStatus.paused:
        return 'TẠM DỪNG';
      case EventLifecycleStatus.ended:
        return 'ĐÃ KẾT THÚC';
      case EventLifecycleStatus.archived:
        return 'LỊCH SỬ';
    }
  }

  Color get color {
    switch (this) {
      case EventLifecycleStatus.scheduled:
        return const Color(0xFF6366F1); // Indigo
      case EventLifecycleStatus.active:
        return const Color(0xFF22C55E); // Green
      case EventLifecycleStatus.paused:
        return const Color(0xFFF59E0B); // Amber
      case EventLifecycleStatus.ended:
        return const Color(0xFF94A3B8); // Slate
      case EventLifecycleStatus.archived:
        return const Color(0xFF64748B); // Muted
    }
  }
}

/// Chủ đề đồ họa giao diện cho sự kiện động (Server-defined Theme Variant)
enum EventThemeVariant {
  cyberpunk,
  goldRoyal,
  neonCrimson,
  toxicEmerald,
}

extension EventThemeVariantX on EventThemeVariant {
  LinearGradient get gradient {
    switch (this) {
      case EventThemeVariant.cyberpunk:
        return const LinearGradient(
          colors: [Color(0xFF0F172A), Color(0xFF0284C7), Color(0xFF22D3EE)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        );
      case EventThemeVariant.goldRoyal:
        return const LinearGradient(
          colors: [Color(0xFF1E1B18), Color(0xFFD97706), Color(0xFFFDE68A)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        );
      case EventThemeVariant.neonCrimson:
        return const LinearGradient(
          colors: [Color(0xFF1C0A0A), Color(0xFFDC2626), Color(0xFFF43F5E)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        );
      case EventThemeVariant.toxicEmerald:
        return const LinearGradient(
          colors: [Color(0xFF061A14), Color(0xFF059669), Color(0xFF34D399)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        );
    }
  }

  Color get primaryAccent {
    switch (this) {
      case EventThemeVariant.cyberpunk:
        return const Color(0xFF22D3EE);
      case EventThemeVariant.goldRoyal:
        return const Color(0xFFF6C453);
      case EventThemeVariant.neonCrimson:
        return const Color(0xFFF43F5E);
      case EventThemeVariant.toxicEmerald:
        return const Color(0xFF34D399);
    }
  }
}

/// Loại phần thưởng trong sự kiện
enum RewardType {
  seasonPoints,
  titleBadge,
  cosmeticFrame,
  vToken,
}

extension RewardTypeX on RewardType {
  String get label {
    switch (this) {
      case RewardType.seasonPoints:
        return 'Điểm Mùa Giải';
      case RewardType.titleBadge:
        return 'Huy Hiệu Danh Hiệu';
      case RewardType.cosmeticFrame:
        return 'Khung Avatar';
      case RewardType.vToken:
        return 'V-Token';
    }
  }

  IconData get icon {
    switch (this) {
      case RewardType.seasonPoints:
        return Icons.military_tech_rounded;
      case RewardType.titleBadge:
        return Icons.verified_rounded;
      case RewardType.cosmeticFrame:
        return Icons.portrait_rounded;
      case RewardType.vToken:
        return Icons.monetization_on_rounded;
    }
  }
}

/// Mục tiêu nhiệm vụ trong sự kiện động
class EventObjective {
  final String id;
  final String title;
  final String description;
  final int current;
  final int target;
  final String unit;
  final bool isCompleted;

  const EventObjective({
    required this.id,
    required this.title,
    required this.description,
    required this.current,
    required this.target,
    required this.unit,
    required this.isCompleted,
  });

  double get progressRatio => target > 0 ? (current / target).clamp(0.0, 1.0) : 0.0;
}

/// Phần thưởng tương ứng của sự kiện
class EventReward {
  final String id;
  final RewardType type;
  final String title;
  final String valueString;
  final bool isUnlocked;
  final bool isClaimed;

  const EventReward({
    required this.id,
    required this.type,
    required this.title,
    required this.valueString,
    required this.isUnlocked,
    required this.isClaimed,
  });

  EventReward copyWith({
    bool? isUnlocked,
    bool? isClaimed,
  }) {
    return EventReward(
      id: id,
      type: type,
      title: title,
      valueString: valueString,
      isUnlocked: isUnlocked ?? this.isUnlocked,
      isClaimed: isClaimed ?? this.isClaimed,
    );
  }
}

/// Mô hình Chiến Dịch Sự Kiện Động (Generic Campaign Schema)
class EventCampaign {
  final String id;
  final String title;
  final String subtitle;
  final String description;
  final EventThemeVariant themeVariant;
  final EventLifecycleStatus status;
  final DateTime startsAt;
  final DateTime endsAt;
  final String eligibilitySummary;
  final List<EventObjective> objectives;
  final List<EventReward> rewards;

  const EventCampaign({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.description,
    required this.themeVariant,
    required this.status,
    required this.startsAt,
    required this.endsAt,
    required this.eligibilitySummary,
    required this.objectives,
    required this.rewards,
  });

  bool get canClaimAny =>
      rewards.any((reward) => reward.isUnlocked && !reward.isClaimed);

  EventCampaign copyWith({
    List<EventReward>? rewards,
  }) {
    return EventCampaign(
      id: id,
      title: title,
      subtitle: subtitle,
      description: description,
      themeVariant: themeVariant,
      status: status,
      startsAt: startsAt,
      endsAt: endsAt,
      eligibilitySummary: eligibilitySummary,
      objectives: objectives,
      rewards: rewards ?? this.rewards,
    );
  }
}
