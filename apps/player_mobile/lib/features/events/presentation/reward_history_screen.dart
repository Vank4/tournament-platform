import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import '../domain/event_model.dart';

/// Màn hình Lịch Sử Nhận Thưởng Sự Kiện & Mùa Giải (EVENT-003).
/// Ánh xạ Section 17 & Appendix B trong Dev_Frontend_Work_Package_v2.5.
class RewardHistoryScreen extends StatelessWidget {
  const RewardHistoryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final historyList = [
      {
        'title': '+150 Điểm Mùa Giải',
        'campaign': 'Chiến Binh Kiên Định (EVT-GENESIS-01)',
        'type': RewardType.seasonPoints,
        'date': '21/10/2026 14:20',
        'reference': 'REW-20261021-001',
      },
      {
        'title': 'Danh Hiệu: "Bá Chủ Đấu Trường"',
        'campaign': 'Chiến Binh Kiên Định (EVT-GENESIS-01)',
        'type': RewardType.titleBadge,
        'date': '21/10/2026 14:20',
        'reference': 'REW-20261021-002',
      },
      {
        'title': '+100 Điểm Khởi Động Mùa 1',
        'campaign': 'Chiến Dịch Khởi Động Mùa 1 (EVT-INIT-00)',
        'type': RewardType.seasonPoints,
        'date': '05/10/2026 09:15',
        'reference': 'REW-20261005-098',
      },
    ];

    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text('LỊCH SỬ PHẦN THƯỞNG', style: EsportsTypography.titleLarge),
      ),
      body: ListView.builder(
        padding: EsportsSpacing.screenPadding,
        itemCount: historyList.length,
        itemBuilder: (context, index) {
          final item = historyList[index];
          final type = item['type'] as RewardType;

          return Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: EsportsColors.bgSurface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: EsportsColors.strokeSubtle),
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: EsportsColors.accentPrimary.withValues(alpha: 0.15),
                    shape: BoxShape.circle,
                  ),
                  child: Icon(type.icon, color: EsportsColors.accentPrimary, size: 22),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item['title'] as String,
                        style: EsportsTypography.bodyMedium.copyWith(
                          fontWeight: FontWeight.bold,
                          color: EsportsColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        item['campaign'] as String,
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Thời gian: ${item['date']} • Ref: ${item['reference']}',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.textMuted,
                          fontSize: 10,
                        ),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: EsportsColors.statusSuccess.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    'ĐÃ KẾT TOÁN',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: EsportsColors.statusSuccess,
                      fontWeight: FontWeight.bold,
                      fontSize: 10,
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
