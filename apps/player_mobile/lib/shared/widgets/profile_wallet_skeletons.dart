import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import 'esports_shimmer.dart';

/// Skeleton Shimmer cho Thẻ số dư ví V (WalletBalanceCard).
class WalletBalanceSkeleton extends StatelessWidget {
  const WalletBalanceSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EsportsSpacing.cardPadding,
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
              EsportsShimmer.box(width: 130, height: 12, borderRadius: BorderRadius.circular(4)),
              EsportsShimmer.box(width: 80, height: 20, borderRadius: BorderRadius.circular(10)),
            ],
          ),
          const SizedBox(height: 16),
          EsportsShimmer.box(width: 180, height: 38, borderRadius: BorderRadius.circular(8)),
          const SizedBox(height: 8),
          EsportsShimmer.box(width: 220, height: 12, borderRadius: BorderRadius.circular(4)),
          const SizedBox(height: 20),
          const Divider(height: 1, color: EsportsColors.border),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    EsportsShimmer.box(width: 100, height: 12, borderRadius: BorderRadius.circular(3)),
                    const SizedBox(height: 6),
                    EsportsShimmer.box(width: 60, height: 18, borderRadius: BorderRadius.circular(4)),
                  ],
                ),
              ),
              Container(width: 1, height: 28, color: EsportsColors.border),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    EsportsShimmer.box(width: 90, height: 12, borderRadius: BorderRadius.circular(3)),
                    const SizedBox(height: 6),
                    EsportsShimmer.box(width: 50, height: 18, borderRadius: BorderRadius.circular(4)),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Skeleton Shimmer cho từng dòng lịch sử giao dịch Ví V.
class WalletTransactionSkeleton extends StatelessWidget {
  const WalletTransactionSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: 6),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.border),
      ),
      child: Row(
        children: [
          EsportsShimmer.box(width: 34, height: 34, borderRadius: BorderRadius.circular(17)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                EsportsShimmer.box(width: 180, height: 14, borderRadius: BorderRadius.circular(4)),
                const SizedBox(height: 6),
                EsportsShimmer.box(width: 90, height: 10, borderRadius: BorderRadius.circular(3)),
              ],
            ),
          ),
          EsportsShimmer.box(width: 65, height: 18, borderRadius: BorderRadius.circular(4)),
        ],
      ),
    );
  }
}

/// Skeleton Shimmer cho Thẻ tài khoản game (GameAccountCard).
class GameAccountCardSkeleton extends StatelessWidget {
  const GameAccountCardSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: 6),
      padding: EsportsSpacing.cardPadding,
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
                  EsportsShimmer.box(width: 20, height: 20, borderRadius: BorderRadius.circular(4)),
                  const SizedBox(width: 8),
                  EsportsShimmer.box(width: 120, height: 16, borderRadius: BorderRadius.circular(4)),
                ],
              ),
              EsportsShimmer.box(width: 70, height: 18, borderRadius: BorderRadius.circular(10)),
            ],
          ),
          const SizedBox(height: 14),
          EsportsShimmer.box(width: 160, height: 14, borderRadius: BorderRadius.circular(4)),
          const SizedBox(height: 8),
          EsportsShimmer.box(width: 200, height: 14, borderRadius: BorderRadius.circular(4)),
          const SizedBox(height: 8),
          EsportsShimmer.box(width: 140, height: 12, borderRadius: BorderRadius.circular(4)),
        ],
      ),
    );
  }
}

/// Skeleton Shimmer cho Dòng xếp hạng Mùa giải (SeasonLeaderboard).
class SeasonLeaderboardRowSkeleton extends StatelessWidget {
  const SeasonLeaderboardRowSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: EsportsSpacing.sm),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Row(
        children: [
          EsportsShimmer.box(width: 24, height: 16, borderRadius: BorderRadius.circular(3)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                EsportsShimmer.box(width: 150, height: 14, borderRadius: BorderRadius.circular(4)),
                const SizedBox(height: 6),
                EsportsShimmer.box(width: 110, height: 10, borderRadius: BorderRadius.circular(3)),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              EsportsShimmer.box(width: 45, height: 16, borderRadius: BorderRadius.circular(4)),
              const SizedBox(height: 4),
              EsportsShimmer.box(width: 25, height: 8, borderRadius: BorderRadius.circular(2)),
            ],
          ),
        ],
      ),
    );
  }
}

/// Skeleton Shimmer cho Thẻ Header Hồ sơ cá nhân.
class ProfileHeaderSkeleton extends StatelessWidget {
  const ProfileHeaderSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: EsportsColors.border),
      ),
      child: Row(
        children: [
          EsportsShimmer.box(width: 64, height: 64, borderRadius: BorderRadius.circular(32)),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                EsportsShimmer.box(width: 130, height: 18, borderRadius: BorderRadius.circular(4)),
                const SizedBox(height: 6),
                EsportsShimmer.box(width: 100, height: 12, borderRadius: BorderRadius.circular(3)),
                const SizedBox(height: 8),
                EsportsShimmer.box(width: 90, height: 18, borderRadius: BorderRadius.circular(10)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
