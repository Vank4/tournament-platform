import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../leaderboard/domain/leaderboard_model.dart';
import '../../../shared/widgets/avatar_with_prestige_frame.dart';

/// Màn hình Bộ Sưu Tập Danh Vọng & Trang Bị Khung Avatar (PROFILE-003).
/// Ánh xạ Section 18.3 trong Dev_Frontend_Work_Package_v2.5.
class PrestigeCollectionScreen extends StatefulWidget {
  const PrestigeCollectionScreen({super.key});

  @override
  State<PrestigeCollectionScreen> createState() => _PrestigeCollectionScreenState();
}

class _PrestigeCollectionScreenState extends State<PrestigeCollectionScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;

  List<PrestigeFrameItem> _frames = [
    const PrestigeFrameItem(
      id: 'frame-genesis-gold',
      name: 'Genesis Gold Master',
      seasonTag: 'MÙA 1',
      description: 'Dành riêng cho Đấu thủ đạt Top 10 Bảng Tổng Sắp Mùa 1.',
      borderGradient: EsportsColors.rank1GoldGradient,
      glowColor: EsportsColors.rank1Gold,
      isUnlocked: true,
      isEquipped: true,
    ),
    const PrestigeFrameItem(
      id: 'frame-cyber-cyan',
      name: 'Cyberpunk Neon Matrix',
      seasonTag: 'ĐẶC CÁCH',
      description: 'Mở khóa khi hoàn thành chuỗi 10 giải đấu đạt kỷ luật Fair-play.',
      borderGradient: EsportsColors.primaryGradient,
      glowColor: EsportsColors.accentPrimary,
      isUnlocked: true,
      isEquipped: false,
    ),
    const PrestigeFrameItem(
      id: 'frame-crimson-apex',
      name: 'Crimson Dragon Apex',
      seasonTag: 'MÙA ĐÔNG 2026',
      description: 'Mở khóa từ chiến dịch Lễ Hội Mùa Đông 2026.',
      borderGradient: LinearGradient(
        colors: [Color(0xFFDC2626), Color(0xFFF43F5E), Color(0xFFFDA4AF)],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ),
      glowColor: Color(0xFFF43F5E),
      isUnlocked: false,
      isEquipped: false,
    ),
  ];

  List<PrestigeTitleItem> _titles = [
    const PrestigeTitleItem(
      id: 'title-undefeated',
      name: 'Bá Chủ Đấu Trường',
      description: 'Giành ít nhất 1 chức vô địch giải đấu với tỷ lệ thắng từ 80%.',
      accentColor: EsportsColors.rank1Gold,
      isUnlocked: true,
      isEquipped: true,
    ),
    const PrestigeTitleItem(
      id: 'title-punctual',
      name: 'Kỷ Luật Thép',
      description: 'Check-in đúng giờ liên tiếp 10 giải đấu mà không cần Operator cảnh báo.',
      accentColor: EsportsColors.accentPrimary,
      isUnlocked: true,
      isEquipped: false,
    ),
    const PrestigeTitleItem(
      id: 'title-forest-god',
      name: 'Thần Rừng Bất Diệt',
      description: 'Đạt danh hiệu MVP trong 5 trận chung kết Liên Quân Mobile.',
      accentColor: EsportsColors.accentSecondary,
      isUnlocked: false,
      isEquipped: false,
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

  void _equipFrame(String frameId) {
    HapticFeedback.selectionClick();
    setState(() {
      _frames = _frames.map((f) {
        return f.copyWith(isEquipped: f.id == frameId);
      }).toList();
    });

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('✓ Đã trang bị Khung Avatar VIP thành công vào Hồ Sơ!'),
        backgroundColor: EsportsColors.statusSuccess,
      ),
    );
  }

  void _equipTitle(String titleId) {
    HapticFeedback.selectionClick();
    setState(() {
      _titles = _titles.map((t) {
        return t.copyWith(isEquipped: t.id == titleId);
      }).toList();
    });

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('✓ Đã cập nhật Danh hiệu hiển thị trên Hồ Sơ!'),
        backgroundColor: EsportsColors.statusSuccess,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final equippedFrame = _frames.firstWhere((f) => f.isEquipped, orElse: () => _frames.first);
    final equippedTitle = _titles.firstWhere((t) => t.isEquipped, orElse: () => _titles.first);

    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text('BỘ SƯU TẬP DANH VỌNG', style: EsportsTypography.titleLarge),
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: EsportsColors.accentPrimary,
          labelColor: EsportsColors.accentPrimary,
          unselectedLabelColor: EsportsColors.textMuted,
          tabs: const [
            Tab(text: 'KHUNG AVATAR (VIP)'),
            Tab(text: 'DANH HIỆU THI ĐẤU'),
          ],
        ),
      ),
      body: Column(
        children: [
          // Live Preview Header Box
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
            decoration: const BoxDecoration(
              color: EsportsColors.bgSurface,
              border: Border(bottom: BorderSide(color: EsportsColors.strokeSubtle)),
            ),
            child: Row(
              children: [
                AvatarWithPrestigeFrame(
                  size: 64,
                  initials: 'VK',
                  borderGradient: equippedFrame.borderGradient,
                  glowColor: equippedFrame.glowColor,
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'XEM TRƯỚC HỒ SƠ ĐANG ÁP DỤNG',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.textMuted,
                          fontSize: 10,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'VanKhanh_Pro',
                        style: EsportsTypography.titleMedium.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: equippedTitle.accentColor.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(4),
                          border: Border.all(color: equippedTitle.accentColor.withValues(alpha: 0.5)),
                        ),
                        child: Text(
                          equippedTitle.name,
                          style: EsportsTypography.labelSmall.copyWith(
                            color: equippedTitle.accentColor,
                            fontWeight: FontWeight.bold,
                            fontSize: 10,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // Tabs content
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                // Tab 1: Khung Avatar
                _buildFramesTab(),

                // Tab 2: Danh hiệu
                _buildTitlesTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFramesTab() {
    return ListView.builder(
      padding: EsportsSpacing.screenPadding,
      itemCount: _frames.length,
      itemBuilder: (context, index) {
        final frame = _frames[index];

        return Container(
          margin: const EdgeInsets.only(bottom: 14),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: EsportsColors.bgSurface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: frame.isEquipped
                  ? EsportsColors.accentPrimary
                  : EsportsColors.strokeSubtle,
              width: frame.isEquipped ? 1.5 : 1,
            ),
          ),
          child: Row(
            children: [
              AvatarWithPrestigeFrame(
                size: 50,
                initials: 'VK',
                borderGradient: frame.borderGradient,
                glowColor: frame.glowColor,
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          frame.name,
                          style: EsportsTypography.bodyMedium.copyWith(
                            fontWeight: FontWeight.bold,
                            color: Colors.white,
                          ),
                        ),
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                          decoration: BoxDecoration(
                            color: EsportsColors.bgElevated,
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: Text(
                            frame.seasonTag,
                            style: EsportsTypography.labelSmall.copyWith(
                              color: EsportsColors.textMuted,
                              fontSize: 9,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      frame.description,
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.textSecondary,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              if (!frame.isUnlocked)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: EsportsColors.bgElevated,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.lock_outline, size: 14, color: EsportsColors.textDisabled),
                      const SizedBox(width: 4),
                      Text(
                        'KHÓA',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.textDisabled,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                )
              else if (frame.isEquipped)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: EsportsColors.accentPrimary.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: EsportsColors.accentPrimary),
                  ),
                  child: Text(
                    'ĐANG DÙNG',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: EsportsColors.accentPrimary,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                )
              else
                OutlinedButton(
                  onPressed: () => _equipFrame(frame.id),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: EsportsColors.textPrimary,
                    side: const BorderSide(color: EsportsColors.strokeSubtle),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                  child: const Text('TRANG BỊ', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildTitlesTab() {
    return ListView.builder(
      padding: EsportsSpacing.screenPadding,
      itemCount: _titles.length,
      itemBuilder: (context, index) {
        final title = _titles[index];

        return Container(
          margin: const EdgeInsets.only(bottom: 14),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: EsportsColors.bgSurface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: title.isEquipped
                  ? title.accentColor
                  : EsportsColors.strokeSubtle,
              width: title.isEquipped ? 1.5 : 1,
            ),
          ),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: title.accentColor.withValues(alpha: 0.15),
                  shape: BoxShape.circle,
                ),
                child: Icon(Icons.verified_rounded, color: title.accentColor, size: 22),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title.name,
                      style: EsportsTypography.bodyMedium.copyWith(
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      title.description,
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.textSecondary,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              if (!title.isUnlocked)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: EsportsColors.bgElevated,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.lock_outline, size: 14, color: EsportsColors.textDisabled),
                      const SizedBox(width: 4),
                      Text(
                        'KHÓA',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.textDisabled,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                )
              else if (title.isEquipped)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: title.accentColor.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: title.accentColor),
                  ),
                  child: Text(
                    'ĐANG DÙNG',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: title.accentColor,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                )
              else
                OutlinedButton(
                  onPressed: () => _equipTitle(title.id),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: EsportsColors.textPrimary,
                    side: const BorderSide(color: EsportsColors.strokeSubtle),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                  child: const Text('KÍCH HOẠT', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                ),
            ],
          ),
        );
      },
    );
  }
}
