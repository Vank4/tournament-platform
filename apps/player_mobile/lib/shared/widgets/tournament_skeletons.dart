import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import 'esports_shimmer.dart';

/// Skeleton Shimmer cho thẻ giải đấu (TournamentCard).
class TournamentCardSkeleton extends StatelessWidget {
  const TournamentCardSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: EsportsSpacing.sm),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: EsportsColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Banner Top Shimmer
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              color: EsportsColors.surfaceZ2.withValues(alpha: 0.5),
              borderRadius: const BorderRadius.vertical(top: Radius.circular(EsportsSpacing.radiusLg)),
              border: Border(bottom: BorderSide(color: EsportsColors.border.withValues(alpha: 0.6))),
            ),
            child: Row(
              children: [
                EsportsShimmer.box(width: 110, height: 22, borderRadius: BorderRadius.circular(12)),
                const Spacer(),
                EsportsShimmer.box(width: 80, height: 16, borderRadius: BorderRadius.circular(4)),
              ],
            ),
          ),

          // Body Content Shimmer
          Padding(
            padding: EsportsSpacing.cardPadding,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Game tag
                EsportsShimmer.box(width: 140, height: 14, borderRadius: BorderRadius.circular(4)),
                const SizedBox(height: EsportsSpacing.sm),

                // Tournament Title (2 lines)
                EsportsShimmer.box(width: double.infinity, height: 20, borderRadius: BorderRadius.circular(6)),
                const SizedBox(height: 6),
                EsportsShimmer.box(width: 220, height: 20, borderRadius: BorderRadius.circular(6)),
                const SizedBox(height: EsportsSpacing.md),

                // Stats Box Shimmer
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  decoration: BoxDecoration(
                    color: EsportsColors.surfaceZ0,
                    borderRadius: EsportsSpacing.roundedMd,
                    border: Border.all(color: EsportsColors.border),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceAround,
                    children: [
                      Column(
                        children: [
                          EsportsShimmer.box(width: 60, height: 10, borderRadius: BorderRadius.circular(3)),
                          const SizedBox(height: 6),
                          EsportsShimmer.box(width: 50, height: 16, borderRadius: BorderRadius.circular(4)),
                        ],
                      ),
                      Container(width: 1, height: 24, color: EsportsColors.border),
                      Column(
                        children: [
                          EsportsShimmer.box(width: 60, height: 10, borderRadius: BorderRadius.circular(3)),
                          const SizedBox(height: 6),
                          EsportsShimmer.box(width: 45, height: 16, borderRadius: BorderRadius.circular(4)),
                        ],
                      ),
                      Container(width: 1, height: 24, color: EsportsColors.border),
                      Column(
                        children: [
                          EsportsShimmer.box(width: 50, height: 10, borderRadius: BorderRadius.circular(3)),
                          const SizedBox(height: 6),
                          EsportsShimmer.box(width: 55, height: 16, borderRadius: BorderRadius.circular(4)),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: EsportsSpacing.md),

                // Progress Bar Shimmer
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    EsportsShimmer.box(width: 80, height: 12, borderRadius: BorderRadius.circular(3)),
                    EsportsShimmer.box(width: 40, height: 12, borderRadius: BorderRadius.circular(3)),
                  ],
                ),
                const SizedBox(height: 6),
                EsportsShimmer.box(width: double.infinity, height: 6, borderRadius: BorderRadius.circular(999)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Danh sách 3 Thẻ giải đấu Shimmer cho màn hình Khám phá.
class TournamentDiscoverySkeletonList extends StatelessWidget {
  final int count;
  const TournamentDiscoverySkeletonList({super.key, this.count = 3});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: List.generate(count, (_) => const TournamentCardSkeleton()),
    );
  }
}

/// Skeleton Shimmer cho thẻ đội thi đấu (TournamentTeamCard / TeamSelectionTile).
class TeamCardSkeleton extends StatelessWidget {
  const TeamCardSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: EsportsSpacing.sm),
      padding: const EdgeInsets.all(EsportsSpacing.md),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.border),
      ),
      child: Row(
        children: [
          // Team Avatar / Tag Box Shimmer
          EsportsShimmer.box(width: 44, height: 44, borderRadius: BorderRadius.circular(8)),
          const SizedBox(width: 12),

          // Team Info
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                EsportsShimmer.box(width: 140, height: 16, borderRadius: BorderRadius.circular(4)),
                const SizedBox(height: 6),
                EsportsShimmer.box(width: 90, height: 12, borderRadius: BorderRadius.circular(3)),
                const SizedBox(height: 8),

                // 5 Dots Shimmer
                Row(
                  children: [
                    for (int i = 0; i < 5; i++)
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: EsportsShimmer.box(width: 10, height: 10, borderRadius: BorderRadius.circular(5)),
                      ),
                    const SizedBox(width: 4),
                    EsportsShimmer.box(width: 32, height: 10, borderRadius: BorderRadius.circular(3)),
                  ],
                ),
              ],
            ),
          ),

          // Badge & Join Button Shimmer
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              EsportsShimmer.box(width: 68, height: 20, borderRadius: BorderRadius.circular(10)),
              const SizedBox(height: 8),
              EsportsShimmer.box(width: 72, height: 28, borderRadius: BorderRadius.circular(6)),
            ],
          ),
        ],
      ),
    );
  }
}

/// Skeleton Shimmer toàn cảnh cho Màn hình Chi tiết Giải đấu (TOUR-002).
class TournamentDetailSkeletonView extends StatelessWidget {
  const TournamentDetailSkeletonView({super.key});

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      physics: const NeverScrollableScrollPhysics(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Hero Header Shimmer
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(EsportsSpacing.lg),
            decoration: BoxDecoration(
              color: EsportsColors.surfaceZ1,
              border: Border(bottom: BorderSide(color: EsportsColors.border)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    EsportsShimmer.box(width: 100, height: 22, borderRadius: BorderRadius.circular(12)),
                    const SizedBox(width: 8),
                    EsportsShimmer.box(width: 120, height: 20, borderRadius: BorderRadius.circular(4)),
                  ],
                ),
                const SizedBox(height: EsportsSpacing.sm),
                EsportsShimmer.box(width: 280, height: 24, borderRadius: BorderRadius.circular(6)),
                const SizedBox(height: 6),
                EsportsShimmer.box(width: 200, height: 14, borderRadius: BorderRadius.circular(4)),
              ],
            ),
          ),

          Padding(
            padding: EsportsSpacing.screenPadding,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Capacity Banner Shimmer
                Container(
                  padding: const EdgeInsets.all(EsportsSpacing.md),
                  decoration: BoxDecoration(
                    color: EsportsColors.surfaceZ1,
                    borderRadius: EsportsSpacing.roundedMd,
                    border: Border.all(color: EsportsColors.border),
                  ),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          EsportsShimmer.box(width: 120, height: 14, borderRadius: BorderRadius.circular(3)),
                          EsportsShimmer.box(width: 90, height: 16, borderRadius: BorderRadius.circular(4)),
                        ],
                      ),
                      const SizedBox(height: 10),
                      EsportsShimmer.box(width: double.infinity, height: 8, borderRadius: BorderRadius.circular(999)),
                      const SizedBox(height: 8),
                      EsportsShimmer.box(width: 240, height: 12, borderRadius: BorderRadius.circular(3)),
                    ],
                  ),
                ),
                const SizedBox(height: EsportsSpacing.lg),

                // Allocation Table Shimmer
                EsportsShimmer.box(width: 220, height: 16, borderRadius: BorderRadius.circular(4)),
                const SizedBox(height: EsportsSpacing.sm),
                Container(
                  padding: const EdgeInsets.all(EsportsSpacing.md),
                  decoration: BoxDecoration(
                    color: EsportsColors.surfaceZ1,
                    borderRadius: EsportsSpacing.roundedMd,
                    border: Border.all(color: EsportsColors.border),
                  ),
                  child: Column(
                    children: [
                      for (int i = 0; i < 4; i++) ...[
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            EsportsShimmer.box(width: 130, height: 14, borderRadius: BorderRadius.circular(3)),
                            EsportsShimmer.box(width: 40, height: 14, borderRadius: BorderRadius.circular(3)),
                            EsportsShimmer.box(width: 60, height: 14, borderRadius: BorderRadius.circular(3)),
                          ],
                        ),
                        if (i < 3) const SizedBox(height: 14),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: EsportsSpacing.lg),

                // Operating Timeline Shimmer
                EsportsShimmer.box(width: 180, height: 16, borderRadius: BorderRadius.circular(4)),
                const SizedBox(height: EsportsSpacing.sm),
                Container(
                  padding: const EdgeInsets.all(EsportsSpacing.md),
                  decoration: BoxDecoration(
                    color: EsportsColors.surfaceZ1,
                    borderRadius: EsportsSpacing.roundedMd,
                    border: Border.all(color: EsportsColors.border),
                  ),
                  child: Column(
                    children: [
                      for (int i = 0; i < 3; i++) ...[
                        Row(
                          children: [
                            EsportsShimmer.box(width: 16, height: 16, borderRadius: BorderRadius.circular(8)),
                            const SizedBox(width: 10),
                            EsportsShimmer.box(width: 70, height: 14, borderRadius: BorderRadius.circular(3)),
                            const SizedBox(width: 8),
                            Expanded(child: EsportsShimmer.box(width: double.infinity, height: 14, borderRadius: BorderRadius.circular(3))),
                          ],
                        ),
                        if (i < 2) const SizedBox(height: 12),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: EsportsSpacing.lg),

                // Operator Card Shimmer
                Container(
                  padding: const EdgeInsets.all(EsportsSpacing.md),
                  decoration: BoxDecoration(
                    color: EsportsColors.surfaceZ1,
                    borderRadius: EsportsSpacing.roundedMd,
                    border: Border.all(color: EsportsColors.border),
                  ),
                  child: Row(
                    children: [
                      EsportsShimmer.box(width: 40, height: 40, borderRadius: BorderRadius.circular(20)),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            EsportsShimmer.box(width: 110, height: 12, borderRadius: BorderRadius.circular(3)),
                            const SizedBox(height: 6),
                            EsportsShimmer.box(width: 160, height: 16, borderRadius: BorderRadius.circular(4)),
                            const SizedBox(height: 6),
                            EsportsShimmer.box(width: 180, height: 12, borderRadius: BorderRadius.circular(3)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Skeleton Shimmer cho từng dòng thành viên đội thi đấu (TeamRosterTile).
class TeamRosterTileSkeleton extends StatelessWidget {
  const TeamRosterTileSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: EsportsSpacing.sm),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.border),
      ),
      child: Row(
        children: [
          EsportsShimmer.box(width: 36, height: 36, borderRadius: BorderRadius.circular(18)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    EsportsShimmer.box(width: 110, height: 14, borderRadius: BorderRadius.circular(4)),
                    const SizedBox(width: 8),
                    EsportsShimmer.box(width: 60, height: 14, borderRadius: BorderRadius.circular(10)),
                  ],
                ),
                const SizedBox(height: 6),
                EsportsShimmer.box(width: 90, height: 10, borderRadius: BorderRadius.circular(3)),
              ],
            ),
          ),
          EsportsShimmer.box(width: 70, height: 20, borderRadius: BorderRadius.circular(10)),
        ],
      ),
    );
  }
}

/// Skeleton Shimmer toàn diện cho màn hình Phòng Chờ Đội Tuyển (TournamentTeamRoomScreen).
class TeamRoomSkeletonView extends StatelessWidget {
  const TeamRoomSkeletonView({super.key});

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: EsportsSpacing.screenPadding,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Shimmer Team Header Card
          Container(
            padding: const EdgeInsets.all(EsportsSpacing.lg),
            decoration: BoxDecoration(
              color: EsportsColors.surfaceZ1,
              borderRadius: EsportsSpacing.roundedLg,
              border: Border.all(color: EsportsColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        EsportsShimmer.box(width: 44, height: 44, borderRadius: BorderRadius.circular(8)),
                        const SizedBox(width: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            EsportsShimmer.box(width: 140, height: 16, borderRadius: BorderRadius.circular(4)),
                            const SizedBox(height: 6),
                            EsportsShimmer.box(width: 100, height: 12, borderRadius: BorderRadius.circular(3)),
                          ],
                        ),
                      ],
                    ),
                    EsportsShimmer.box(width: 90, height: 22, borderRadius: BorderRadius.circular(11)),
                  ],
                ),
                const SizedBox(height: EsportsSpacing.md),
                const Divider(color: EsportsColors.border),
                const SizedBox(height: EsportsSpacing.sm),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    EsportsShimmer.box(width: 120, height: 14, borderRadius: BorderRadius.circular(4)),
                    EsportsShimmer.box(width: 110, height: 14, borderRadius: BorderRadius.circular(4)),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: EsportsSpacing.lg),

          // Shimmer Warning Notice
          Container(
            padding: const EdgeInsets.all(EsportsSpacing.md),
            decoration: BoxDecoration(
              color: EsportsColors.surfaceZ1,
              borderRadius: EsportsSpacing.roundedMd,
              border: Border.all(color: EsportsColors.border),
            ),
            child: Row(
              children: [
                EsportsShimmer.box(width: 22, height: 22, borderRadius: BorderRadius.circular(11)),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      EsportsShimmer.box(width: double.infinity, height: 12, borderRadius: BorderRadius.circular(3)),
                      const SizedBox(height: 4),
                      EsportsShimmer.box(width: 180, height: 12, borderRadius: BorderRadius.circular(3)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: EsportsSpacing.lg),

          // Shimmer Roster Header
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              EsportsShimmer.box(width: 180, height: 14, borderRadius: BorderRadius.circular(4)),
              EsportsShimmer.box(width: 80, height: 12, borderRadius: BorderRadius.circular(3)),
            ],
          ),
          const SizedBox(height: EsportsSpacing.sm),

          // 5 Shimmer Roster Tiles
          ...List.generate(5, (_) => const TeamRosterTileSkeleton()),
          const SizedBox(height: EsportsSpacing.xl),

          // Shimmer Leave Team Button
          EsportsShimmer.box(width: double.infinity, height: 46, borderRadius: BorderRadius.circular(8)),
        ],
      ),
    );
  }
}

