import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/tournament_card.dart';
import '../../../shared/widgets/tournament_team_card.dart';
import '../../../shared/widgets/match_vs_panel.dart';
import '../../../shared/widgets/bracket_match_card.dart';
import '../../../shared/widgets/check_in_countdown_banner.dart';
import '../../../shared/widgets/match_room_lobby_card.dart';
import '../../../shared/widgets/result_submission_card.dart';
import '../../../shared/widgets/wallet_summary_chip.dart';

class DesignSystemShowcaseScreen extends StatefulWidget {
  const DesignSystemShowcaseScreen({super.key});

  @override
  State<DesignSystemShowcaseScreen> createState() => _DesignSystemShowcaseScreenState();
}

class _DesignSystemShowcaseScreenState extends State<DesignSystemShowcaseScreen> {
  int _selectedTab = 0;
  bool _hasCheckedIn = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: EsportsColors.primaryCyan.withValues(alpha: 0.15),
                borderRadius: EsportsSpacing.roundedSm,
              ),
              child: const Icon(Icons.sports_esports, color: EsportsColors.primaryCyan, size: 20),
            ),
            const SizedBox(width: 10),
            Text('TOURNAMENT OS', style: EsportsTypography.titleLarge),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 16),
            child: WalletSummaryChip(
              availableV: 1500,
              heldV: 50,
              onTap: () {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Ví: 1.500 V khả dụng • 50 V đang giữ cho giải Liên Quân #16'),
                  ),
                );
              },
            ),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: EsportsSpacing.screenPadding,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Banner chào mừng Esports
            _buildHeroBanner(),
            const SizedBox(height: EsportsSpacing.lg),

            // Navigation Chips
            _buildSectionSelector(),
            const SizedBox(height: EsportsSpacing.lg),

            if (_selectedTab == 0) ...[
              // TAB 1: GIẢI ĐẤU & GOM ĐỘI (VSL-01, VSL-02, VSL-03)
              _buildSectionHeader('1. THẺ GIẢI ĐẤU (TOURNAMENT CARD)'),
              const SizedBox(height: EsportsSpacing.sm),
              TournamentCard(
                title: 'LIÊN QUÂN CỘNG ĐỒNG - MÙA 1',
                gameName: 'Liên Quân Mobile',
                formatText: '5v5 • Single Elimination',
                prizePoolV: 800,
                entryFeeV: 50,
                currentEntries: 14,
                maxEntries: 16,
                statusVariant: EsportsBadgeVariant.warning,
                statusLabel: 'CONSOLIDATION',
                startsAtText: 'Hôm nay 19:00',
                onTap: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Mở chi tiết giải đấu Liên Quân S1')),
                  );
                },
              ),
              const SizedBox(height: EsportsSpacing.lg),

              _buildSectionHeader('2. GOM ĐỘI & QUEUE SLOTS'),
              const SizedBox(height: EsportsSpacing.sm),
              const TournamentTeamCard(
                teamName: 'Saigon Phantoms Fanclub',
                captainName: 'BângGG',
                memberCount: 4,
                memberLimit: 5,
                isPasswordProtected: false,
                canJoin: true,
                isConsolidationPhase: true,
              ),
              const TournamentTeamCard(
                teamName: 'Team Flash Junior',
                captainName: 'Gấu_Captain',
                memberCount: 5,
                memberLimit: 5,
                isPasswordProtected: false,
                canJoin: false,
                isConsolidationPhase: true,
              ),
              const TournamentTeamCard(
                teamName: 'V Gaming Secret Squad',
                captainName: 'BirdLB',
                memberCount: 2,
                memberLimit: 5,
                isPasswordProtected: true,
                canJoin: true,
                isConsolidationPhase: false,
              ),
            ] else if (_selectedTab == 1) ...[
              // TAB 2: CHECK-IN & PHÒNG ĐẤU LOBBY (VSL-05, VSL-07)
              _buildSectionHeader('1. ĐẾM NGƯỢC CHECK-IN & NO-SHOW (VSL-05)'),
              const SizedBox(height: EsportsSpacing.sm),
              CheckInCountdownBanner(
                remainingTimeText: '04:32',
                checkedInPlayers: _hasCheckedIn ? 5 : 4,
                totalRequiredPlayers: 5,
                hasCheckedIn: _hasCheckedIn,
                onCheckInPressed: () {
                  setState(() {
                    _hasCheckedIn = true;
                  });
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Bạn đã Check-in thành công cho trận đấu!')),
                  );
                },
              ),
              const SizedBox(height: EsportsSpacing.lg),

              _buildSectionHeader('2. PHÒNG LOBBY & MẬT KHẨU (VSL-07)'),
              const SizedBox(height: EsportsSpacing.sm),
              MatchRoomLobbyCard(
                roomId: 'LQ-882941',
                roomPassword: 'ao-lang-pro',
                remainingTimeText: '04:59',
                onLaunchGame: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Đang khởi chạy Liên Quân Mobile...')),
                  );
                },
              ),
            ] else if (_selectedTab == 2) ...[
              // TAB 3: TRẬN ĐẤU, NHÁNH ĐẤU & KẾT QUẢ (VSL-06, VSL-08, VSL-09)
              _buildSectionHeader('1. BẢNG ĐỐI ĐẦU ĐỐI XỨNG (MATCH VS PANEL)'),
              const SizedBox(height: EsportsSpacing.sm),
              const MatchVsPanel(
                roundName: 'TỨ KẾT 1 • BO3',
                teamAName: 'Saigon Phantoms',
                teamBName: 'Team Flash',
                teamACaptain: 'BângGG',
                teamBCaptain: 'Gấu_Captain',
                teamAScore: 2,
                teamBScore: 1,
                isLive: true,
                matchStatusLabel: 'ĐANG THI ĐẤU',
              ),
              const SizedBox(height: EsportsSpacing.lg),

              _buildSectionHeader('2. CÂY NHÁNH ĐẤU BRACKET NODE (VSL-06)'),
              const SizedBox(height: EsportsSpacing.sm),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    BracketMatchCard(
                      matchCode: 'M01 • R16',
                      teamAName: 'Team One',
                      teamBName: 'Team Two',
                      teamAScore: 2,
                      teamBScore: 0,
                      isTeamAWinner: true,
                      isFinal: true,
                      onTap: () {},
                    ),
                    const SizedBox(width: 8),
                    BracketMatchCard(
                      matchCode: 'M02 • R16',
                      teamAName: 'Ghost Squad',
                      teamBName: 'Cyber Kings',
                      teamAScore: 1,
                      teamBScore: 1,
                      isLive: true,
                      onTap: () {},
                    ),
                    const SizedBox(width: 8),
                    BracketMatchCard(
                      matchCode: 'M09 • TỨ KẾT',
                      teamAName: 'Team One',
                      teamBName: 'Chờ thắng M02',
                      onTap: () {},
                    ),
                  ],
                ),
              ),
              const SizedBox(height: EsportsSpacing.lg),

              _buildSectionHeader('3. NỘP KẾT QUẢ & ĐỐI SOÁT PROVISIONAL (VSL-08)'),
              const SizedBox(height: EsportsSpacing.sm),
              ResultSubmissionCard(
                status: ResultSubmissionStatus.provisional,
                myClaimedScore: '2 - 1',
                opponentClaimedScore: '2 - 1',
                disputeCountdownText: '04:59',
                onReportDispute: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Mở form khiếu nại tranh chấp kết quả...')),
                  );
                },
              ),
            ] else ...[
              // TAB 4: DESIGN TOKENS & TYPOGRAPHY
              _buildSectionHeader('1. BẢNG MÀU NGỮ NGHĨA STATE MACHINE'),
              const SizedBox(height: EsportsSpacing.sm),
              _buildSemanticBadgesGrid(),
              const SizedBox(height: EsportsSpacing.lg),

              _buildSectionHeader('2. SURFACE ELEVATION & TYPOGRAPHY'),
              const SizedBox(height: EsportsSpacing.sm),
              _buildTokensShowcase(),
            ],

            const SizedBox(height: EsportsSpacing.xxxl),
          ],
        ),
      ),
    );
  }

  Widget _buildHeroBanner() {
    return Container(
      width: double.infinity,
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF161F33), Color(0xFF101726)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: EsportsColors.primaryCyan.withValues(alpha: 0.3)),
        boxShadow: [
          BoxShadow(
            color: EsportsColors.primaryCyan.withValues(alpha: 0.06),
            blurRadius: 20,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const EsportsBadge(
                label: 'ALPHA V1.4 COMPONENT SUITE',
                icon: Icons.verified,
                variant: EsportsBadgeVariant.ready,
              ),
              const Spacer(),
              Text('ESPORTS UI SYSTEM', style: EsportsTypography.caption),
            ],
          ),
          const SizedBox(height: EsportsSpacing.md),
          Text(
            'BỘ LINH HỒN COMPONENT GIẢI ĐẤU',
            style: EsportsTypography.displayMedium.copyWith(color: EsportsColors.textPrimary),
          ),
          const SizedBox(height: EsportsSpacing.xs),
          Text(
            'Tournament Card • Match VS • Bracket Node • Check-in Countdown • Result Dispute',
            style: EsportsTypography.bodyMedium,
          ),
        ],
      ),
    );
  }

  Widget _buildSectionSelector() {
    final tabs = ['Giải & Đội', 'Lobby & Check-in', 'Trận & Kết quả', 'Design Tokens'];
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: List.generate(tabs.length, (index) {
          final isSelected = _selectedTab == index;
          return Padding(
            padding: const EdgeInsets.only(right: 8),
            child: ChoiceChip(
              label: Text(tabs[index]),
              selected: isSelected,
              onSelected: (_) => setState(() => _selectedTab = index),
              selectedColor: EsportsColors.primaryCyan,
              backgroundColor: EsportsColors.surfaceZ1,
              labelStyle: TextStyle(
                color: isSelected ? EsportsColors.surfaceZ0 : EsportsColors.textSecondary,
                fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
              ),
              side: BorderSide(
                color: isSelected ? EsportsColors.primaryCyan : EsportsColors.border,
              ),
            ),
          );
        }),
      ),
    );
  }

  Widget _buildSectionHeader(String title) {
    return Text(
      title,
      style: EsportsTypography.titleMedium.copyWith(
        color: EsportsColors.primaryCyan,
        letterSpacing: 0.5,
      ),
    );
  }

  Widget _buildSemanticBadgesGrid() {
    return Container(
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: EsportsColors.border),
      ),
      child: const Wrap(
        spacing: 8,
        runSpacing: 10,
        children: [
          EsportsBadge(label: 'FORMATION_OPEN', variant: EsportsBadgeVariant.open),
          EsportsBadge(label: 'CONSOLIDATION', variant: EsportsBadgeVariant.warning, icon: Icons.timer),
          EsportsBadge(label: 'READY 5/5', variant: EsportsBadgeVariant.ready, icon: Icons.check_circle),
          EsportsBadge(label: 'LIVE MATCH', variant: EsportsBadgeVariant.live, icon: Icons.bolt),
          EsportsBadge(label: 'PROVISIONAL', variant: EsportsBadgeVariant.provisional, icon: Icons.hourglass_top),
          EsportsBadge(label: 'DISPUTED / DQ', variant: EsportsBadgeVariant.danger, icon: Icons.error),
          EsportsBadge(label: 'CHAMPION', variant: EsportsBadgeVariant.winner, icon: Icons.emoji_events),
        ],
      ),
    );
  }

  Widget _buildTokensShowcase() {
    return Container(
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: EsportsColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Surface Elevation System (Z-Levels):', style: EsportsTypography.titleMedium),
          const SizedBox(height: 12),
          Row(
            children: [
              _buildSurfaceTile('Z0 Deep', EsportsColors.surfaceZ0),
              const SizedBox(width: 8),
              _buildSurfaceTile('Z1 Card', EsportsColors.surfaceZ1),
              const SizedBox(width: 8),
              _buildSurfaceTile('Z2 Modal', EsportsColors.surfaceZ2),
            ],
          ),
          const SizedBox(height: 20),
          Text('Monospace Data (JetBrains Mono):', style: EsportsTypography.titleMedium),
          const SizedBox(height: 8),
          Text('Timer Countdown:  04:59.88', style: EsportsTypography.monoTimer),
          const SizedBox(height: 4),
          Text('Room Credential:  LQ-ROOM-8829 / PASS: 9981', style: EsportsTypography.monoCode),
          const SizedBox(height: 4),
          Text('Wallet Balance:   1.500 V (Double-Entry)', style: EsportsTypography.monoCurrency),
        ],
      ),
    );
  }

  Widget _buildSurfaceTile(String name, Color color) {
    return Expanded(
      child: Container(
        height: 60,
        decoration: BoxDecoration(
          color: color,
          borderRadius: EsportsSpacing.roundedMd,
          border: Border.all(color: EsportsColors.border),
        ),
        alignment: Alignment.center,
        child: Text(name, style: EsportsTypography.caption),
      ),
    );
  }
}
