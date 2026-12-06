import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../domain/event_model.dart';
import 'event_detail_screen.dart';
import 'reward_history_screen.dart';

/// Màn hình Trung Tâm Chiến Dịch Sự Kiện Động (EVENT-001).
/// Ánh xạ Section 17 & Appendix B trong Dev_Frontend_Work_Package_v2.5.
class EventHubScreen extends StatefulWidget {
  const EventHubScreen({super.key});

  @override
  State<EventHubScreen> createState() => _EventHubScreenState();
}

class _EventHubScreenState extends State<EventHubScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  bool _isLoading = true;

  // Dữ liệu mẫu minh họa các chiến dịch theo schema chung (Generic Schema)
  final List<EventCampaign> _campaigns = [
    EventCampaign(
      id: 'EVT-GENESIS-01',
      title: 'Chiến Binh Kiên Định',
      subtitle: 'Loyal Challenger • Chuỗi thử thách đầu mùa',
      description: 'Hoàn thành các trận đấu hợp lệ và check-in đúng giờ liên tiếp để tích lũy điểm thưởng và danh hiệu quý giá.',
      themeVariant: EventThemeVariant.cyberpunk,
      status: EventLifecycleStatus.active,
      startsAt: DateTime(2026, 10, 1),
      endsAt: DateTime(2026, 11, 15),
      eligibilitySummary: 'Mở cho tất cả tuyển thủ đã liên kết GameAccount Liên Quân Mobile và không có vi phạm cấm thi đấu.',
      objectives: const [
        EventObjective(
          id: 'obj-1',
          title: 'Hoàn thành 5 trận đấu giải',
          description: 'Thi đấu và ghi nhận kết quả hợp lệ tối thiểu 5 trận đấu trong mùa.',
          current: 5,
          target: 5,
          unit: 'trận',
          isCompleted: true,
        ),
        EventObjective(
          id: 'obj-2',
          title: 'Chuỗi 3 trận không phát sinh tranh chấp',
          description: 'Không có khiếu nại hoặc tranh chấp tỷ số trong 3 trận đấu liên tiếp.',
          current: 3,
          target: 3,
          unit: 'trận',
          isCompleted: true,
        ),
        EventObjective(
          id: 'obj-3',
          title: 'Check-in đúng giờ trước giờ thi đấu',
          description: 'Thực hiện xác nhận sẵn sàng thi đấu trước T-3h tối thiểu 3 lần.',
          current: 2,
          target: 3,
          unit: 'lần',
          isCompleted: false,
        ),
      ],
      rewards: const [
        EventReward(
          id: 'rew-1',
          type: RewardType.seasonPoints,
          title: '150 Điểm Mùa Giải',
          valueString: '+150 Points',
          isUnlocked: true,
          isClaimed: false,
        ),
        EventReward(
          id: 'rew-2',
          type: RewardType.titleBadge,
          title: 'Danh Hiệu: "Bá Chủ Đấu Trường"',
          valueString: 'Huy hiệu hồ sơ',
          isUnlocked: true,
          isClaimed: false,
        ),
        EventReward(
          id: 'rew-3',
          type: RewardType.cosmeticFrame,
          title: 'Khung Avatar: "Cyber Master"',
          valueString: 'Vĩnh viễn',
          isUnlocked: false,
          isClaimed: false,
        ),
      ],
    ),
    EventCampaign(
      id: 'EVT-GENESIS-02',
      title: 'Vua Đấu Trường Rực Lửa',
      subtitle: 'Apex Conqueror • Thử thách Vô địch Mùa giải',
      description: 'Giành chiến thắng chung kết giải đấu và đạt tỷ lệ thắng từ 80% trở lên để mở khóa khung avatar Hoàng Kim.',
      themeVariant: EventThemeVariant.goldRoyal,
      status: EventLifecycleStatus.active,
      startsAt: DateTime(2026, 10, 10),
      endsAt: DateTime(2026, 12, 1),
      eligibilitySummary: 'Dành cho các tuyển thủ thi đấu hạng Kim Cương trở lên trong giải đấu chính thức.',
      objectives: const [
        EventObjective(
          id: 'obj-4',
          title: 'Giành 1 chức Vô Địch giải đấu',
          description: 'Đứng đầu bảng đấu giải đấu tuần hoặc giải đấu tháng.',
          current: 1,
          target: 1,
          unit: 'giải',
          isCompleted: true,
        ),
        EventObjective(
          id: 'obj-5',
          title: 'Tỷ lệ thắng trận từ 80%',
          description: 'Đạt tối thiểu 80% tỷ lệ thắng trong các trận đấu chính thức.',
          current: 68,
          target: 80,
          unit: '%',
          isCompleted: false,
        ),
      ],
      rewards: const [
        EventReward(
          id: 'rew-4',
          type: RewardType.cosmeticFrame,
          title: 'Khung Avatar: "Genesis Gold Master"',
          valueString: 'Khung Hoàng Kim Độc Quyền',
          isUnlocked: false,
          isClaimed: false,
        ),
        EventReward(
          id: 'rew-5',
          type: RewardType.vToken,
          title: '50 V Thưởng Thêm',
          valueString: '+50 V',
          isUnlocked: false,
          isClaimed: false,
        ),
      ],
    ),
    EventCampaign(
      id: 'EVT-GENESIS-03',
      title: 'Lễ Hội Esports Mùa Đông 2026',
      subtitle: 'Winter Championship Clash',
      description: 'Đại tiệc thi đấu mùa đông với tổng quỹ thưởng tăng 200% và cơ hội tranh tài cùng các Pro Player hàng đầu.',
      themeVariant: EventThemeVariant.neonCrimson,
      status: EventLifecycleStatus.scheduled,
      startsAt: DateTime(2026, 12, 1),
      endsAt: DateTime(2026, 12, 25),
      eligibilitySummary: 'Mở đăng ký tự do cho tất cả thành viên vào ngày 01/12/2026.',
      objectives: const [
        EventObjective(
          id: 'obj-6',
          title: 'Ghi danh giải đấu Mùa Đông',
          description: 'Tham gia đăng ký đội tuyển hợp lệ trong thời gian mở queue.',
          current: 0,
          target: 1,
          unit: 'đội',
          isCompleted: false,
        ),
      ],
      rewards: const [
        EventReward(
          id: 'rew-6',
          type: RewardType.seasonPoints,
          title: '300 Điểm Mùa Đông',
          valueString: '+300 Points',
          isUnlocked: false,
          isClaimed: false,
        ),
      ],
    ),
  ];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _tabController.addListener(() {
      if (_tabController.indexIsChanging) {
        HapticFeedback.selectionClick();
      }
    });

    Future.delayed(const Duration(milliseconds: 350), () {
      if (mounted) setState(() => _isLoading = false);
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
        title: Text('CHIẾN DỊCH SỰ KIỆN', style: EsportsTypography.titleLarge),
        actions: [
          IconButton(
            icon: const Icon(Icons.history_edu_rounded, color: EsportsColors.accentPrimary),
            tooltip: 'Lịch sử phần thưởng',
            onPressed: () {
              HapticFeedback.lightImpact();
              Navigator.push(
                context,
                MaterialPageRoute(builder: (_) => const RewardHistoryScreen()),
              );
            },
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: EsportsColors.accentPrimary,
          labelColor: EsportsColors.accentPrimary,
          unselectedLabelColor: EsportsColors.textMuted,
          tabs: const [
            Tab(text: 'ĐANG DIỄN RA'),
            Tab(text: 'SẮP DIỄN RA'),
            Tab(text: 'LỊCH SỬ'),
          ],
        ),
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator(color: EsportsColors.accentPrimary))
          : TabBarView(
              controller: _tabController,
              children: [
                _buildCampaignList(
                  _campaigns.where((c) => c.status == EventLifecycleStatus.active).toList(),
                ),
                _buildCampaignList(
                  _campaigns.where((c) => c.status == EventLifecycleStatus.scheduled).toList(),
                ),
                _buildCampaignList(
                  _campaigns.where((c) => c.status == EventLifecycleStatus.archived || c.status == EventLifecycleStatus.ended).toList(),
                ),
              ],
            ),
    );
  }

  Widget _buildCampaignList(List<EventCampaign> list) {
    if (list.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.event_busy_rounded, size: 48, color: EsportsColors.textDisabled),
            const SizedBox(height: 12),
            Text('Không có chiến dịch nào ở mục này.', style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textMuted)),
          ],
        ),
      );
    }

    return ListView.builder(
      padding: EsportsSpacing.screenPadding,
      itemCount: list.length,
      itemBuilder: (context, index) {
        final campaign = list[index];
        final completedCount = campaign.objectives.where((o) => o.isCompleted).length;

        return Container(
          margin: const EdgeInsets.only(bottom: 16),
          decoration: BoxDecoration(
            gradient: campaign.themeVariant.gradient,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: campaign.themeVariant.primaryAccent.withValues(alpha: 0.4),
              width: 1.2,
            ),
            boxShadow: [
              BoxShadow(
                color: campaign.themeVariant.primaryAccent.withValues(alpha: 0.15),
                blurRadius: 10,
                offset: const Offset(0, 3),
              ),
            ],
          ),
          child: Material(
            color: Colors.transparent,
            borderRadius: BorderRadius.circular(16),
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () {
                HapticFeedback.lightImpact();
                Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => EventDetailScreen(initialCampaign: campaign),
                  ),
                );
              },
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: campaign.status.color.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: campaign.status.color),
                          ),
                          child: Text(
                            campaign.status.label,
                            style: EsportsTypography.labelSmall.copyWith(
                              color: campaign.status.color,
                              fontWeight: FontWeight.bold,
                              fontSize: 10,
                            ),
                          ),
                        ),
                        if (campaign.canClaimAny)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: EsportsColors.rank1Gold.withValues(alpha: 0.25),
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(color: EsportsColors.rank1Gold),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.card_giftcard, size: 12, color: EsportsColors.rank1Gold),
                                const SizedBox(width: 4),
                                Text(
                                  'CÓ PHẦN THƯỞNG',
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
                    const SizedBox(height: 12),
                    Text(
                      campaign.title,
                      style: EsportsTypography.titleMedium.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      campaign.subtitle,
                      style: EsportsTypography.bodySmall.copyWith(
                        color: EsportsColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Icon(Icons.flag_rounded, size: 16, color: campaign.themeVariant.primaryAccent),
                        const SizedBox(width: 6),
                        Text(
                          'Tiến độ: $completedCount/${campaign.objectives.length} nhiệm vụ',
                          style: EsportsTypography.labelSmall.copyWith(color: Colors.white),
                        ),
                        const Spacer(),
                        Text(
                          'Xem chi tiết ›',
                          style: EsportsTypography.labelSmall.copyWith(
                            color: campaign.themeVariant.primaryAccent,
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
    );
  }
}
