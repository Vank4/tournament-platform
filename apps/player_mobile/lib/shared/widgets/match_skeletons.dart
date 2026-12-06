import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import 'esports_shimmer.dart';

/// Khung xương Skeleton cho thẻ trận đấu trên nhánh đấu (Bracket Match Card Skeleton)
class BracketMatchCardSkeleton extends StatelessWidget {
  const BracketMatchCardSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return EsportsShimmer(
      child: Container(
        width: 230,
        margin: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
        decoration: BoxDecoration(
          color: EsportsColors.surfaceZ1,
          borderRadius: EsportsSpacing.roundedMd,
          border: Border.all(color: EsportsColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Header Bar Skeleton
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              color: EsportsColors.surfaceZ0,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Container(
                    width: 70,
                    height: 10,
                    decoration: BoxDecoration(
                      color: const Color(0xFF1E293B),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                  Container(
                    width: 35,
                    height: 10,
                    decoration: BoxDecoration(
                      color: const Color(0xFF1E293B),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                ],
              ),
            ),
            // Team A Row Skeleton
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Container(
                    width: 110,
                    height: 12,
                    decoration: BoxDecoration(
                      color: const Color(0xFF1E293B),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                  Container(
                    width: 14,
                    height: 12,
                    decoration: BoxDecoration(
                      color: const Color(0xFF1E293B),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                ],
              ),
            ),
            const Divider(height: 1, thickness: 1, color: EsportsColors.border),
            // Team B Row Skeleton
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Container(
                    width: 95,
                    height: 12,
                    decoration: BoxDecoration(
                      color: const Color(0xFF1E293B),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                  Container(
                    width: 14,
                    height: 12,
                    decoration: BoxDecoration(
                      color: const Color(0xFF1E293B),
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Khung xương Skeleton cho toàn bộ sơ đồ nhánh đấu (Bracket View Skeleton)
class BracketViewSkeleton extends StatelessWidget {
  const BracketViewSkeleton({super.key});

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      physics: const NeverScrollableScrollPhysics(),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Round of 16 Column
            _buildRoundColumn('VÒNG 16 ĐỘI (R16)', 4),
            const SizedBox(width: 32),
            // Quarterfinals Column
            _buildRoundColumn('TỨ KẾT (QF)', 2),
            const SizedBox(width: 32),
            // Semifinals Column
            _buildRoundColumn('BÁN KẾT (SF)', 2),
            const SizedBox(width: 32),
            // Finals Column
            _buildRoundColumn('CHUNG KẾT (FINAL)', 1),
          ],
        ),
      ),
    );
  }

  Widget _buildRoundColumn(String title, int count) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 120,
          height: 14,
          margin: const EdgeInsets.only(bottom: 12),
          decoration: BoxDecoration(
            color: const Color(0xFF1E293B),
            borderRadius: BorderRadius.circular(4),
          ),
        ),
        ...List.generate(
          count,
          (index) => Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: const BracketMatchCardSkeleton(),
          ),
        ),
      ],
    );
  }
}

/// Khung xương Skeleton cho Màn hình Phòng Trận Đấu (Match Room Screen Skeleton)
class MatchRoomSkeletonView extends StatelessWidget {
  const MatchRoomSkeletonView({super.key});

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Match VS Panel Skeleton
          EsportsShimmer(
            child: Container(
              height: 160,
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ1,
                borderRadius: EsportsSpacing.roundedLg,
                border: Border.all(color: EsportsColors.border),
              ),
              padding: const EdgeInsets.all(16),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Container(width: 80, height: 12, color: const Color(0xFF1E293B)),
                      Container(width: 60, height: 12, color: const Color(0xFF1E293B)),
                    ],
                  ),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceAround,
                    children: [
                      Column(
                        children: [
                          Container(width: 44, height: 44, decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFF1E293B))),
                          const SizedBox(height: 8),
                          Container(width: 70, height: 12, color: const Color(0xFF1E293B)),
                        ],
                      ),
                      Container(width: 40, height: 24, color: const Color(0xFF1E293B)),
                      Column(
                        children: [
                          Container(width: 44, height: 44, decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFF1E293B))),
                          const SizedBox(height: 8),
                          Container(width: 70, height: 12, color: const Color(0xFF1E293B)),
                        ],
                      ),
                    ],
                  ),
                  Container(width: 140, height: 10, color: const Color(0xFF1E293B)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Lobby Card Skeleton
          EsportsShimmer(
            child: Container(
              height: 180,
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ1,
                borderRadius: EsportsSpacing.roundedLg,
                border: Border.all(color: EsportsColors.border),
              ),
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(width: 140, height: 14, color: const Color(0xFF1E293B)),
                  const SizedBox(height: 16),
                  Container(width: double.infinity, height: 38, color: const Color(0xFF1E293B)),
                  const SizedBox(height: 12),
                  Container(width: double.infinity, height: 38, color: const Color(0xFF1E293B)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // Result Card Skeleton
          EsportsShimmer(
            child: Container(
              height: 140,
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ1,
                borderRadius: EsportsSpacing.roundedLg,
                border: Border.all(color: EsportsColors.border),
              ),
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(width: 120, height: 14, color: const Color(0xFF1E293B)),
                  const SizedBox(height: 16),
                  Container(width: double.infinity, height: 50, color: const Color(0xFF1E293B)),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
