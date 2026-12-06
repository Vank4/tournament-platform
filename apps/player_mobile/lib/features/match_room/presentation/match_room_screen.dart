import 'dart:async';
import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/match_vs_panel.dart';
import '../../../shared/widgets/match_room_lobby_card.dart';
import '../../../shared/widgets/result_submission_card.dart';
import '../../../shared/widgets/interactive_bracket_view.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/match_skeletons.dart';
import '../../../shared/widgets/esports_shimmer.dart';
import '../../../shared/widgets/network_connectivity_banner.dart';
import '../../../shared/widgets/official_match_thread_view.dart';

/// Màn hình Phòng Trận Đấu (MATCH-001), Phòng Chờ (MATCH-002) & Sơ Đồ Nhánh Đấu (BRACKET-001).
/// Tuân thủ quy chuẩn Thumb-zone priority và Haptic feedback trong Esports UI Design System.
import '../../../core/realtime/realtime_client.dart';

class MatchRoomScreen extends StatefulWidget {
  final String matchId;
  final NetworkStatus networkStatus;
  final IRealtimeClient? realtimeClient;

  const MatchRoomScreen({
    super.key,
    required this.matchId,
    this.networkStatus = NetworkStatus.online,
    this.realtimeClient,
  });

  @override
  State<MatchRoomScreen> createState() => _MatchRoomScreenState();
}

class _MatchRoomScreenState extends State<MatchRoomScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  late final IRealtimeClient _realtimeClient;

  // Trạng thái tải màn hình (Skeleton Shimmer State)
  bool _isScreenLoading = true;

  // Trạng thái trận đấu: PLAYING -> RESULT_PENDING -> PROVISIONAL -> DISPUTED -> FINAL
  String _matchStatus = 'PROVISIONAL';
  int _scoreA = 2;
  int _scoreB = 1;
  bool _isDisputed = false;

  // Countdown timer cho cửa sổ tranh chấp (15 phút = 900 giây)
  int _disputeSecondsRemaining = 899;
  Timer? _countdownTimer;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _startDisputeTimer();

    // Khởi tạo và kết nối Realtime Client
    _realtimeClient = widget.realtimeClient ?? SocketIoRealtimeClient();
    _realtimeClient.connect(token: 'session-player-token');
    _realtimeClient.subscribe('match:${widget.matchId}');

    // Lắng nghe thay đổi trạng thái trận đấu realtime (MATCH_STATE_CHANGED)
    _realtimeClient.addListener('MATCH_STATE_CHANGED', _handleMatchStateChanged);

    // Lắng nghe kết quả tạm tính nhảy tỉ số (MATCH_RESULT_PROVISIONAL)
    _realtimeClient.addListener('MATCH_RESULT_PROVISIONAL', _handleProvisionalResult);

    // Xử lý phát hiện lỗ hổng version gap -> refetch REST state canonical
    _realtimeClient.setGapCallback((aggregateId, expected, received) {
      if (mounted) {
        _reloadScreenData();
      }
    });

    // Giả lập tải dữ liệu phòng đấu từ WebSocket/API với hiệu ứng Skeleton Shimmer
    Future.delayed(const Duration(milliseconds: 900), () {
      if (mounted) {
        setState(() => _isScreenLoading = false);
      }
    });
  }

  void _handleMatchStateChanged(RealtimeEnvelope event) {
    if (!mounted) return;
    final newState = event.data['new_state'] as String?;
    if (newState != null) {
      setState(() {
        _matchStatus = newState;
        if (newState == 'DISPUTED') {
          _isDisputed = true;
        }
      });
    }
  }

  void _handleProvisionalResult(RealtimeEnvelope event) {
    if (!mounted) return;
    final sA = (event.data['score_a'] as num?)?.toInt();
    final sB = (event.data['score_b'] as num?)?.toInt();
    setState(() {
      if (sA != null) _scoreA = sA;
      if (sB != null) _scoreB = sB;
      _matchStatus = 'PROVISIONAL';
      _disputeSecondsRemaining = 900;
    });
  }

  void _reloadScreenData() {
    setState(() => _isScreenLoading = true);
    Future.delayed(const Duration(milliseconds: 1000), () {
      if (mounted) {
        setState(() => _isScreenLoading = false);
      }
    });
  }

  @override
  void dispose() {
    _realtimeClient.removeListener('MATCH_STATE_CHANGED', _handleMatchStateChanged);
    _realtimeClient.removeListener('MATCH_RESULT_PROVISIONAL', _handleProvisionalResult);
    _realtimeClient.unsubscribe('match:${widget.matchId}');
    if (widget.realtimeClient == null) {
      _realtimeClient.disconnect();
    }
    _tabController.dispose();
    _countdownTimer?.cancel();
    super.dispose();
  }

  void _startDisputeTimer() {
    _countdownTimer?.cancel();
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) return;
      if (_disputeSecondsRemaining > 0 && _matchStatus == 'PROVISIONAL') {
        setState(() {
          _disputeSecondsRemaining--;
        });
      } else if (_disputeSecondsRemaining <= 0 && _matchStatus == 'PROVISIONAL') {
        // Tự động chốt Final khi hết giờ tranh chấp
        setState(() {
          _matchStatus = 'FINAL';
        });
        timer.cancel();
      }
    });
  }

  String _formatTimerText(int totalSeconds) {
    final minutes = totalSeconds ~/ 60;
    final seconds = totalSeconds % 60;
    return '${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}';
  }

  double get _disputeProgress => (_disputeSecondsRemaining / 900.0).clamp(0.0, 1.0);

  void _handleSubmitResult() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: EsportsColors.bgElevated,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (context) {
        int tempScoreA = _scoreA;
        int tempScoreB = _scoreB;

        return StatefulBuilder(
          builder: (context, setModalState) => Padding(
            padding: EdgeInsets.only(
              left: EsportsSpacing.lg,
              right: EsportsSpacing.lg,
              top: EsportsSpacing.lg,
              bottom: MediaQuery.of(context).viewInsets.bottom + EsportsSpacing.xl,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 48,
                    height: 4,
                    decoration: BoxDecoration(
                      color: EsportsColors.strokeSubtle,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
                const SizedBox(height: EsportsSpacing.md),

                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'NỘP KẾT QUẢ TRẬN ĐẤU (MATCH-002)',
                      style: EsportsTypography.titleMedium.copyWith(color: EsportsColors.accentPrimary),
                    ),
                    const EsportsBadge(label: 'BO3', variant: EsportsBadgeVariant.live),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  'Cả 2 đội trưởng cùng khai báo tỉ số trận. Hệ thống sẽ tự động đối chiếu hình ảnh OCR và kích hoạt 15 phút đếm ngược khiếu nại (Provisional Window).',
                  style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary),
                ),
                const SizedBox(height: EsportsSpacing.lg),

                // Interactive Score Selector
                Container(
                  padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 20),
                  decoration: BoxDecoration(
                    color: EsportsColors.bgSurface,
                    borderRadius: EsportsSpacing.roundedMd,
                    border: Border.all(color: EsportsColors.strokeSubtle),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceAround,
                    children: [
                      // Team A Score
                      Column(
                        children: [
                          Text('Saigon Flash', style: EsportsTypography.labelMedium),
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              IconButton(
                                icon: const Icon(Icons.remove_circle_outline, color: EsportsColors.textMuted, size: 28),
                                onPressed: () => setModalState(() {
                                  if (tempScoreA > 0) tempScoreA--;
                                }),
                              ),
                              Text(
                                '$tempScoreA',
                                style: EsportsTypography.numericLarge.copyWith(fontSize: 32),
                              ),
                              IconButton(
                                icon: const Icon(Icons.add_circle, color: EsportsColors.accentPrimary, size: 28),
                                onPressed: () => setModalState(() {
                                  if (tempScoreA < 2) tempScoreA++;
                                }),
                              ),
                            ],
                          ),
                        ],
                      ),
                      Text(
                        ':',
                        style: EsportsTypography.displayLarge.copyWith(color: EsportsColors.strokeSubtle),
                      ),
                      // Team B Score
                      Column(
                        children: [
                          Text('V Gaming Youth', style: EsportsTypography.labelMedium),
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              IconButton(
                                icon: const Icon(Icons.remove_circle_outline, color: EsportsColors.textMuted, size: 28),
                                onPressed: () => setModalState(() {
                                  if (tempScoreB > 0) tempScoreB--;
                                }),
                              ),
                              Text(
                                '$tempScoreB',
                                style: EsportsTypography.numericLarge.copyWith(fontSize: 32),
                              ),
                              IconButton(
                                icon: const Icon(Icons.add_circle, color: EsportsColors.accentPrimary, size: 28),
                                onPressed: () => setModalState(() {
                                  if (tempScoreB < 2) tempScoreB++;
                                }),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: EsportsSpacing.md),

                // Match Companion Evidence Card (v2.5 §11.4-11.8)
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: EsportsColors.bgSurface,
                    borderRadius: EsportsSpacing.roundedSm,
                    border: Border.all(color: EsportsColors.statusSuccess.withValues(alpha: 0.5)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.verified_outlined, color: EsportsColors.statusSuccess, size: 24),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '✓ Tự động chụp từ Match Companion',
                              style: EsportsTypography.labelSmall.copyWith(
                                color: EsportsColors.statusSuccess,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              'companion_capture_match01.png • Đã gửi vào Official Match Thread • SHA-256: 7f4a9b...',
                              style: EsportsTypography.caption.copyWith(color: EsportsColors.textSecondary, fontSize: 10),
                            ),
                          ],
                        ),
                      ),
                      TextButton(
                        onPressed: () {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('✓ Đã cập nhật ảnh chụp màn hình từ Match Companion.')),
                          );
                        },
                        child: const Text('Chụp lại', style: TextStyle(color: EsportsColors.accentPrimary)),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: EsportsSpacing.lg),

                // Confirm Submit Button với Loading Spinner
                StatefulBuilder(
                  builder: (context, setBtnState) {
                    bool isSubmitting = false;

                    return EsportsLoadingButton(
                      label: 'XÁC NHẬN NỘP KẾT QUẢ TRẬN',
                      icon: Icons.check_circle_outline,
                      isLoading: isSubmitting,
                      width: double.infinity,
                      height: 48,
                      onPressed: () {
                        setBtnState(() => isSubmitting = true);
                        Future.delayed(const Duration(milliseconds: 1000), () {
                          if (context.mounted) {
                            Navigator.pop(context);
                            setState(() {
                              _scoreA = tempScoreA;
                              _scoreB = tempScoreB;
                              _matchStatus = 'PROVISIONAL';
                              _disputeSecondsRemaining = 900;
                              _startDisputeTimer();
                            });
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Đã nộp kết quả thành công! Hệ thống kích hoạt mốc 15m đếm ngược khiếu nại.'),
                                backgroundColor: EsportsColors.statusSuccess,
                              ),
                            );
                          }
                        });
                      },
                    );
                  },
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  void _handleOpenDispute() {
    final reasonController = TextEditingController();
    String disputeCategory = 'UID_MISMATCH';

    showDialog(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          backgroundColor: EsportsColors.bgElevated,
          shape: RoundedRectangleBorder(
            borderRadius: EsportsSpacing.roundedLg,
            side: const BorderSide(color: EsportsColors.statusDanger),
          ),
          title: Row(
            children: [
              const Icon(Icons.report_problem, color: EsportsColors.statusDanger, size: 24),
              const SizedBox(width: 8),
              Text('KHIẾU NẠI TRẬN ĐẤU (L1 DISPUTE)', style: EsportsTypography.titleSmall),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Hồ sơ khiếu nại sẽ được gửi trực tiếp tới Trọng tài Tuấn Minh (Lv.4) để đóng băng kết quả và đối soát bằng chứng.',
                style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary),
              ),
              const SizedBox(height: 14),

              Text('Phân loại vi phạm:', style: EsportsTypography.labelSmall),
              const SizedBox(height: 6),
              DropdownButtonFormField<String>(
                initialValue: disputeCategory,
                dropdownColor: EsportsColors.bgSurface,
                style: const TextStyle(color: Colors.white, fontSize: 13),
                decoration: const InputDecoration(
                  filled: true,
                  fillColor: EsportsColors.bgSurface,
                  border: OutlineInputBorder(),
                  contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                ),
                items: const [
                  DropdownMenuItem(value: 'UID_MISMATCH', child: Text('Đối thủ dùng tài khoản khác UID đăng ký')),
                  DropdownMenuItem(value: 'SCORE_INCORRECT', child: Text('Tỉ số đối thủ khai báo sai lệch')),
                  DropdownMenuItem(value: 'DISCONNECT_HOST', child: Text('Sự cố mất kết nối do lỗi phòng')),
                  DropdownMenuItem(value: 'CHEAT_SUSPECT', child: Text('Nghi vấn gian lận / Hack game')),
                ],
                onChanged: (val) {
                  if (val != null) setDialogState(() => disputeCategory = val);
                },
              ),
              const SizedBox(height: 12),

              Text('Chi tiết mô tả sự việc:', style: EsportsTypography.labelSmall),
              const SizedBox(height: 6),
              TextField(
                controller: reasonController,
                maxLines: 3,
                style: const TextStyle(color: Colors.white, fontSize: 13),
                decoration: const InputDecoration(
                  hintText: 'Nhập thông tin chi tiết bằng chứng và diễn biến...',
                  filled: true,
                  fillColor: EsportsColors.bgSurface,
                  border: OutlineInputBorder(),
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('HỦY BỎ', style: TextStyle(color: EsportsColors.textMuted)),
            ),
            ElevatedButton(
              onPressed: () {
                Navigator.pop(context);
                setState(() {
                  _isDisputed = true;
                  _matchStatus = 'DISPUTED';
                  _countdownTimer?.cancel();
                });
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Đã gửi khiếu nại thành công! Trận đấu đã chuyển sang trạng thái DISPUTED.'),
                    backgroundColor: EsportsColors.statusDanger,
                  ),
                );
              },
              style: ElevatedButton.styleFrom(backgroundColor: EsportsColors.statusDanger),
              child: const Text('GỬI KHIẾU NẠI L1', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        backgroundColor: EsportsColors.bgSurface,
        elevation: 0,
        title: Text('PHÒNG ĐẤU #M01 • R16', style: EsportsTypography.titleMedium),
        actions: [
          IconButton(
            onPressed: _reloadScreenData,
            icon: const Icon(Icons.refresh, color: EsportsColors.accentPrimary),
            tooltip: 'Tải lại dữ liệu (Shimmer Demo)',
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: EsportsColors.accentPrimary,
          indicatorWeight: 3,
          labelColor: EsportsColors.accentPrimary,
          unselectedLabelColor: EsportsColors.textMuted,
          labelStyle: EsportsTypography.labelMedium.copyWith(fontWeight: FontWeight.bold),
          tabs: const [
            Tab(icon: Icon(Icons.sports_esports, size: 18), text: 'PHÒNG ĐẤU & KẾT QUẢ'),
            Tab(icon: Icon(Icons.forum_outlined, size: 18), text: 'KÊNH ĐIỀU HÀNH KÍN'),
            Tab(icon: Icon(Icons.account_tree_outlined, size: 18), text: 'SƠ ĐỒ BẢNG ĐẤU'),
          ],
        ),
      ),
      body: Column(
        children: [
          if (widget.networkStatus != NetworkStatus.online)
            NetworkConnectivityBanner(
              status: widget.networkStatus,
              compact: true,
            ),
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
          // TAB 1: TỔNG QUAN PHÒNG & KẾT QUẢ VỚI ANIMATED SHIMMER SWITCHER
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 350),
            switchInCurve: Curves.easeOutCubic,
            switchOutCurve: Curves.easeInCubic,
            child: _isScreenLoading
                ? const KeyedSubtree(
                    key: ValueKey('match_room_skeleton'),
                    child: MatchRoomSkeletonView(),
                  )
                : KeyedSubtree(
                    key: const ValueKey('match_room_content'),
                    child: _buildMatchDetailsTab(),
                  ),
          ),

          // TAB 2: KÊNH ĐIỀU HÀNH & CHAT TRẬN ĐẤU KÍN (OFFICIAL MATCH THREAD)
          OfficialMatchThreadView(
            matchId: widget.matchId,
            roundName: 'TỨ KẾT 01 • BO3',
            operatorName: 'Tuấn Minh (Lv.4 - Verified Operator)',
            teamAName: 'Saigon Flash Academy',
            teamBName: 'V Gaming Youth',
            roomId: 'LQ_ROOM_778921',
            roomPassword: 'ESPORTS_PASS_99',
            initialIsCaptain: true,
            onLaunchGame: () {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Đang mở ứng dụng Liên Quân Mobile...')),
              );
            },
          ),

          // TAB 3: SƠ ĐỒ BẢNG ĐẤU (BRACKET TREE)
          InteractiveBracketView(
            currentTeamName: 'Saigon Flash Academy',
            isLoading: _isScreenLoading,
            onMatchTap: (matchCode) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text('Đang xem chi tiết trận đấu $matchCode')),
              );
            },
          ),
        ],
      ),
    ),
  ],
),

      // THUMB-ZONE PRIORITY BOTTOM STICKY BAR
      bottomNavigationBar: _buildStickyBottomActionBar(),
    );
  }

  Widget _buildMatchDetailsTab() {
    return SingleChildScrollView(
      padding: const EdgeInsets.only(
        left: EsportsSpacing.md,
        right: EsportsSpacing.md,
        top: EsportsSpacing.md,
        bottom: 80, // Khoảng trống cho bottom sticky bar
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Live Status Header Pill
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: EsportsColors.bgElevated,
              borderRadius: EsportsSpacing.roundedSm,
              border: Border.all(color: EsportsColors.strokeSubtle),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: _isDisputed
                            ? EsportsColors.statusDanger
                            : (_matchStatus == 'FINAL'
                                ? EsportsColors.statusSuccess
                                : EsportsColors.accentPrimary),
                        boxShadow: [
                          BoxShadow(
                            color: _isDisputed
                                ? EsportsColors.statusDanger
                                : EsportsColors.accentPrimary,
                            blurRadius: 6,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      'TRẠNG THÁI: $_matchStatus',
                      style: EsportsTypography.labelMedium.copyWith(
                        fontWeight: FontWeight.bold,
                        color: _isDisputed ? EsportsColors.statusDanger : EsportsColors.accentPrimary,
                      ),
                    ),
                  ],
                ),
                Text(
                  'LIÊN QUÂN 5v5 • BO3',
                  style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textSecondary),
                ),
              ],
            ),
          ),
          const SizedBox(height: EsportsSpacing.md),

          // VS Panel
          MatchVsPanel(
            roundName: 'LIÊN QUÂN CỘNG ĐỒNG • TỨ KẾT 01',
            teamAName: 'Saigon Flash Academy',
            teamBName: 'V Gaming Youth',
            teamAScore: _scoreA,
            teamBScore: _scoreB,
            matchStatusVariant: _isDisputed
                ? EsportsBadgeVariant.danger
                : (_matchStatus == 'FINAL'
                    ? EsportsBadgeVariant.winner
                    : EsportsBadgeVariant.provisional),
            matchStatusLabel: _matchStatus,
            isLive: _matchStatus != 'FINAL',
          ),
          const SizedBox(height: EsportsSpacing.lg),

          // Lobby Info Card (MATCH-002) - Security Gated Credentials
          MatchRoomLobbyCard(
            roomId: 'LQ_ROOM_778921',
            roomPassword: 'ESPORTS_PASS_99',
            remainingTimeText: _formatTimerText(_disputeSecondsRemaining),
            gameName: 'Liên Quân Mobile',
            onLaunchGame: () {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Đang mở ứng dụng Liên Quân Mobile...')),
              );
            },
          ),
          const SizedBox(height: EsportsSpacing.lg),

          // Result Submission Card (MATCH-003)
          ResultSubmissionCard(
            status: _isDisputed
                ? ResultSubmissionStatus.conflict
                : (_matchStatus == 'FINAL'
                    ? ResultSubmissionStatus.finalized
                    : ResultSubmissionStatus.provisional),
            myClaimedScore: '$_scoreA',
            opponentClaimedScore: '$_scoreB',
            disputeCountdownText: _matchStatus == 'PROVISIONAL' ? _formatTimerText(_disputeSecondsRemaining) : null,
            disputeProgress: _disputeProgress,
            uploadedScreenshotName: 'screenshot_victory_match01.png',
            ocrConfidenceScore: 98.4,
            onSubmitScore: _handleSubmitResult,
            onReportDispute: _handleOpenDispute,
            onViewScreenshot: () {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Xem chi tiết ảnh chụp màn hình bằng chứng')),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildStickyBottomActionBar() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        border: const Border(top: BorderSide(color: EsportsColors.strokeSubtle, width: 1)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.5),
            blurRadius: 12,
            offset: const Offset(0, -2),
          ),
        ],
      ),
      child: SafeArea(
        child: Row(
          children: [
            if (_matchStatus == 'PROVISIONAL') ...[
              Expanded(
                flex: 1,
                child: OutlinedButton.icon(
                  onPressed: _handleOpenDispute,
                  icon: const Icon(Icons.report_problem, size: 18),
                  label: const Text('KHIẾU NẠI'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: EsportsColors.statusDanger,
                    side: const BorderSide(color: EsportsColors.statusDanger),
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                flex: 2,
                child: ElevatedButton.icon(
                  onPressed: _handleSubmitResult,
                  icon: const Icon(Icons.edit_note, size: 20),
                  label: const Text('CẬP NHẬT TỈ SỐ'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: EsportsColors.accentPrimary,
                    foregroundColor: Colors.black,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    elevation: 3,
                  ),
                ),
              ),
            ] else if (_matchStatus == 'DISPUTED') ...[
              Expanded(
                child: Container(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  decoration: BoxDecoration(
                    color: EsportsColors.statusDanger.withValues(alpha: 0.15),
                    borderRadius: EsportsSpacing.roundedSm,
                    border: Border.all(color: EsportsColors.statusDanger),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.hourglass_bottom, color: EsportsColors.statusDanger, size: 18),
                      const SizedBox(width: 8),
                      Text(
                        'ĐANG CHỜ OPERATOR TUẤN MINH XỬ LÝ TRANH CHẤP',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.statusDanger,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ] else ...[
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: _handleSubmitResult,
                  icon: const Icon(Icons.upload_file, size: 20),
                  label: const Text('NỘP KẾT QUẢ TRẬN ĐẤU (CAPTAIN)'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: EsportsColors.accentPrimary,
                    foregroundColor: Colors.black,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
