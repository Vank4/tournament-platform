import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../domain/community_model.dart';
import 'widgets/report_safety_dialog.dart';

/// Bảng Tuyển Mộ Chiến Đội & Tìm Đội (COMM-003 - Recruitment / LFT P1).
/// Ánh xạ Section 19 trong Dev_Frontend_Work_Package_v2.5.
class RecruitmentBoardScreen extends StatefulWidget {
  const RecruitmentBoardScreen({super.key});

  @override
  State<RecruitmentBoardScreen> createState() => _RecruitmentBoardScreenState();
}

class _RecruitmentBoardScreenState extends State<RecruitmentBoardScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  GameRole? _selectedRoleFilter;

  final List<RecruitmentPost> _lfmPosts = [
    RecruitmentPost(
      id: 'LFM-01',
      type: RecruitmentType.lookingForMember,
      title: 'Tuyển 01 Đi Rừng (Jungle) try-hard Giải Mùa 1',
      authorName: 'Lai Bâng (Captain)',
      teamTag: 'SGP',
      game: 'Liên Quân Mobile',
      targetRole: GameRole.jungle,
      minRank: 'Cao Thủ 30⭐',
      description: 'Cần tuyển 1 Rừng đánh chuẩn meta, bể tướng rộng (Florentino, Nakroth, Keera). Luyện tập 20h - 22h tối thứ 2/4/6.',
      createdAt: DateTime(2026, 10, 20),
    ),
    RecruitmentPost(
      id: 'LFM-02',
      type: RecruitmentType.lookingForMember,
      title: 'Tìm Trợ Thủ / Support có tư duy bao quát bản đồ',
      authorName: 'Han (Captain)',
      teamTag: 'VGM',
      game: 'Liên Quân Mobile',
      targetRole: GameRole.support,
      minRank: 'Chiến Tướng',
      description: 'Đội hình đã có 4 thành viên cứng, cần 1 Trợ thủ call team tốt, không toxic, cam kết tham gia đủ các tuần thi đấu.',
      createdAt: DateTime(2026, 10, 19),
    ),
    RecruitmentPost(
      id: 'LFM-03',
      type: RecruitmentType.lookingForMember,
      title: 'Chiến đội Alpha tuyển Xạ Thủ bắn cháy máy',
      authorName: 'Elly',
      teamTag: 'FL',
      game: 'Liên Quân Mobile',
      targetRole: GameRole.adCarry,
      minRank: 'Tinh Anh I',
      description: 'Mục tiêu cọ xát và giành vé vào Bán Kết tuần.',
      createdAt: DateTime(2026, 10, 18),
    ),
  ];

  final List<RecruitmentPost> _lftPosts = [
    RecruitmentPost(
      id: 'LFT-01',
      type: RecruitmentType.lookingForTeam,
      title: 'Tuyển thủ Đường Giữa (Mid) tìm team try-hard',
      authorName: 'Maris_MidGod',
      teamTag: 'Tự do',
      game: 'Liên Quân Mobile',
      targetRole: GameRole.mid,
      minRank: 'Cao Thủ 45⭐',
      description: 'Kinh nghiệm thi đấu 3 mùa liên tiếp, tỉ lệ thắng 74.2%, sẵn sàng nghe theo chiến thuật ban huấn luyện.',
      createdAt: DateTime(2026, 10, 21),
    ),
    RecruitmentPost(
      id: 'LFT-02',
      type: RecruitmentType.lookingForTeam,
      title: 'Đường Tà Thần (Top) chuyên solo kill tìm team',
      authorName: 'BirdLB_VGM',
      teamTag: 'Tự do',
      game: 'Liên Quân Mobile',
      targetRole: GameRole.topLane,
      minRank: 'Chiến Tướng',
      description: 'Đánh tốt Omen, Yena, Ryoma, Richter. Cam kết check-in đúng giờ và không bỏ giải.',
      createdAt: DateTime(2026, 10, 20),
    ),
  ];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  void _handleConnectPost(RecruitmentPost post) {
    HapticFeedback.lightImpact();
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          post.type == RecruitmentType.lookingForMember
              ? '✓ Đã gửi thông tin ứng tuyển vào bài đăng của [${post.teamTag}] ${post.authorName}!'
              : '✓ Đã gửi lời mời tham gia chiến đội đến tuyển thủ ${post.authorName}!',
        ),
        backgroundColor: EsportsColors.statusSuccess,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text('THỊ TRƯỜNG TUYỂN QUÂN (LFT/LFM)', style: EsportsTypography.titleMedium),
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: EsportsColors.accentPrimary,
          labelColor: EsportsColors.accentPrimary,
          unselectedLabelColor: EsportsColors.textMuted,
          tabs: const [
            Tab(text: 'CHIẾN ĐỘI TÌM QUÂN (LFM)'),
            Tab(text: 'TUYỂN THỦ TÌM ĐỘI (LFT)'),
          ],
        ),
      ),
      body: Column(
        children: [
          // Social Non-Interference Invariant Banner (Dev §19)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            color: EsportsColors.accentPrimary.withValues(alpha: 0.08),
            child: Row(
              children: [
                const Icon(Icons.shield_outlined, size: 16, color: EsportsColors.accentPrimary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'SOCIAL NON-INTERFERENCE INVARIANT: Kênh chiêu mộ cộng đồng không làm gián đoạn kênh lệnh & thông báo giải đấu chính thức (Dev §19).',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: EsportsColors.accentPrimary,
                      fontSize: 10,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Role Filter Horizontal Scroll
          _buildRoleFilterBar(),

          // Posts List
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                _buildPostsList(_lfmPosts),
                _buildPostsList(_lftPosts),
              ],
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () {
          HapticFeedback.lightImpact();
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Tính năng tạo bài đăng tuyển mộ mới đang mở form.')),
          );
        },
        backgroundColor: EsportsColors.accentPrimary,
        foregroundColor: Colors.black,
        icon: const Icon(Icons.add_comment_rounded),
        label: const Text('ĐĂNG TIN', style: TextStyle(fontWeight: FontWeight.bold)),
      ),
    );
  }

  Widget _buildRoleFilterBar() {
    return Container(
      height: 48,
      padding: const EdgeInsets.symmetric(vertical: 6),
      decoration: const BoxDecoration(
        color: EsportsColors.bgSurface,
        border: Border(bottom: BorderSide(color: EsportsColors.strokeSubtle)),
      ),
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        children: [
          _buildFilterChip('TẤT CẢ VỊ TRÍ', null),
          ...GameRole.values.map((r) => _buildFilterChip(r.label, r)),
        ],
      ),
    );
  }

  Widget _buildFilterChip(String label, GameRole? role) {
    final isSelected = _selectedRoleFilter == role;

    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: FilterChip(
        label: Text(label),
        selected: isSelected,
        onSelected: (_) {
          HapticFeedback.selectionClick();
          setState(() => _selectedRoleFilter = role);
        },
        backgroundColor: EsportsColors.bgElevated,
        selectedColor: EsportsColors.accentPrimary.withValues(alpha: 0.25),
        labelStyle: EsportsTypography.labelSmall.copyWith(
          color: isSelected ? EsportsColors.accentPrimary : EsportsColors.textMuted,
          fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
          fontSize: 10,
        ),
        side: BorderSide(
          color: isSelected ? EsportsColors.accentPrimary : EsportsColors.strokeSubtle,
        ),
      ),
    );
  }

  Widget _buildPostsList(List<RecruitmentPost> allPosts) {
    final filtered = allPosts.where((p) {
      if (_selectedRoleFilter == null) return true;
      return p.targetRole == _selectedRoleFilter;
    }).toList();

    if (filtered.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.search_off_rounded, size: 48, color: EsportsColors.textDisabled),
            const SizedBox(height: 12),
            Text('Không có bài đăng nào phù hợp với vị trí này.', style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textMuted)),
          ],
        ),
      );
    }

    return ListView.builder(
      padding: EsportsSpacing.screenPadding,
      itemCount: filtered.length,
      itemBuilder: (context, index) {
        final post = filtered[index];

        return Container(
          margin: const EdgeInsets.only(bottom: 14),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: EsportsColors.bgSurface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: EsportsColors.strokeSubtle),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Top row: Team/Author & Target Role Tag
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: EsportsColors.accentPrimary.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          post.teamTag,
                          style: EsportsTypography.labelSmall.copyWith(
                            color: EsportsColors.accentPrimary,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        post.authorName,
                        style: EsportsTypography.bodySmall.copyWith(
                          color: EsportsColors.textSecondary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: EsportsColors.bgElevated,
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(color: EsportsColors.strokeSubtle),
                    ),
                    child: Row(
                      children: [
                        Icon(post.targetRole.icon, size: 12, color: EsportsColors.rank1Gold),
                        const SizedBox(width: 4),
                        Text(
                          post.targetRole.label,
                          style: EsportsTypography.labelSmall.copyWith(
                            color: EsportsColors.rank1Gold,
                            fontWeight: FontWeight.bold,
                            fontSize: 10,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),

              // Title
              Text(
                post.title,
                style: EsportsTypography.titleSmall.copyWith(
                  fontWeight: FontWeight.bold,
                  color: Colors.white,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Game: ${post.game} • Yêu cầu: ${post.minRank}',
                style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.accentPrimary, fontSize: 11),
              ),
              const SizedBox(height: 8),

              // Description
              Text(
                post.description,
                style: EsportsTypography.bodySmall.copyWith(
                  color: EsportsColors.textSecondary,
                  height: 1.35,
                ),
              ),
              const SizedBox(height: 14),

              // Bottom Actions Row
              Row(
                children: [
                  IconButton(
                    icon: const Icon(Icons.flag_outlined, size: 18, color: EsportsColors.textDisabled),
                    tooltip: 'Báo cáo bài đăng',
                    onPressed: () {
                      ReportSafetyDialog.show(
                        context,
                        targetName: post.title,
                        targetType: 'Bài đăng',
                      );
                    },
                  ),
                  const Spacer(),
                  ElevatedButton(
                    onPressed: () => _handleConnectPost(post),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: post.type == RecruitmentType.lookingForMember
                          ? EsportsColors.accentPrimary
                          : EsportsColors.accentSecondary,
                      foregroundColor: Colors.black,
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    ),
                    child: Text(
                      post.type == RecruitmentType.lookingForMember ? 'ỨNG TUYỂN NGAY' : 'MỜI VÀO ĐỘI',
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11),
                    ),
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
