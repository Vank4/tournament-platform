import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/esports_shimmer.dart';
import '../../../shared/widgets/tournament_skeletons.dart';
import '../../../shared/widgets/rule_terms_dialog.dart';
import '../../../shared/widgets/bracket_match_card.dart';
import '../../../shared/widgets/competition_restriction_banner.dart';
import '../data/tournament_repository.dart';
import '../data/tournament_model.dart';

/// Màn hình Chi tiết Giải đấu (TOUR-002).
/// Ánh xạ Section 12 & 32 trong Dev_Frontend_Work_Package_v2.2.
class TournamentDetailScreen extends StatefulWidget {
  final String tournamentId;
  final bool isUserRestricted;

  const TournamentDetailScreen({
    super.key,
    required this.tournamentId,
    this.isUserRestricted = false,
  });

  @override
  State<TournamentDetailScreen> createState() => _TournamentDetailScreenState();
}

class _TournamentDetailScreenState extends State<TournamentDetailScreen> {
  final TournamentRepository _tournamentRepo = TournamentRepository();
  TournamentModel? _tournament;
  bool _isLoading = true;
  bool _isOpeningModal = false;

  @override
  void initState() {
    super.initState();
    _loadTournament();
    Future.delayed(const Duration(milliseconds: 650), () {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    });
  }

  Future<void> _loadTournament() async {
    try {
      final t = await _tournamentRepo.getTournamentById(widget.tournamentId);
      if (mounted) {
        setState(() {
          _tournament = t;
        });
      }
    } catch (_) {}
  }

  Future<void> _handleProceedToTeamSelection() async {
    HapticFeedback.lightImpact();
    setState(() => _isOpeningModal = true);

    await Future.delayed(const Duration(milliseconds: 200));
    if (!mounted) return;

    final accepted = await RuleTermsDialog.show(
      context,
      tournamentTitle: _tournament?.title ?? 'LIÊN QUÂN CỘNG ĐỒNG - MÙA 1',
      entryFeeV: _tournament?.entryFee ?? 10,
    );

    if (mounted) {
      setState(() => _isOpeningModal = false);
      if (accepted == true) {
        context.push('/tournaments/${widget.tournamentId}/teams');
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      appBar: AppBar(
        backgroundColor: EsportsColors.bgSurface,
        elevation: 0,
        title: Text('CHI TIẾT GIẢI ĐẤU', style: EsportsTypography.titleMedium),
        actions: [
          IconButton(
            icon: const Icon(Icons.share_outlined, color: EsportsColors.textSecondary),
            tooltip: 'Chia sẻ giải đấu',
            onPressed: () {
              HapticFeedback.lightImpact();
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Đã sao chép liên kết chia sẻ giải đấu.')),
              );
            },
          ),
        ],
      ),
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 350),
        child: _isLoading
            ? const TournamentDetailSkeletonView(key: ValueKey('detail-skeleton-view'))
            : SingleChildScrollView(
                key: const ValueKey('detail-loaded-content'),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Top Hero Banner
                    _buildHeroHeader(context),

                    Padding(
                      padding: EsportsSpacing.screenPadding,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (widget.isUserRestricted) ...[
                            const CompetitionRestrictionBanner(
                              isCompact: true,
                              remainingPenaltyV: 40,
                              tournamentTitle: 'Liên Quân S1',
                            ),
                            const SizedBox(height: EsportsSpacing.md),
                          ],

                          // Progress & Capacity Banner
                          _buildCapacityBanner(),
                          const SizedBox(height: EsportsSpacing.lg),

                          // Allocation Breakdown (Preset 800V)
                          Text(
                            'CƠ CẤU PHÂN BỔ QUỸ GIẢI THƯỞNG (PRESET v2.2)',
                            style: EsportsTypography.titleSmall.copyWith(
                              color: EsportsColors.accentPrimary,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: EsportsSpacing.sm),
                          _buildPrizeAllocationTable(),
                          const SizedBox(height: EsportsSpacing.lg),

                          // Official Operating Timeline (T-8h -> T-3h -> T-15m)
                          Text(
                            'LỊCH TRÌNH VẬN HÀNH CHÍNH THỨC',
                            style: EsportsTypography.titleSmall.copyWith(
                              color: EsportsColors.accentPrimary,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: EsportsSpacing.sm),
                          _buildOperatingTimeline(),
                          const SizedBox(height: EsportsSpacing.lg),

                          // Operator Workforce Info
                          _buildOperatorCard(),
                          const SizedBox(height: EsportsSpacing.lg),

                          // Preview Bracket Node
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'NHÁNH ĐẤU (16 ĐỘI SINGLE ELIMINATION)',
                                style: EsportsTypography.titleSmall.copyWith(
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              InkWell(
                                onTap: () => context.push('/matches/m-01'),
                                child: Text(
                                  'Mở phòng trận đấu →',
                                  style: EsportsTypography.labelMedium.copyWith(
                                    color: EsportsColors.accentPrimary,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: EsportsSpacing.sm),
                          BracketMatchCard(
                            matchCode: 'M01 • R16',
                            teamAName: 'Saigon Flash Academy',
                            teamBName: 'V Gaming Youth',
                            teamAScore: 2,
                            teamBScore: 1,
                            isLive: false,
                            isFinal: true,
                            isTeamAWinner: true,
                            onTap: () => context.push('/matches/m-01'),
                          ),
                          const SizedBox(height: 100), // Khoảng trống cho Sticky Bottom Bar
                        ],
                      ),
                    ),
                  ],
                ),
              ),
      ),
      bottomSheet: _buildStickyBottomCTA(context),
    );
  }

  Widget _buildHeroHeader(BuildContext context) {
    final t = _tournament;
    final title = t?.title ?? 'LIÊN QUÂN CỘNG ĐỒNG - MÙA 1 (TUẦN 2)';
    final gameTitle = t != null ? '${t.game.toUpperCase()} • ${t.format.toUpperCase()}' : 'LIÊN QUÂN MOBILE 5V5';
    final code = t != null && t.id.length > 8 ? t.id.substring(0, 8).toUpperCase() : 'TOUR-LQ-001';

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(EsportsSpacing.lg),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        border: const Border(
          bottom: BorderSide(color: EsportsColors.strokeSubtle),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              EsportsBadge(
                label: t?.phase ?? 'CONSOLIDATION',
                variant: t?.status == 'ROSTER_LOCKED' ? EsportsBadgeVariant.ready : EsportsBadgeVariant.warning,
              ),
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: EsportsColors.bgElevated,
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(
                  gameTitle,
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.accentPrimary,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: EsportsSpacing.sm),
          Text(
            title,
            style: EsportsTypography.headlineSmall.copyWith(
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Mã giải đấu: #$code • Tổ chức bởi Tournament Platform',
            style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textMuted),
          ),
        ],
      ),
    );
  }

  Widget _buildCapacityBanner() {
    final t = _tournament;
    final current = t?.currentEntries ?? 14;
    final max = t?.maxEntries ?? 16;
    final pct = max > 0 ? (current / max).clamp(0.0, 1.0) : 0.0;
    final remaining = max - current;

    return Container(
      padding: const EdgeInsets.all(EsportsSpacing.md),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('HẠN NGẠCH THI ĐẤU', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
              Text(
                '$current / $max ĐỘI (${(pct * 100).toStringAsFixed(1)}%)',
                style: EsportsTypography.numericMedium.copyWith(
                  color: EsportsColors.accentPrimary,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: pct,
              minHeight: 8,
              backgroundColor: EsportsColors.bgElevated,
              valueColor: const AlwaysStoppedAnimation<Color>(EsportsColors.accentPrimary),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            remaining > 0
                ? 'Còn $remaining suất cuối cùng! Hạn chót khóa đội hình tự động qua Worker.'
                : 'Đã đủ số lượng đội hình đăng ký! Sẵn sàng khởi tranh.',
            style: EsportsTypography.caption.copyWith(
              color: remaining > 0 ? EsportsColors.statusWarning : EsportsColors.statusSuccess,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPrizeAllocationTable() {
    final totalPrize = _tournament?.prizePool ?? 800;
    final p1 = (totalPrize * 0.50).round();
    final p2 = (totalPrize * 0.25).round();
    final p3 = (totalPrize * 0.125).round();
    final ref = (totalPrize * 0.05).round();
    final plat = (totalPrize * 0.075).round();

    return Container(
      padding: const EdgeInsets.all(EsportsSpacing.md),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Column(
        children: [
          _buildAllocationRow('🥇 Quán quân (Top 1)', '50.0%', '$p1 V', EsportsColors.rank1Gold),
          const Divider(color: EsportsColors.strokeSubtle, height: 16),
          _buildAllocationRow('🥈 Á quân (Top 2)', '25.0%', '$p2 V', EsportsColors.rank2Silver),
          const Divider(color: EsportsColors.strokeSubtle, height: 16),
          _buildAllocationRow('🥉 Hạng ba (Top 3)', '12.5%', '$p3 V', EsportsColors.rank3Bronze),
          const Divider(color: EsportsColors.strokeSubtle, height: 16),
          _buildAllocationRow('⚖️ Thù lao Trọng tài', '5.0%', '$ref V', EsportsColors.accentPrimary),
          const Divider(color: EsportsColors.strokeSubtle, height: 16),
          _buildAllocationRow('🏢 Phí vận hành Nền tảng', '7.5%', '$plat V', EsportsColors.accentSecondary),
        ],
      ),
    );
  }

  Widget _buildAllocationRow(String title, String pct, String amount, Color color) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Expanded(
          child: Text(
            title,
            style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textPrimary),
            overflow: TextOverflow.ellipsis,
          ),
        ),
        Text(
          pct,
          style: EsportsTypography.monoCode.copyWith(fontSize: 12, color: EsportsColors.textMuted),
        ),
        const SizedBox(width: 16),
        Text(
          amount,
          style: EsportsTypography.monoCode.copyWith(fontSize: 13, fontWeight: FontWeight.bold, color: color),
        ),
      ],
    );
  }

  Widget _buildOperatingTimeline() {
    return Container(
      padding: const EdgeInsets.all(EsportsSpacing.md),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Column(
        children: [
          _buildTimelineStep('T-8h (11:00)', 'Mở gom đội & ký quỹ tham gia', isCompleted: true),
          _buildTimelineStep('T-3h (16:00)', 'Khóa đội hình (Worker Roster Lock)', isCurrent: true),
          _buildTimelineStep('T-15m (18:45)', 'Mở phòng check-in & cấp mã phòng', isPending: true),
          _buildTimelineStep('T0 (19:00)', 'Khởi tranh vòng 1/16 BO1', isPending: true),
        ],
      ),
    );
  }

  Widget _buildTimelineStep(String time, String desc, {bool isCompleted = false, bool isCurrent = false, bool isPending = false}) {
    Color iconColor = EsportsColors.strokeSubtle;
    if (isCompleted) iconColor = EsportsColors.statusSuccess;
    if (isCurrent) iconColor = EsportsColors.statusWarning;

    final rowContent = Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Icon(
            isCompleted ? Icons.check_circle : (isCurrent ? Icons.radio_button_checked : Icons.radio_button_unchecked),
            size: 16,
            color: iconColor,
          ),
          const SizedBox(width: 10),
          Text(
            time,
            style: EsportsTypography.monoCode.copyWith(
              fontSize: 11,
              fontWeight: FontWeight.bold,
              color: isCurrent ? EsportsColors.statusWarning : EsportsColors.textSecondary,
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              desc,
              style: EsportsTypography.caption.copyWith(
                color: isCurrent ? EsportsColors.statusWarning : EsportsColors.textPrimary,
                fontWeight: isCurrent ? FontWeight.bold : FontWeight.normal,
              ),
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    );

    if (isCurrent) {
      return EsportsPulseGlow(
        glowColor: EsportsColors.statusWarning,
        minOpacity: 0.1,
        maxOpacity: 0.45,
        duration: const Duration(milliseconds: 1400),
        child: Container(
          decoration: BoxDecoration(
            color: EsportsColors.statusWarning.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(6),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 6),
          child: rowContent,
        ),
      );
    }

    return rowContent;
  }

  Widget _buildOperatorCard() {
    return Container(
      padding: const EdgeInsets.all(EsportsSpacing.md),
      decoration: BoxDecoration(
        color: EsportsColors.bgElevated,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.strokeSubtle),
      ),
      child: Row(
        children: [
          CircleAvatar(
            radius: 20,
            backgroundColor: EsportsColors.accentSecondary.withValues(alpha: 0.2),
            child: const Icon(Icons.shield, color: EsportsColors.accentSecondary),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text('TRỌNG TÀI ĐIỀU HÀNH', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
                    const SizedBox(width: 6),
                    const Icon(Icons.verified, color: EsportsColors.accentPrimary, size: 14),
                  ],
                ),
                Text(
                  'Nguyễn Minh Tuấn (Operator Lv.4)',
                  style: EsportsTypography.titleSmall.copyWith(fontWeight: FontWeight.bold),
                ),
                Text(
                  'Độ tin cậy: 99.4% • Đã vận hành: 48 giải đấu',
                  style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textSecondary),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStickyBottomCTA(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(EsportsSpacing.md),
      decoration: BoxDecoration(
        color: EsportsColors.bgSurface,
        border: const Border(top: BorderSide(color: EsportsColors.strokeSubtle)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.5),
            blurRadius: 16,
            offset: const Offset(0, -4),
          ),
        ],
      ),
      child: SafeArea(
        child: Row(
          children: [
            Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('KÝ QUỸ THAM GIA', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
                Row(
                  children: [
                    const Icon(Icons.stars_rounded, color: EsportsColors.rank1Gold, size: 16),
                    const SizedBox(width: 4),
                    Text(
                      '${_tournament?.entryFee ?? 10} V / NGƯỜI',
                      style: EsportsTypography.numericMedium.copyWith(
                        color: EsportsColors.rank1Gold,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(width: EsportsSpacing.lg),
            Expanded(
              child: EsportsLoadingButton(
                label: widget.isUserRestricted ? 'BỊ HẠN CHẾ (CẦN NỘP PHẠT)' : 'CHỌN ĐỘI / VÀO ĐỘI',
                icon: widget.isUserRestricted ? Icons.lock_outline_rounded : Icons.groups,
                isLoading: _isOpeningModal,
                backgroundColor: widget.isUserRestricted ? EsportsColors.surfaceZ2 : EsportsColors.accentPrimary,
                textColor: widget.isUserRestricted ? EsportsColors.textMuted : EsportsColors.bgCanvas,
                height: 48,
                onPressed: widget.isUserRestricted
                    ? () {
                        HapticFeedback.heavyImpact();
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Tài khoản đang bị hạn chế tham gia giải đấu do vi phạm no-show. Vui lòng vào Ví Tournament để nộp phạt!'),
                            backgroundColor: EsportsColors.stateDanger,
                          ),
                        );
                      }
                    : _handleProceedToTeamSelection,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
