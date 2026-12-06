import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../domain/community_model.dart';
import 'community_team_detail_screen.dart';
import 'recruitment_board_screen.dart';
import '../../../shared/widgets/avatar_with_prestige_frame.dart';

/// Màn hình Khám Phá Chiến Đội Cộng Đồng (COMM-001).
/// Ánh xạ Section 19 trong Dev_Frontend_Work_Package_v2.5.
class CommunityTeamsScreen extends StatefulWidget {
  const CommunityTeamsScreen({super.key});

  @override
  State<CommunityTeamsScreen> createState() => _CommunityTeamsScreenState();
}

class _CommunityTeamsScreenState extends State<CommunityTeamsScreen> {
  String _searchQuery = '';
  final String _selectedGame = 'TẤT CẢ';
  bool _onlyRecruiting = false;

  late List<CommunityTeam> _allTeams;

  @override
  void initState() {
    super.initState();
    _allTeams = List.from(sampleCommunityTeams);
  }

  List<CommunityTeam> get _filteredTeams {
    return _allTeams.where((team) {
      if (_selectedGame != 'TẤT CẢ' && team.gameName != _selectedGame) return false;
      if (_onlyRecruiting && !team.isRecruiting) return false;
      if (_searchQuery.isNotEmpty) {
        final q = _searchQuery.toLowerCase();
        final matchName = team.name.toLowerCase().contains(q);
        final matchTag = team.tag.toLowerCase().contains(q);
        if (!matchName && !matchTag) return false;
      }
      return true;
    }).toList();
  }

  void _showCreateTeamDialog() {
    final nameController = TextEditingController();
    final tagController = TextEditingController();
    final bioController = TextEditingController();

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: EsportsColors.bgElevated,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: EsportsColors.strokeSubtle),
        ),
        title: Row(
          children: [
            const Icon(Icons.shield_rounded, color: EsportsColors.accentPrimary, size: 22),
            const SizedBox(width: 8),
            Text('TẠO CHIẾN ĐỘI CỘNG ĐỒNG', style: EsportsTypography.titleSmall),
          ],
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                margin: const EdgeInsets.only(bottom: 12),
                decoration: BoxDecoration(
                  color: EsportsColors.accentPrimary.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: EsportsColors.accentPrimary.withValues(alpha: 0.3)),
                ),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(Icons.info_outline_rounded, size: 16, color: EsportsColors.accentPrimary),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Bất biến Spec §19: CommunityTeam là định danh bền vững (Persistent Identity), hoàn toàn độc lập với TournamentTeam đăng ký slot giải đấu.',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.textSecondary,
                          fontSize: 10,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              TextField(
                controller: nameController,
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(
                  labelText: 'Tên chiến đội',
                  hintText: 'e.g. Phoenix Gaming',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: tagController,
                maxLength: 5,
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(
                  labelText: 'Tag viết tắt (2-5 ký tự)',
                  hintText: 'e.g. PHX',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: bioController,
                maxLines: 2,
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(
                  labelText: 'Khẩu hiệu / Giới thiệu',
                  hintText: 'Mô tả định hướng của đội...',
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('HỦY', style: TextStyle(color: EsportsColors.textMuted)),
          ),
          ElevatedButton(
            onPressed: () {
              if (nameController.text.trim().isEmpty || tagController.text.trim().isEmpty) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Vui lòng nhập đầy đủ Tên và Tag chiến đội!')),
                );
                return;
              }
              Navigator.pop(ctx);
              HapticFeedback.heavyImpact();
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('✓ Đã tạo thành công chiến đội [${tagController.text.toUpperCase()}] ${nameController.text}!'),
                  backgroundColor: EsportsColors.statusSuccess,
                ),
              );
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: EsportsColors.accentPrimary,
              foregroundColor: Colors.black,
            ),
            child: const Text('TẠO ĐỘI', style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final list = _filteredTeams;

    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text('CHIẾN ĐỘI CỘNG ĐỒNG (COMMUNITY)', style: EsportsTypography.titleMedium),
        actions: [
          IconButton(
            icon: const Icon(Icons.person_search_rounded, color: EsportsColors.accentPrimary),
            tooltip: 'Thị trường tuyển quân (LFT/LFM)',
            onPressed: () {
              HapticFeedback.lightImpact();
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const RecruitmentBoardScreen()),
              );
            },
          ),
        ],
      ),
      body: Column(
        children: [
          // Search & Quick Access Bar
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            color: EsportsColors.bgSurface,
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        onChanged: (val) => setState(() => _searchQuery = val),
                        style: const TextStyle(color: Colors.white, fontSize: 13),
                        decoration: InputDecoration(
                          hintText: 'Tìm theo tên chiến đội hoặc Tag...',
                          prefixIcon: const Icon(Icons.search, size: 18, color: EsportsColors.textMuted),
                          filled: true,
                          fillColor: EsportsColors.bgElevated,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(8),
                            borderSide: BorderSide.none,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton.icon(
                      onPressed: _showCreateTeamDialog,
                      icon: const Icon(Icons.add, size: 16),
                      label: const Text('TẠO ĐỘI'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: EsportsColors.accentPrimary,
                        foregroundColor: Colors.black,
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    // Filter recruiting toggle
                    InkWell(
                      onTap: () => setState(() => _onlyRecruiting = !_onlyRecruiting),
                      child: Row(
                        children: [
                          Checkbox(
                            value: _onlyRecruiting,
                            onChanged: (val) => setState(() => _onlyRecruiting = val ?? false),
                            activeColor: EsportsColors.accentPrimary,
                            materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                          Text(
                            'Chỉ hiện đội đang tuyển quân',
                            style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textSecondary),
                          ),
                        ],
                      ),
                    ),
                    const Spacer(),
                    Text(
                      '${list.length} Chiến đội',
                      style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
                    ),
                  ],
                ),
              ],
            ),
          ),

          // Teams List
          Expanded(
            child: list.isEmpty
                ? Center(
                    child: Text('Không tìm thấy chiến đội nào phù hợp.', style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textMuted)),
                  )
                : ListView.builder(
                    padding: EsportsSpacing.screenPadding,
                    itemCount: list.length,
                    itemBuilder: (context, index) {
                      final team = list[index];

                      return Container(
                        margin: const EdgeInsets.only(bottom: 14),
                        decoration: BoxDecoration(
                          color: EsportsColors.bgSurface,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: EsportsColors.strokeSubtle),
                        ),
                        child: Material(
                          color: Colors.transparent,
                          borderRadius: BorderRadius.circular(14),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(14),
                            onTap: () {
                              HapticFeedback.lightImpact();
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => CommunityTeamDetailScreen(initialTeam: team),
                                ),
                              );
                            },
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      AvatarWithPrestigeFrame(
                                        size: 46,
                                        initials: team.tag,
                                        borderGradient: team.bannerGradient,
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Container(
                                                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                                                  decoration: BoxDecoration(
                                                    color: EsportsColors.accentPrimary.withValues(alpha: 0.15),
                                                    borderRadius: BorderRadius.circular(4),
                                                  ),
                                                  child: Text(
                                                    team.tag,
                                                    style: EsportsTypography.labelSmall.copyWith(
                                                      color: EsportsColors.accentPrimary,
                                                      fontWeight: FontWeight.bold,
                                                      fontSize: 10,
                                                    ),
                                                  ),
                                                ),
                                                const SizedBox(width: 8),
                                                Flexible(
                                                  child: Text(
                                                    team.name,
                                                    style: EsportsTypography.bodyMedium.copyWith(
                                                      fontWeight: FontWeight.bold,
                                                      color: Colors.white,
                                                    ),
                                                    maxLines: 1,
                                                    overflow: TextOverflow.ellipsis,
                                                  ),
                                                ),
                                              ],
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              '${team.gameName} • Tier: ${team.rankTier}',
                                              style: EsportsTypography.labelSmall.copyWith(
                                                color: EsportsColors.textMuted,
                                                fontSize: 10,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                      if (team.isRecruiting)
                                        Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                          decoration: BoxDecoration(
                                            color: EsportsColors.statusSuccess.withValues(alpha: 0.15),
                                            borderRadius: BorderRadius.circular(6),
                                            border: Border.all(color: EsportsColors.statusSuccess.withValues(alpha: 0.6)),
                                          ),
                                          child: Text(
                                            'TUYỂN QUÂN',
                                            style: EsportsTypography.labelSmall.copyWith(
                                              color: EsportsColors.statusSuccess,
                                              fontWeight: FontWeight.bold,
                                              fontSize: 9,
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    team.bio,
                                    style: EsportsTypography.bodySmall.copyWith(
                                      color: EsportsColors.textSecondary,
                                      fontSize: 11,
                                    ),
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  const SizedBox(height: 10),
                                  Row(
                                    children: [
                                      Text(
                                        'Thành viên: ${team.memberCount}/${team.maxMembers}',
                                        style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
                                      ),
                                      const SizedBox(width: 12),
                                      Text(
                                        'Tỉ lệ thắng: ${team.winRate}',
                                        style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.statusSuccess),
                                      ),
                                      const SizedBox(width: 12),
                                      Text(
                                        'Cúp: ${team.trophies.length}',
                                        style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.rank1Gold),
                                      ),
                                      const Spacer(),
                                      Text(
                                        'Xem chi tiết ›',
                                        style: EsportsTypography.labelSmall.copyWith(
                                          color: EsportsColors.accentPrimary,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
