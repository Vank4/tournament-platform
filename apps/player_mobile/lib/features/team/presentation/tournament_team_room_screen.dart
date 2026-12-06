import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/team_roster_tile.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/tournament_skeletons.dart';

/// Màn hình Phòng Đội Giải Đấu (TEAM-005).
/// Quản lý đội hình, trạng thái giữ cọc ParticipationHold và chuyển giao Captain.
/// Ánh xạ Section 8, 17, 21 trong Dev_Frontend_Work_Package_v2.2.
class TournamentTeamRoomScreen extends StatefulWidget {
  final String tournamentId;
  final String teamId;

  const TournamentTeamRoomScreen({
    super.key,
    required this.tournamentId,
    required this.teamId,
  });

  @override
  State<TournamentTeamRoomScreen> createState() => _TournamentTeamRoomScreenState();
}

class _TournamentTeamRoomScreenState extends State<TournamentTeamRoomScreen> {
  bool _isLoading = true;
  bool _isLeaving = false;

  final List<Map<String, dynamic>> _roster = [
    {
      'name': 'Trần Thế Vinh',
      'uid': 'LQ_8829103',
      'isCaptain': true,
      'isCurrentUser': true,
      'isCheckedIn': true,
      'readiness': TeamMemberReadiness.readyConfirmed,
    },
    {
      'name': 'Nguyễn Hoàng Long',
      'uid': 'LQ_9102847',
      'isCaptain': false,
      'isCurrentUser': false,
      'isCheckedIn': true,
      'readiness': TeamMemberReadiness.readyConfirmed,
    },
    {
      'name': 'Vũ Đức Thịnh',
      'uid': 'LQ_4719204',
      'isCaptain': false,
      'isCurrentUser': false,
      'isCheckedIn': false,
      'readiness': TeamMemberReadiness.issueReported,
    },
    {
      'name': 'Bùi Minh Trí',
      'uid': 'LQ_1029384',
      'isCaptain': false,
      'isCurrentUser': false,
      'isCheckedIn': false,
      'readiness': TeamMemberReadiness.noResponse,
    },
  ];

  void _handleConfirmReadiness() {
    HapticFeedback.mediumImpact();
    setState(() {
      final currentUserIndex = _roster.indexWhere((m) => m['isCurrentUser'] == true);
      if (currentUserIndex != -1) {
        _roster[currentUserIndex]['readiness'] = TeamMemberReadiness.readyConfirmed;
      }
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('✓ Bạn đã xác nhận Sẵn sàng thi đấu (T-3h)!'),
        backgroundColor: EsportsColors.stateSuccess,
        duration: Duration(seconds: 2),
      ),
    );
  }

  void _handleReportIssue() {
    HapticFeedback.lightImpact();
    final textController = TextEditingController();
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: EsportsColors.surfaceZ2,
        shape: RoundedRectangleBorder(
          borderRadius: EsportsSpacing.roundedLg,
          side: const BorderSide(color: EsportsColors.border),
        ),
        title: Text('BÁO CÁO SỰ CỐ KỸ THUẬT (T-3H)', style: EsportsTypography.titleMedium),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Nhập chi tiết sự cố bạn đang gặp phải (mất điện, đường truyền mạng, sự cố thiết bị...) để Operator và đồng đội nắm tình hình:',
              style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary),
            ),
            const SizedBox(height: EsportsSpacing.md),
            TextField(
              controller: textController,
              maxLines: 3,
              style: EsportsTypography.bodyMedium,
              decoration: InputDecoration(
                hintText: 'Ví dụ: Đang bị mất kết nối Wi-Fi, dự kiến phục hồi trong 30 phút...',
                hintStyle: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textMuted),
                filled: true,
                fillColor: EsportsColors.surfaceZ0,
                border: OutlineInputBorder(
                  borderRadius: EsportsSpacing.roundedMd,
                  borderSide: const BorderSide(color: EsportsColors.border),
                ),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('HỦY', style: TextStyle(color: EsportsColors.textMuted)),
          ),
          ElevatedButton(
            onPressed: () {
              HapticFeedback.mediumImpact();
              Navigator.pop(dialogContext);
              setState(() {
                final currentUserIndex = _roster.indexWhere((m) => m['isCurrentUser'] == true);
                if (currentUserIndex != -1) {
                  _roster[currentUserIndex]['readiness'] = TeamMemberReadiness.issueReported;
                }
              });
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('! Đã ghi nhận báo cáo sự cố của bạn. Hãy cố gắng khắc phục trước giờ Check-in!'),
                  backgroundColor: EsportsColors.stateWarning,
                  duration: Duration(seconds: 3),
                ),
              );
            },
            style: ElevatedButton.styleFrom(backgroundColor: EsportsColors.stateWarning),
            child: const Text('GỬI BÁO CÁO', style: TextStyle(color: Colors.black, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  @override
  void initState() {
    super.initState();
    _loadTeamRoomData();
  }

  void _loadTeamRoomData() {
    Future.delayed(const Duration(milliseconds: 600), () {
      if (mounted) {
        setState(() {
          _isLoading = false;
        });
      }
    });
  }

  void _copyInviteLink() {
    HapticFeedback.lightImpact();
    Clipboard.setData(const ClipboardData(text: 'https://tournament.app/join-team?code=TEAM-SFA-01'));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('✓ Đã sao chép liên kết mời thành viên vào đội!'),
        backgroundColor: EsportsColors.primaryCyan,
        duration: Duration(milliseconds: 2000),
      ),
    );
  }

  void _handleLeaveTeam() {
    HapticFeedback.lightImpact();
    showDialog(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: EsportsColors.surfaceZ2,
          shape: RoundedRectangleBorder(
            borderRadius: EsportsSpacing.roundedLg,
            side: const BorderSide(color: EsportsColors.border),
          ),
          title: Row(
            children: [
              const Icon(Icons.exit_to_app, color: EsportsColors.stateDanger, size: 22),
              const SizedBox(width: 10),
              Text('XÁC NHẬN RỜI ĐỘI?', style: EsportsTypography.titleMedium.copyWith(color: EsportsColors.stateDanger)),
            ],
          ),
          content: Text(
            'Bạn sẽ rời khỏi đội này. Vì chưa đến mốc T-3h, tiền cọc 10 V (ParticipationHold) sẽ được giải phóng hoàn trả 100% về số dư KHẢ DỤNG.',
            style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textSecondary),
          ),
          actions: [
            TextButton(
              onPressed: _isLeaving ? null : () => Navigator.pop(dialogContext),
              child: const Text('Ở LẠI', style: TextStyle(color: EsportsColors.textMuted)),
            ),
            ElevatedButton(
              onPressed: _isLeaving
                  ? null
                  : () async {
                      HapticFeedback.heavyImpact();
                      setDialogState(() => _isLeaving = true);
                      await Future.delayed(const Duration(milliseconds: 800));

                      if (!mounted) return;
                      if (dialogContext.mounted) {
                        Navigator.pop(dialogContext);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('✓ Đã rời đội và hoàn trả 10 V cọc về Ví khả dụng!'),
                            backgroundColor: EsportsColors.stateSuccess,
                          ),
                        );
                        context.pop();
                      }
                    },
              style: ElevatedButton.styleFrom(
                backgroundColor: EsportsColors.stateDanger,
                foregroundColor: Colors.white,
              ),
              child: _isLeaving
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation(Colors.white)),
                    )
                  : const Text('RỜI ĐỘI', style: TextStyle(fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      ),
    );
  }

  void _handleTransferCaptain(String playerName) {
    HapticFeedback.lightImpact();
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: EsportsColors.surfaceZ2,
        shape: RoundedRectangleBorder(
          borderRadius: EsportsSpacing.roundedLg,
          side: const BorderSide(color: EsportsColors.border),
        ),
        title: Text('CHUYỂN QUYỀN ĐỘI TRƯỞNG', style: EsportsTypography.titleMedium),
        content: Text(
          'Bạn có chắc chắn muốn chuyển giao quyền Đội trưởng cho $playerName không?',
          style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textSecondary),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('HỦY', style: TextStyle(color: EsportsColors.textMuted)),
          ),
          ElevatedButton(
            onPressed: () {
              HapticFeedback.mediumImpact();
              Navigator.pop(dialogContext);
              setState(() {
                for (var m in _roster) {
                  m['isCaptain'] = (m['name'] == playerName);
                }
              });
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('✓ Đã chuyển quyền Đội trưởng cho $playerName.'),
                  backgroundColor: EsportsColors.stateSuccess,
                ),
              );
            },
            style: ElevatedButton.styleFrom(backgroundColor: EsportsColors.primaryCyan),
            child: const Text('XÁC NHẬN', style: TextStyle(color: EsportsColors.surfaceZ0, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  void _handleRemoveMember(String playerName) {
    HapticFeedback.lightImpact();
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: EsportsColors.surfaceZ2,
        shape: RoundedRectangleBorder(
          borderRadius: EsportsSpacing.roundedLg,
          side: const BorderSide(color: EsportsColors.border),
        ),
        title: Text('MỜI THÀNH VIÊN RA KHỎI ĐỘI', style: EsportsTypography.titleMedium),
        content: Text(
          'Mời $playerName ra khỏi đội? Tiền cọc 10 V của thành viên này sẽ được hoàn trả về ví cá nhân của họ.',
          style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textSecondary),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('HỦY', style: TextStyle(color: EsportsColors.textMuted)),
          ),
          ElevatedButton(
            onPressed: () {
              HapticFeedback.mediumImpact();
              Navigator.pop(dialogContext);
              setState(() {
                _roster.removeWhere((m) => m['name'] == playerName);
              });
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('✓ Đã mời $playerName ra khỏi đội.'),
                  backgroundColor: EsportsColors.stateWarning,
                ),
              );
            },
            style: ElevatedButton.styleFrom(backgroundColor: EsportsColors.stateDanger),
            child: const Text('XÁC NHẬN MỜI RA', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final currentCount = _roster.length;
    const maxCount = 5;
    final isFull = currentCount >= maxCount;

    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        title: Text('PHÒNG ĐỘI • SFA', style: EsportsTypography.titleMedium),
        actions: [
          IconButton(
            icon: const Icon(Icons.share, color: EsportsColors.primaryCyan),
            tooltip: 'Sao chép link mời',
            onPressed: _copyInviteLink,
          ),
          IconButton(
            icon: const Icon(Icons.refresh, color: EsportsColors.textSecondary),
            tooltip: 'Làm mới',
            onPressed: () async {
              HapticFeedback.selectionClick();
              setState(() => _isLoading = true);
              await Future.delayed(const Duration(milliseconds: 500));
              if (mounted) setState(() => _isLoading = false);
            },
          ),
        ],
      ),
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 300),
        child: _isLoading
            ? const TeamRoomSkeletonView(key: ValueKey('team-room-skeleton'))
            : RefreshIndicator(
                key: const ValueKey('team-room-content'),
                color: EsportsColors.primaryCyan,
                backgroundColor: EsportsColors.surfaceZ1,
                onRefresh: () async {
                  HapticFeedback.selectionClick();
                  setState(() => _isLoading = true);
                  await Future.delayed(const Duration(milliseconds: 500));
                  if (mounted) setState(() => _isLoading = false);
                },
                child: SingleChildScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: EsportsSpacing.screenPadding,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Team Header Card
                      Container(
                        padding: const EdgeInsets.all(EsportsSpacing.lg),
                        decoration: BoxDecoration(
                          color: EsportsColors.surfaceZ1,
                          borderRadius: EsportsSpacing.roundedLg,
                          border: Border.all(color: EsportsColors.border),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.3),
                              blurRadius: 10,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.all(8),
                                      decoration: BoxDecoration(
                                        color: EsportsColors.primaryCyan.withValues(alpha: 0.15),
                                        borderRadius: BorderRadius.circular(8),
                                        border: Border.all(color: EsportsColors.primaryCyan.withValues(alpha: 0.4)),
                                      ),
                                      child: const Text(
                                        'SFA',
                                        style: TextStyle(
                                          color: EsportsColors.primaryCyan,
                                          fontWeight: FontWeight.w900,
                                          fontSize: 16,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 10),
                                    Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Saigon Flash Academy',
                                          style: EsportsTypography.titleMedium.copyWith(fontWeight: FontWeight.bold),
                                        ),
                                        Text(
                                          'Mã Đội: #TEAM-SFA-01',
                                          style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                                EsportsBadge(
                                  label: isFull ? 'ĐÃ ĐỦ (READY)' : 'CẦN THÊM ${maxCount - currentCount}',
                                  variant: isFull ? EsportsBadgeVariant.ready : EsportsBadgeVariant.warning,
                                ),
                              ],
                            ),
                            const SizedBox(height: EsportsSpacing.md),
                            const Divider(color: EsportsColors.border),
                            const SizedBox(height: EsportsSpacing.sm),

                            // Hold & Lock Info
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  children: [
                                    const Icon(Icons.lock_clock, color: EsportsColors.stateSuccess, size: 16),
                                    const SizedBox(width: 6),
                                    Text(
                                      'Cọc đội: ${currentCount * 10} V HELD',
                                      style: EsportsTypography.labelMedium.copyWith(
                                        color: EsportsColors.stateSuccess,
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                  ],
                                ),
                                Row(
                                  children: [
                                    const Icon(Icons.timer, color: EsportsColors.stateWarning, size: 16),
                                    const SizedBox(width: 4),
                                    Text(
                                      'Khóa T-3h lúc 16:00',
                                      style: EsportsTypography.labelMedium.copyWith(
                                        color: EsportsColors.stateWarning,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: EsportsSpacing.lg),

                      // Warning Notice if incomplete
                      if (!isFull) ...[
                        Container(
                          padding: const EdgeInsets.all(EsportsSpacing.md),
                          decoration: BoxDecoration(
                            color: EsportsColors.stateWarning.withValues(alpha: 0.1),
                            borderRadius: EsportsSpacing.roundedMd,
                            border: Border.all(color: EsportsColors.stateWarning.withValues(alpha: 0.4)),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.warning_amber_rounded, color: EsportsColors.stateWarning, size: 22),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  'Đội cần đủ 5 thành viên trước mốc T-3h để được hệ thống xác nhận tham gia giải đấu chính thức.',
                                  style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textPrimary),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: EsportsSpacing.lg),
                      ],

                      // T-3h Readiness Banner (v2.5 §8.3-8.6)
                      Builder(builder: (context) {
                        final readyCount = _roster.where((m) => m['readiness'] == TeamMemberReadiness.readyConfirmed).length;
                        final currentUser = _roster.firstWhere((m) => m['isCurrentUser'] == true, orElse: () => {});
                        final currentUserReadiness = currentUser['readiness'] as TeamMemberReadiness?;
                        final isCurrentUserReady = currentUserReadiness == TeamMemberReadiness.readyConfirmed;

                        return Container(
                          padding: const EdgeInsets.all(EsportsSpacing.md),
                          decoration: BoxDecoration(
                            color: EsportsColors.surfaceZ1,
                            borderRadius: EsportsSpacing.roundedLg,
                            border: Border.all(
                              color: isCurrentUserReady
                                  ? EsportsColors.statusSuccess.withValues(alpha: 0.5)
                                  : EsportsColors.stateWarning.withValues(alpha: 0.5),
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Row(
                                    children: [
                                      Icon(
                                        isCurrentUserReady ? Icons.check_circle_rounded : Icons.notification_important_rounded,
                                        color: isCurrentUserReady ? EsportsColors.statusSuccess : EsportsColors.stateWarning,
                                        size: 18,
                                      ),
                                      const SizedBox(width: 8),
                                      Text('CỬA SỔ SẴN SÀNG T-3H', style: EsportsTypography.titleSmall.copyWith(fontWeight: FontWeight.bold)),
                                    ],
                                  ),
                                  EsportsBadge(
                                    label: '$readyCount/$currentCount SẴN SÀNG',
                                    variant: readyCount == currentCount ? EsportsBadgeVariant.ready : EsportsBadgeVariant.warning,
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text(
                                'Từng thành viên tự xác nhận trạng thái thi đấu cá nhân trước giờ mở Check-in. Đội trưởng không xác nhận thay cho đồng đội.',
                                style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary, fontSize: 11),
                              ),
                              const SizedBox(height: EsportsSpacing.sm),
                              Row(
                                children: [
                                  Expanded(
                                    child: ElevatedButton.icon(
                                      onPressed: _handleConfirmReadiness,
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: isCurrentUserReady ? EsportsColors.surfaceZ2 : EsportsColors.statusSuccess,
                                        foregroundColor: isCurrentUserReady ? EsportsColors.statusSuccess : Colors.white,
                                        side: isCurrentUserReady ? const BorderSide(color: EsportsColors.statusSuccess) : null,
                                        padding: const EdgeInsets.symmetric(vertical: 10),
                                      ),
                                      icon: Icon(isCurrentUserReady ? Icons.check : Icons.sports_esports, size: 16),
                                      label: Text(
                                        isCurrentUserReady ? '✓ BẠN ĐÃ SẴN SÀNG' : 'TÔI ĐÃ SẴN SÀNG (T-3H)',
                                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  OutlinedButton.icon(
                                    onPressed: _handleReportIssue,
                                    style: OutlinedButton.styleFrom(
                                      side: const BorderSide(color: EsportsColors.stateWarning),
                                      foregroundColor: EsportsColors.stateWarning,
                                      padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 12),
                                    ),
                                    icon: const Icon(Icons.report_problem_outlined, size: 16),
                                    label: const Text('BÁO SỰ CỐ', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 11)),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        );
                      }),
                      const SizedBox(height: EsportsSpacing.lg),

                      // Roster Header
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            'DANH SÁCH THÀNH VIÊN ($currentCount/$maxCount)',
                            style: EsportsTypography.titleSmall.copyWith(
                              fontWeight: FontWeight.bold,
                              color: EsportsColors.primaryCyan,
                            ),
                          ),
                          Text(
                            '10 V / Thành viên',
                            style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted),
                          ),
                        ],
                      ),
                      const SizedBox(height: EsportsSpacing.sm),

                      // Roster list
                      ..._roster.map(
                        (member) => TeamRosterTile(
                          playerName: member['name'],
                          gameUid: member['uid'],
                          isCaptain: member['isCaptain'],
                          isCurrentUser: member['isCurrentUser'],
                          holdAmountV: 10,
                          isCheckedIn: member['isCheckedIn'],
                          readinessStatus: member['readiness'] ?? TeamMemberReadiness.pending,
                          onTransferCaptain: member['isCurrentUser'] && member['isCaptain']
                              ? null
                              : () => _handleTransferCaptain(member['name']),
                          onRemove: member['isCurrentUser']
                              ? null
                              : () => _handleRemoveMember(member['name']),
                        ),
                      ),
                      const SizedBox(height: EsportsSpacing.xl),

                      // Actions
                      OutlinedButton.icon(
                        onPressed: _handleLeaveTeam,
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: EsportsColors.stateDanger),
                          padding: const EdgeInsets.symmetric(vertical: 14),
                        ),
                        icon: const Icon(Icons.exit_to_app, color: EsportsColors.stateDanger, size: 18),
                        label: SizedBox(
                          width: double.infinity,
                          child: Center(
                            child: Text(
                              'RỜI ĐỘI & HOÀN TIỀN CỌC',
                              style: EsportsTypography.labelMedium.copyWith(
                                color: EsportsColors.stateDanger,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: EsportsSpacing.md),
                    ],
                  ),
                ),
              ),
      ),
    );
  }
}
