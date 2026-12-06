import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../domain/community_model.dart';
import 'widgets/report_safety_dialog.dart';
import '../../../shared/widgets/avatar_with_prestige_frame.dart';

/// Màn hình Chi Tiết Chiến Đội Cộng Đồng (COMM-002).
/// Ánh xạ Section 19 trong Dev_Frontend_Work_Package_v2.5.
class CommunityTeamDetailScreen extends StatefulWidget {
  final CommunityTeam initialTeam;

  const CommunityTeamDetailScreen({
    super.key,
    required this.initialTeam,
  });

  @override
  State<CommunityTeamDetailScreen> createState() => _CommunityTeamDetailScreenState();
}

class _CommunityTeamDetailScreenState extends State<CommunityTeamDetailScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  late CommunityTeam _team;
  bool _hasApplied = false;

  @override
  void initState() {
    super.initState();
    _team = widget.initialTeam;
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  void _handleApplyToTeam() {
    HapticFeedback.heavyImpact();
    setState(() => _hasApplied = true);

    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('✓ Đã gửi đơn gia nhập đến Ban Quản Trị chiến đội [${_team.tag}] ${_team.name}!'),
        backgroundColor: EsportsColors.statusSuccess,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text('[${_team.tag}] ${_team.name}', style: EsportsTypography.titleMedium),
        actions: [
          IconButton(
            icon: const Icon(Icons.more_vert_rounded, color: EsportsColors.textMuted),
            tooltip: 'Tùy chọn an toàn',
            onPressed: () {
              ReportSafetyDialog.show(
                context,
                targetName: '[${_team.tag}] ${_team.name}',
                targetType: 'Chiến đội',
              );
            },
          ),
        ],
      ),
      body: NestedScrollView(
        headerSliverBuilder: (context, innerBoxIsScrolled) => [
          SliverToBoxAdapter(
            child: Padding(
              padding: EsportsSpacing.screenPadding,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Team Hero Header
                  _buildTeamHeroBanner(),
                  const SizedBox(height: EsportsSpacing.md),

                  // Quick Stats Row
                  _buildStatsRow(),
                  const SizedBox(height: EsportsSpacing.md),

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
                      tabs: [
                        Tab(text: 'ĐỘI HÌNH (${_team.members.length})'),
                        Tab(text: 'PHÒNG TRUYỀN THỐNG (${_team.trophies.length})'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
        body: TabBarView(
          controller: _tabController,
          children: [
            // Tab 1: Roster
            _buildRosterTab(),

            // Tab 2: Trophies
            _buildTrophiesTab(),
          ],
        ),
      ),
      bottomNavigationBar: _buildApplyBottomBar(),
    );
  }

  Widget _buildTeamHeroBanner() {
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        gradient: _team.bannerGradient,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: EsportsColors.accentPrimary.withValues(alpha: 0.4)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.4),
            blurRadius: 16,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              AvatarWithPrestigeFrame(
                size: 60,
                initials: _team.tag,
                borderGradient: _team.bannerGradient,
                glowColor: EsportsColors.accentPrimary,
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: EsportsColors.accentPrimary.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(4),
                            border: Border.all(color: EsportsColors.accentPrimary),
                          ),
                          child: Text(
                            _team.tag,
                            style: EsportsTypography.labelSmall.copyWith(
                              color: EsportsColors.accentPrimary,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Flexible(
                          child: Text(
                            _team.name,
                            style: EsportsTypography.titleMedium.copyWith(
                              color: Colors.white,
                              fontWeight: FontWeight.bold,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _team.gameName,
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Tier: ${_team.rankTier} • ${_team.seasonPoints} Điểm Mùa',
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.rank1Gold,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            _team.bio,
            style: EsportsTypography.bodySmall.copyWith(
              color: EsportsColors.textSecondary,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatsRow() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceAround,
        children: [
          _buildStatCol('THÀNH VIÊN', '${_team.memberCount}/${_team.maxMembers}', EsportsColors.accentPrimary),
          Container(width: 1, height: 28, color: EsportsColors.strokeSubtle),
          _buildStatCol('TỈ LỆ THẮNG', _team.winRate, EsportsColors.statusSuccess),
          Container(width: 1, height: 28, color: EsportsColors.strokeSubtle),
          _buildStatCol('CÚP VÔ ĐỊCH', '${_team.trophies.length}', EsportsColors.rank1Gold),
          Container(width: 1, height: 28, color: EsportsColors.strokeSubtle),
          _buildStatCol('TRẠNG THÁI', _team.isRecruiting ? 'ĐANG TUYỂN' : 'ĐỦ QUÂN', _team.isRecruiting ? EsportsColors.statusSuccess : EsportsColors.textMuted),
        ],
      ),
    );
  }

  Widget _buildStatCol(String label, String value, Color color) {
    return Column(
      children: [
        Text(label, style: EsportsTypography.labelSmall.copyWith(fontSize: 9, color: EsportsColors.textMuted)),
        const SizedBox(height: 2),
        Text(
          value,
          style: EsportsTypography.labelMedium.copyWith(
            color: color,
            fontWeight: FontWeight.bold,
          ),
        ),
      ],
    );
  }

  Widget _buildRosterTab() {
    return ListView.builder(
      padding: EsportsSpacing.screenPadding,
      itemCount: _team.members.length,
      itemBuilder: (context, index) {
        final member = _team.members[index];

        return Container(
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: EsportsColors.bgSurface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: member.role == CommunityMemberRole.captain
                  ? EsportsColors.rank1Gold.withValues(alpha: 0.5)
                  : EsportsColors.strokeSubtle,
            ),
          ),
          child: Row(
            children: [
              AvatarWithPrestigeFrame(
                size: 44,
                initials: member.tag,
                borderGradient: member.frameGradient,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          member.name,
                          style: EsportsTypography.bodyMedium.copyWith(
                            fontWeight: FontWeight.bold,
                            color: Colors.white,
                          ),
                        ),
                        if (member.titleBadge != null) ...[
                          const SizedBox(width: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                            decoration: BoxDecoration(
                              color: EsportsColors.rank1Gold.withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(4),
                              border: Border.all(color: EsportsColors.rank1Gold.withValues(alpha: 0.4)),
                            ),
                            child: Text(
                              member.titleBadge!,
                              style: EsportsTypography.labelSmall.copyWith(
                                color: EsportsColors.rank1Gold,
                                fontSize: 9,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        ],
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                          decoration: BoxDecoration(
                            color: member.role.color.withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: Text(
                            member.role.label,
                            style: EsportsTypography.labelSmall.copyWith(
                              color: member.role.color,
                              fontSize: 9,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Icon(member.gameRole.icon, size: 14, color: EsportsColors.accentPrimary),
                        const SizedBox(width: 4),
                        Text(
                          member.gameRole.label,
                          style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textSecondary, fontSize: 10),
                        ),
                        const SizedBox(width: 10),
                        Text(
                          'Winrate: ${member.winRate} (${member.matchesPlayed} trận)',
                          style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontSize: 10),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildTrophiesTab() {
    if (_team.trophies.isEmpty) {
      return Center(
        child: Text('Chiến đội chưa có cúp trong phòng truyền thống.', style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textMuted)),
      );
    }

    return ListView.builder(
      padding: EsportsSpacing.screenPadding,
      itemCount: _team.trophies.length,
      itemBuilder: (context, index) {
        final trophy = _team.trophies[index];

        return Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: EsportsColors.bgSurface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: EsportsColors.rank1Gold.withValues(alpha: 0.4)),
          ),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: EsportsColors.rank1Gold.withValues(alpha: 0.15),
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.emoji_events_rounded, color: EsportsColors.rank1Gold, size: 24),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      trophy.title,
                      style: EsportsTypography.bodyMedium.copyWith(
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${trophy.tournamentName} • ${trophy.season}',
                      style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textSecondary),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Thứ hạng: ${trophy.placement} • Thưởng: +${trophy.prizeV} V',
                      style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.rank1Gold, fontSize: 11),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildApplyBottomBar() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: const BoxDecoration(
        color: EsportsColors.bgElevated,
        border: Border(top: BorderSide(color: EsportsColors.strokeSubtle)),
      ),
      child: SafeArea(
        child: SizedBox(
          width: double.infinity,
          height: 48,
          child: ElevatedButton(
            onPressed: (_team.isRecruiting && !_hasApplied) ? _handleApplyToTeam : null,
            style: ElevatedButton.styleFrom(
              backgroundColor: EsportsColors.accentPrimary,
              foregroundColor: Colors.black,
              disabledBackgroundColor: EsportsColors.bgSurface,
              disabledForegroundColor: EsportsColors.textDisabled,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            child: Text(
              _hasApplied
                  ? 'ĐÃ GỬI ĐƠN ỨNG TUYỂN (CHỜ DUYỆT)'
                  : (_team.isRecruiting ? 'GỬI ĐƠN ỨNG TUYỂN VÀO CHIẾN ĐỘI' : 'CHIẾN ĐỘI HIỆN KHÔNG TUYỂN QUÂN'),
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
          ),
        ),
      ),
    );
  }
}
