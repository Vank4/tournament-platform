import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../domain/leaderboard_model.dart';
import '../../../shared/widgets/podium_top3_card.dart';
import '../../../shared/widgets/avatar_with_prestige_frame.dart';

/// Màn hình Chi Tiết Bảng Xếp Hạng & Sticky "My Rank" (LB-001 & LB-002).
/// Ánh xạ Section 18.1, 18.2 trong Dev_Frontend_Work_Package_v2.5.
class LeaderboardDetailScreen extends StatefulWidget {
  final LeaderboardSeasonStatus seasonStatus;

  const LeaderboardDetailScreen({
    super.key,
    this.seasonStatus = LeaderboardSeasonStatus.active,
  });

  @override
  State<LeaderboardDetailScreen> createState() => _LeaderboardDetailScreenState();
}

class _LeaderboardDetailScreenState extends State<LeaderboardDetailScreen> {
  final ScrollController _scrollController = ScrollController();
  String _selectedGame = 'LIÊN QUÂN MOBILE';
  String _selectedCategory = 'CÁ NHÂN';

  final List<LeaderboardEntry> _entries = [
    const LeaderboardEntry(
      rank: 4,
      participantName: 'OneChamp_Florentino',
      teamTag: 'FL',
      points: 410,
      winRate: '82.4%',
      matchesPlayed: 34,
      streak: 9,
      equippedTitle: 'Chiến Thần Rừng',
    ),
    const LeaderboardEntry(
      rank: 5,
      participantName: 'LaiBanh_SGP',
      teamTag: 'SGP',
      points: 395,
      winRate: '79.1%',
      matchesPlayed: 38,
      streak: 6,
      equippedTitle: 'Bá Chủ Đấu Trường',
    ),
    const LeaderboardEntry(
      rank: 6,
      participantName: 'BirdLB_VGM',
      teamTag: 'VGM',
      points: 370,
      winRate: '76.5%',
      matchesPlayed: 29,
      streak: 4,
    ),
    const LeaderboardEntry(
      rank: 7,
      participantName: 'Maris_MidGod',
      teamTag: 'VGM',
      points: 355,
      winRate: '74.2%',
      matchesPlayed: 31,
      streak: 5,
    ),
    const LeaderboardEntry(
      rank: 8,
      participantName: 'Fish_SaigonPhantom',
      teamTag: 'SGP',
      points: 345,
      winRate: '73.0%',
      matchesPlayed: 27,
      streak: 2,
    ),
    const LeaderboardEntry(
      rank: 9,
      participantName: 'Red_DragonKing',
      teamTag: 'SGP',
      points: 335,
      winRate: '71.4%',
      matchesPlayed: 28,
      streak: 3,
    ),
    const LeaderboardEntry(
      rank: 10,
      participantName: 'Khoa_SupportGod',
      teamTag: 'SGP',
      points: 330,
      winRate: '70.2%',
      matchesPlayed: 30,
      streak: 4,
    ),
    const LeaderboardEntry(
      rank: 14,
      participantName: 'VanKhanh_Pro (Bạn)',
      teamTag: 'SFA',
      points: 320,
      winRate: '68.8%',
      matchesPlayed: 24,
      streak: 3,
      equippedTitle: 'Kỷ Luật Thép',
      isCurrentUser: true,
    ),
  ];

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToMyRank() {
    HapticFeedback.selectionClick();
    _scrollController.animateTo(
      _scrollController.position.maxScrollExtent,
      duration: const Duration(milliseconds: 500),
      curve: Curves.easeOutCubic,
    );
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Đang định vị thứ hạng #14 của bạn trên bảng tổng sắp.'),
        duration: Duration(seconds: 2),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text('BẢNG XẾP HẠNG DANH VỌNG', style: EsportsTypography.titleLarge),
        actions: [
          IconButton(
            icon: const Icon(Icons.info_outline_rounded, color: EsportsColors.textMuted),
            tooltip: 'Quy tắc tính điểm & Tie-breakers',
            onPressed: () => _showRulesDialog(context),
          ),
        ],
      ),
      body: Column(
        children: [
          // 1. Season Finality State Banner (Dev §18.2)
          _buildSeasonStatusBanner(),

          // 2. Filter Bar
          _buildFilterBar(),

          // 3. Scrollable List with Top 3 Podium and Rows
          Expanded(
            child: ListView(
              controller: _scrollController,
              padding: EsportsSpacing.screenPadding,
              children: [
                // Top 3 Podium Cards
                _buildPodiumTop3Section(),
                const SizedBox(height: EsportsSpacing.lg),

                // Table Header
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  child: Row(
                    children: [
                      Text('HẠNG', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
                      const SizedBox(width: 24),
                      Text('TUYỂN THỦ', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
                      const Spacer(),
                      Text('ĐIỂM TỔNG', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
                    ],
                  ),
                ),

                // Leaderboard Rows
                ..._entries.map((entry) => _buildLeaderboardTile(entry)),
                const SizedBox(height: 70), // Khoảng trống cho sticky bottom bar
              ],
            ),
          ),
        ],
      ),

      // 4. Sticky "My Rank" Bottom Persistent Bar (Dev §18.2)
      bottomNavigationBar: _buildStickyMyRankBar(),
    );
  }

  Widget _buildSeasonStatusBanner() {
    final status = widget.seasonStatus;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      color: status.color.withValues(alpha: 0.12),
      child: Row(
        children: [
          Icon(Icons.shield_outlined, size: 16, color: status.color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              status == LeaderboardSeasonStatus.active
                  ? 'MÙA 1 KHỞI NGUYÊN • ĐANG THI ĐẤU (ĐIỂM LIÊN TỤC BIẾN ĐỘNG)'
                  : 'MÙA 1 KHỞI NGUYÊN • KẾT QUẢ ĐÃ CHỐT FINAL (ĐANG PHÂN BỔ THƯỞNG)',
              style: EsportsTypography.labelSmall.copyWith(
                color: status.color,
                fontWeight: FontWeight.bold,
                fontSize: 10,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFilterBar() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: const BoxDecoration(
        color: EsportsColors.bgSurface,
        border: Border(bottom: BorderSide(color: EsportsColors.strokeSubtle)),
      ),
      child: Row(
        children: [
          // Filter Game
          Expanded(
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: EsportsColors.bgElevated,
                borderRadius: BorderRadius.circular(8),
              ),
              child: DropdownButtonHideUnderline(
                child: DropdownButton<String>(
                  value: _selectedGame,
                  isDense: true,
                  dropdownColor: EsportsColors.bgElevated,
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.accentPrimary,
                    fontWeight: FontWeight.bold,
                  ),
                  icon: const Icon(Icons.arrow_drop_down, color: EsportsColors.accentPrimary),
                  items: const [
                    DropdownMenuItem(value: 'LIÊN QUÂN MOBILE', child: Text('LIÊN QUÂN MOBILE')),
                    DropdownMenuItem(value: 'TỐC CHIẾN', child: Text('LMHT: TỐC CHIẾN')),
                  ],
                  onChanged: (val) {
                    if (val != null) setState(() => _selectedGame = val);
                  },
                ),
              ),
            ),
          ),
          const SizedBox(width: 10),

          // Filter Category
          Expanded(
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: EsportsColors.bgElevated,
                borderRadius: BorderRadius.circular(8),
              ),
              child: DropdownButtonHideUnderline(
                child: DropdownButton<String>(
                  value: _selectedCategory,
                  isDense: true,
                  dropdownColor: EsportsColors.bgElevated,
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.textPrimary,
                    fontWeight: FontWeight.bold,
                  ),
                  icon: const Icon(Icons.arrow_drop_down, color: EsportsColors.textMuted),
                  items: const [
                    DropdownMenuItem(value: 'CÁ NHÂN', child: Text('CÁ NHÂN (1v1/Solo)')),
                    DropdownMenuItem(value: 'ĐỘI TUYỂN', child: Text('CHIẾN ĐỘI (5v5)')),
                  ],
                  onChanged: (val) {
                    if (val != null) setState(() => _selectedCategory = val);
                  },
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPodiumTop3Section() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'TOP 3 CAO THỦ DANH VỌNG',
              style: EsportsTypography.titleSmall.copyWith(
                color: EsportsColors.rank1Gold,
                fontWeight: FontWeight.bold,
              ),
            ),
            Text(
              'Phân bổ 50% - 30% - 20%',
              style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
            ),
          ],
        ),
        const SizedBox(height: EsportsSpacing.sm),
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

            // Top 1 Gold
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
      ],
    );
  }

  Widget _buildLeaderboardTile(LeaderboardEntry entry) {
    final isUser = entry.isCurrentUser;

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: isUser
            ? EsportsColors.accentPrimary.withValues(alpha: 0.12)
            : EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: isUser ? EsportsColors.accentPrimary : EsportsColors.strokeSubtle,
          width: isUser ? 1.5 : 1,
        ),
        boxShadow: isUser
            ? [
                BoxShadow(
                  color: EsportsColors.accentPrimary.withValues(alpha: 0.2),
                  blurRadius: 8,
                  offset: const Offset(0, 2),
                ),
              ]
            : null,
      ),
      child: Row(
        children: [
          // Rank Badge
          Container(
            width: 32,
            alignment: Alignment.center,
            child: Text(
              '#${entry.rank}',
              style: EsportsTypography.titleSmall.copyWith(
                fontWeight: FontWeight.bold,
                color: isUser ? EsportsColors.accentPrimary : EsportsColors.textSecondary,
              ),
            ),
          ),
          const SizedBox(width: 8),

          // Avatar With Small Prestige Glow
          AvatarWithPrestigeFrame(
            size: 38,
            initials: entry.teamTag,
            borderGradient: isUser ? EsportsColors.primaryGradient : null,
          ),
          const SizedBox(width: 12),

          // Player Info & Title
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      '[${entry.teamTag}] ',
                      style: EsportsTypography.labelMedium.copyWith(
                        color: EsportsColors.accentPrimary,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    Flexible(
                      child: Text(
                        entry.participantName,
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
                if (entry.equippedTitle != null)
                  Container(
                    margin: const EdgeInsets.only(top: 2, bottom: 2),
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                    decoration: BoxDecoration(
                      color: EsportsColors.accentSecondary.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: Text(
                      entry.equippedTitle!,
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.accentSecondary,
                        fontSize: 9,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                Text(
                  'Tỉ lệ thắng: ${entry.winRate} • Chuỗi: ${entry.streak} trận',
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.textMuted,
                    fontSize: 10,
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
                '${entry.points}',
                style: EsportsTypography.numericMedium.copyWith(
                  color: EsportsColors.rank1Gold,
                  fontWeight: FontWeight.bold,
                ),
              ),
              Text(
                'Điểm',
                style: EsportsTypography.labelSmall.copyWith(
                  color: EsportsColors.textMuted,
                  fontSize: 10,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// Sticky "My Rank" Bottom Persistent Bar (Dev §18.2)
  Widget _buildStickyMyRankBar() {
    return Container(
      decoration: BoxDecoration(
        color: EsportsColors.bgElevated,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.6),
            blurRadius: 16,
            offset: const Offset(0, -4),
          ),
        ],
        border: const Border(
          top: BorderSide(color: EsportsColors.accentPrimary, width: 1.5),
        ),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      child: SafeArea(
        child: Row(
          children: [
            // Avatar
            const AvatarWithPrestigeFrame(
              size: 42,
              initials: 'VK',
              rankBadge: 14,
            ),
            const SizedBox(width: 12),

            // Rank & Points Summary
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        '#14 VanKhanh_Pro (Bạn)',
                        style: EsportsTypography.bodyMedium.copyWith(
                          fontWeight: FontWeight.bold,
                          color: EsportsColors.accentPrimary,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                        decoration: BoxDecoration(
                          color: EsportsColors.rank1Gold.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          '320 Điểm',
                          style: EsportsTypography.labelSmall.copyWith(
                            color: EsportsColors.rank1Gold,
                            fontWeight: FontWeight.bold,
                            fontSize: 10,
                          ),
                        ),
                      ),
                    ],
                  ),
                  Text(
                    'Cần +15 Điểm để vào Top 10 • Tỉ lệ thắng: 68.8%',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: EsportsColors.textMuted,
                      fontSize: 10,
                    ),
                  ),
                ],
              ),
            ),

            // CTA Button cuộn tới thứ hạng của tôi
            ElevatedButton.icon(
              onPressed: _scrollToMyRank,
              icon: const Icon(Icons.my_location, size: 14),
              label: const Text('VỊ TRÍ'),
              style: ElevatedButton.styleFrom(
                backgroundColor: EsportsColors.accentPrimary,
                foregroundColor: Colors.black,
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showRulesDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: EsportsColors.bgElevated,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: EsportsColors.strokeSubtle),
        ),
        title: Row(
          children: [
            const Icon(Icons.gavel_rounded, color: EsportsColors.accentPrimary, size: 20),
            const SizedBox(width: 8),
            Text('TIÊU CHÍ PHÂN ĐỊNH HẠNG', style: EsportsTypography.titleSmall),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Thứ tự tiêu chí phân định khi bằng điểm (Tie-Breakers):',
              style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary),
            ),
            const SizedBox(height: 10),
            _buildRuleItem('1. Tổng số chức vô địch giải đấu trong mùa'),
            _buildRuleItem('2. Tỷ lệ thắng trận đối đầu trực tiếp (Head-to-head)'),
            _buildRuleItem('3. Điểm kỷ luật Fair-play (0 phát sinh khiếu nại)'),
            _buildRuleItem('4. Thời gian hoàn thành giải sớm hơn (Timestamp Priority)'),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('ĐÃ HIỂU', style: TextStyle(color: EsportsColors.accentPrimary)),
          ),
        ],
      ),
    );
  }

  Widget _buildRuleItem(String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        text,
        style: EsportsTypography.labelSmall.copyWith(
          color: EsportsColors.textPrimary,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}
