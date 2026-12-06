import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/season_hero_card.dart';
import '../../../shared/widgets/podium_top3_card.dart';
import '../../../shared/widgets/profile_wallet_skeletons.dart';
import '../../events/presentation/event_hub_screen.dart';
import '../../leaderboard/presentation/leaderboard_detail_screen.dart';
import '../../leaderboard/presentation/hall_of_fame_screen.dart';
import 'season_reward_detail_screen.dart';

/// Màn hình Trung Tâm Mùa Giải & Bảng Xếp Hạng Danh Vọng (SEASON-001 & LB-002).
/// Ánh xạ Section 17, 18, 21 & Appendix B trong Dev_Frontend_Work_Package_v2.2.
class SeasonHubScreen extends StatefulWidget {
  const SeasonHubScreen({super.key});

  @override
  State<SeasonHubScreen> createState() => _SeasonHubScreenState();
}

class _SeasonHubScreenState extends State<SeasonHubScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  bool _isLoading = true;

  final List<Map<String, dynamic>> _topPlayers = [
    {
      'rank': 4,
      'name': 'OneChamp_Florentino',
      'tag': 'FL',
      'points': 410,
      'winRate': '82.4%',
      'streak': 9,
    },
    {
      'rank': 5,
      'name': 'LaiBanh_SGP',
      'tag': 'SGP',
      'points': 395,
      'winRate': '79.1%',
      'streak': 6,
    },
    {
      'rank': 6,
      'name': 'BirdLB_VGM',
      'tag': 'VGM',
      'points': 370,
      'winRate': '76.5%',
      'streak': 4,
    },
    {
      'rank': 7,
      'name': 'Maris_MidGod',
      'tag': 'VGM',
      'points': 355,
      'winRate': '74.2%',
      'streak': 5,
    },
    {
      'rank': 14,
      'name': 'VanKhanh_Pro (Bạn)',
      'tag': 'SFA',
      'points': 320,
      'winRate': '68.8%',
      'streak': 3,
      'isCurrentUser': true,
    },
  ];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _tabController.addListener(() {
      if (_tabController.indexIsChanging) {
        HapticFeedback.selectionClick();
      }
    });

    Future.delayed(const Duration(milliseconds: 550), () {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: EsportsColors.accentSecondary.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(6),
              ),
              child: const Icon(Icons.workspace_premium, color: EsportsColors.accentSecondary, size: 20),
            ),
            const SizedBox(width: 10),
            Text('MÙA GIẢI & DANH VỌNG', style: EsportsTypography.titleLarge),
          ],
        ),
      ),
      body: NestedScrollView(
        headerSliverBuilder: (context, innerBoxIsScrolled) => [
          SliverToBoxAdapter(
            child: Padding(
              padding: EsportsSpacing.screenPadding,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Season Hero Banner
                  SeasonHeroCard(
                    seasonName: 'MÙA 1: KHỞI NGUYÊN CHIẾN ĐỊA',
                    daysRemaining: 42,
                    totalPoolV: 52000,
                    currentRankText: 'Hạng #14 (Kim Cương II)',
                    currentPoints: 320,
                    onExploreTap: () {
                      HapticFeedback.lightImpact();
                      Navigator.push(
                        context,
                        MaterialPageRoute(builder: (_) => const LeaderboardDetailScreen()),
                      );
                    },
                  ),
                  const SizedBox(height: EsportsSpacing.md),

                  // Quick Access Cards: Dynamic Events & Hall of Fame
                  Row(
                    children: [
                      // Dynamic Events Hub Button
                      Expanded(
                        child: InkWell(
                          borderRadius: BorderRadius.circular(12),
                          onTap: () {
                            HapticFeedback.lightImpact();
                            Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => const EventHubScreen()),
                            );
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                colors: [Color(0xFF0F172A), Color(0xFF0284C7)],
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                              ),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: EsportsColors.accentPrimary.withValues(alpha: 0.4)),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(8),
                                  decoration: BoxDecoration(
                                    color: EsportsColors.accentPrimary.withValues(alpha: 0.2),
                                    shape: BoxShape.circle,
                                  ),
                                  child: const Icon(Icons.flash_on_rounded, color: EsportsColors.accentPrimary, size: 18),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'CHIẾN DỊCH SỰ KIỆN',
                                        style: EsportsTypography.labelSmall.copyWith(
                                          color: Colors.white,
                                          fontWeight: FontWeight.bold,
                                          fontSize: 11,
                                        ),
                                      ),
                                      Text(
                                        '2 mở thưởng',
                                        style: EsportsTypography.labelSmall.copyWith(
                                          color: EsportsColors.accentPrimary,
                                          fontSize: 10,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),

                      // Hall of Fame Button
                      Expanded(
                        child: InkWell(
                          borderRadius: BorderRadius.circular(12),
                          onTap: () {
                            HapticFeedback.lightImpact();
                            Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => const HallOfFameScreen()),
                            );
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                            decoration: BoxDecoration(
                              gradient: const LinearGradient(
                                colors: [Color(0xFF1E1B18), Color(0xFFD97706)],
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                              ),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: EsportsColors.rank1Gold.withValues(alpha: 0.4)),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(8),
                                  decoration: BoxDecoration(
                                    color: EsportsColors.rank1Gold.withValues(alpha: 0.2),
                                    shape: BoxShape.circle,
                                  ),
                                  child: const Icon(Icons.military_tech_rounded, color: EsportsColors.rank1Gold, size: 18),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'DANH SẢNH (HOF)',
                                        style: EsportsTypography.labelSmall.copyWith(
                                          color: Colors.white,
                                          fontWeight: FontWeight.bold,
                                          fontSize: 11,
                                        ),
                                      ),
                                      Text(
                                        'Vinh danh Quán quân',
                                        style: EsportsTypography.labelSmall.copyWith(
                                          color: EsportsColors.rank1Gold,
                                          fontSize: 10,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: EsportsSpacing.md),

                  // Season Reward & Compliance Banner (Spec §22, §44)
                  InkWell(
                    borderRadius: BorderRadius.circular(12),
                    onTap: () {
                      HapticFeedback.lightImpact();
                      Navigator.push(
                        context,
                        MaterialPageRoute(builder: (_) => const SeasonRewardDetailScreen()),
                      );
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      decoration: BoxDecoration(
                        color: EsportsColors.bgSurface,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: EsportsColors.accentSecondary.withValues(alpha: 0.5)),
                        boxShadow: [
                          BoxShadow(
                            color: EsportsColors.accentSecondary.withValues(alpha: 0.1),
                            blurRadius: 8,
                            offset: const Offset(0, 2),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: EsportsColors.accentSecondary.withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: const Icon(Icons.gavel_rounded, color: EsportsColors.accentSecondary, size: 20),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Text(
                                      'QUỸ THƯỞNG 20% & CỔNG TUÂN THỦ',
                                      style: EsportsTypography.labelSmall.copyWith(
                                        color: EsportsColors.accentSecondary,
                                        fontWeight: FontWeight.bold,
                                        fontSize: 11,
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                                      decoration: BoxDecoration(
                                        color: EsportsColors.statusSuccess.withValues(alpha: 0.15),
                                        borderRadius: BorderRadius.circular(4),
                                      ),
                                      child: Text(
                                        '18+ eKYC',
                                        style: EsportsTypography.labelSmall.copyWith(
                                          color: EsportsColors.statusSuccess,
                                          fontWeight: FontWeight.bold,
                                          fontSize: 9,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'Ước tính 52,000 V • Quy tắc 50/30/20 • Kiểm soát độ tuổi (Spec §22)',
                                  style: EsportsTypography.labelSmall.copyWith(
                                    color: EsportsColors.textMuted,
                                    fontSize: 10,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const Icon(Icons.chevron_right, color: EsportsColors.accentSecondary, size: 20),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: EsportsSpacing.lg),

                  // Top 3 Podium Title
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'TOP 3 DANH VỌNG MÙA GIẢI',
                        style: EsportsTypography.titleSmall.copyWith(
                          color: EsportsColors.rank1Gold,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      InkWell(
                        onTap: () {
                          HapticFeedback.lightImpact();
                          Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => const LeaderboardDetailScreen()),
                          );
                        },
                        child: Text(
                          'Xem tất cả ›',
                          style: EsportsTypography.labelSmall.copyWith(
                            color: EsportsColors.accentPrimary,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: EsportsSpacing.sm),

                  // Podium Top 3 Grid
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Top 2 Silver
                      Expanded(
                        child: PodiumTop3Card(
                          rank: 2,
                          participantName: 'Bâng SGP',
                          teamTag: 'SGP',
                          scorePoints: 640,
                          prizeRewardV: 15600,
                        ),
                      ),
                      const SizedBox(width: 8),

                      // Top 1 Gold (Cao nhất)
                      Expanded(
                        child: PodiumTop3Card(
                          rank: 1,
                          participantName: 'QuangHai VGM',
                          teamTag: 'VGM',
                          scorePoints: 720,
                          prizeRewardV: 26000,
                        ),
                      ),
                      const SizedBox(width: 8),

                      // Top 3 Bronze
                      Expanded(
                        child: PodiumTop3Card(
                          rank: 3,
                          participantName: 'Han Captain',
                          teamTag: 'VGM',
                          scorePoints: 590,
                          prizeRewardV: 10400,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: EsportsSpacing.lg),

                  // Tab bar
                  Container(
                    decoration: BoxDecoration(
                      color: EsportsColors.bgElevated,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: TabBar(
                      controller: _tabController,
                      indicatorColor: EsportsColors.accentPrimary,
                      labelColor: EsportsColors.accentPrimary,
                      unselectedLabelColor: EsportsColors.textMuted,
                      tabs: const [
                        Tab(text: 'BXH CÁ NHÂN (LIÊN QUÂN)'),
                        Tab(text: 'BXH ĐỘI TUYỂN (COMMUNITY)'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
        body: AnimatedSwitcher(
          duration: const Duration(milliseconds: 300),
          child: _isLoading
              ? ListView.builder(
                  key: const ValueKey('season-skeleton-list'),
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  itemCount: 5,
                  itemBuilder: (_, __) => const SeasonLeaderboardRowSkeleton(),
                )
              : TabBarView(
                  key: const ValueKey('season-data-view'),
                  controller: _tabController,
                  children: [
                    // Tab 1: BXH Cá Nhân
                    _buildPlayerLeaderboardList(),

                    // Tab 2: BXH Đội Tuyển
                    _buildPlayerLeaderboardList(),
                  ],
                ),
        ),
      ),
    );
  }

  Widget _buildPlayerLeaderboardList() {
    return ListView.builder(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      itemCount: _topPlayers.length,
      itemBuilder: (context, index) {
        final player = _topPlayers[index];
        final isUser = player['isCurrentUser'] == true;

        return Container(
          margin: const EdgeInsets.only(bottom: EsportsSpacing.sm),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            color: isUser
                ? EsportsColors.accentPrimary.withValues(alpha: 0.1)
                : EsportsColors.bgSurface,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: isUser ? EsportsColors.accentPrimary : EsportsColors.strokeSubtle,
              width: isUser ? 1.5 : 1,
            ),
            boxShadow: isUser
                ? [
                    BoxShadow(
                      color: EsportsColors.accentPrimary.withValues(alpha: 0.15),
                      blurRadius: 8,
                      offset: const Offset(0, 2),
                    ),
                  ]
                : null,
          ),
          child: Row(
            children: [
              // Rank number
              Container(
                width: 28,
                alignment: Alignment.center,
                child: Text(
                  '#${player['rank']}',
                  style: EsportsTypography.titleSmall.copyWith(
                    fontWeight: FontWeight.bold,
                    color: isUser ? EsportsColors.accentPrimary : EsportsColors.textSecondary,
                  ),
                ),
              ),
              const SizedBox(width: 8),

              // Player Info
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          '[${player['tag']}] ',
                          style: EsportsTypography.labelMedium.copyWith(
                            color: EsportsColors.accentPrimary,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        Flexible(
                          child: Text(
                            player['name'],
                            style: EsportsTypography.bodyMedium.copyWith(
                              fontWeight: FontWeight.bold,
                              color: isUser ? EsportsColors.accentPrimary : EsportsColors.textPrimary,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                    Text(
                      'Tỉ lệ thắng: ${player['winRate']} • Chuỗi thắng: ${player['streak']}',
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.textMuted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),

              // Points
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    '${player['points']}',
                    style: EsportsTypography.numericMedium.copyWith(
                      color: EsportsColors.rank1Gold,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    'Điểm',
                    style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontSize: 10),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}
