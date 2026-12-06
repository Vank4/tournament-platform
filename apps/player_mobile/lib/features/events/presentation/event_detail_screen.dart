import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../domain/event_model.dart';
import 'widgets/dynamic_event_renderer.dart';

/// Màn hình Chi Tiết Chiến Dịch Sự Kiện Động (EVENT-002).
/// Ánh xạ Section 17 & Appendix B trong Dev_Frontend_Work_Package_v2.5.
class EventDetailScreen extends StatefulWidget {
  final EventCampaign initialCampaign;

  const EventDetailScreen({
    super.key,
    required this.initialCampaign,
  });

  @override
  State<EventDetailScreen> createState() => _EventDetailScreenState();
}

class _EventDetailScreenState extends State<EventDetailScreen> {
  late EventCampaign _campaign;
  bool _isClaiming = false;

  @override
  void initState() {
    super.initState();
    _campaign = widget.initialCampaign;
  }

  Future<void> _handleClaimRewards() async {
    setState(() => _isClaiming = true);

    // Giả lập Server Authoritative Claim Acknowledgement
    await Future.delayed(const Duration(milliseconds: 600));

    if (!mounted) return;

    final updatedRewards = _campaign.rewards.map((reward) {
      if (reward.isUnlocked && !reward.isClaimed) {
        return reward.copyWith(isClaimed: true);
      }
      return reward;
    }).toList();

    setState(() {
      _campaign = _campaign.copyWith(rewards: updatedRewards);
      _isClaiming = false;
    });

    HapticFeedback.heavyImpact();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: const [
            Icon(Icons.check_circle_rounded, color: Colors.white),
            SizedBox(width: 10),
            Expanded(
              child: Text('✓ Đã nhận thành công phần thưởng chiến dịch vào Ví và Hồ sơ!'),
            ),
          ],
        ),
        backgroundColor: EsportsColors.statusSuccess,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        title: Text(_campaign.title.toUpperCase(), style: EsportsTypography.titleMedium),
        elevation: 0,
      ),
      body: DynamicEventRenderer(
        campaign: _campaign,
        isClaiming: _isClaiming,
        onClaimRewards: _handleClaimRewards,
      ),
    );
  }
}
