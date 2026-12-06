import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:design_system/design_system.dart';
import 'package:player_mobile/shared/widgets/tournament_card.dart';
import 'package:player_mobile/shared/widgets/match_vs_panel.dart';
import 'package:player_mobile/shared/widgets/bracket_match_card.dart';
import 'package:player_mobile/shared/widgets/check_in_countdown_banner.dart';
import 'package:player_mobile/shared/widgets/result_submission_card.dart';
import 'package:player_mobile/shared/widgets/podium_top3_card.dart';
import 'package:player_mobile/shared/widgets/season_hero_card.dart';
import 'package:player_mobile/shared/widgets/team_roster_tile.dart';
import 'package:player_mobile/shared/widgets/interactive_bracket_view.dart';
import 'package:player_mobile/shared/widgets/match_skeletons.dart';
import 'package:player_mobile/shared/widgets/tournament_skeletons.dart';
import 'package:player_mobile/shared/widgets/tournament_team_card.dart';
import 'package:player_mobile/features/match_room/presentation/match_room_screen.dart';
import 'package:player_mobile/features/tournament/presentation/tournament_detail_screen.dart';
import 'package:player_mobile/features/team/presentation/team_selection_screen.dart';
import 'package:player_mobile/features/team/presentation/tournament_team_room_screen.dart';
import 'package:player_mobile/features/wallet/presentation/wallet_screen.dart';
import 'package:player_mobile/features/game_account/presentation/game_account_screen.dart';
import 'package:player_mobile/features/season/presentation/season_hub_screen.dart';
import 'package:player_mobile/features/profile/presentation/profile_screen.dart';
import 'package:player_mobile/shared/widgets/profile_wallet_skeletons.dart';
import 'package:player_mobile/shared/widgets/competition_restriction_banner.dart';
import 'package:player_mobile/features/events/domain/event_model.dart';
import 'package:player_mobile/features/events/presentation/widgets/dynamic_event_renderer.dart';
import 'package:player_mobile/features/leaderboard/presentation/leaderboard_detail_screen.dart';
import 'package:player_mobile/features/leaderboard/presentation/hall_of_fame_screen.dart';
import 'package:player_mobile/features/profile/presentation/prestige_collection_screen.dart';
import 'package:player_mobile/features/season/presentation/season_reward_detail_screen.dart';
import 'package:player_mobile/features/community/domain/community_model.dart';
import 'package:player_mobile/features/community/presentation/community_teams_screen.dart';
import 'package:player_mobile/features/community/presentation/community_team_detail_screen.dart';
import 'package:player_mobile/features/community/presentation/recruitment_board_screen.dart';
import 'package:player_mobile/features/community/presentation/widgets/report_safety_dialog.dart';
import 'package:player_mobile/shared/widgets/network_connectivity_banner.dart';
import 'package:player_mobile/shared/widgets/sensitive_data_masker.dart';
import 'package:player_mobile/features/profile/presentation/profile_privacy_screen.dart';
import 'package:player_mobile/features/operator/presentation/rate_operator_screen.dart';

void main() {
  Widget wrapWidget(Widget child) {
    return MaterialApp(
      theme: EsportsTheme.darkTheme,
      home: Scaffold(body: SingleChildScrollView(child: child)),
    );
  }

  testWidgets('TournamentCard displays title, prize pool and progress', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const TournamentCard(
          title: 'LIÊN QUÂN S1',
          prizePoolV: 800,
          entryFeeV: 50,
          currentEntries: 12,
          maxEntries: 16,
          startsAtText: '19:00',
        ),
      ),
    );

    expect(find.text('LIÊN QUÂN S1'), findsOneWidget);
    expect(find.text('800 V'), findsOneWidget);
    expect(find.text('50 V'), findsOneWidget);
    expect(find.text('12/16 Đội'), findsOneWidget);
  });

  testWidgets('MatchVsPanel displays team names and scores', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const MatchVsPanel(
          roundName: 'TỨ KẾT 1 • BO3',
          teamAName: 'Saigon Phantoms',
          teamBName: 'Team Flash',
          teamAScore: 2,
          teamBScore: 1,
        ),
      ),
    );

    expect(find.text('Saigon Phantoms'), findsOneWidget);
    expect(find.text('Team Flash'), findsOneWidget);
    expect(find.text('2 - 1'), findsOneWidget);
    expect(find.text('VS'), findsOneWidget);
  });

  testWidgets('BracketMatchCard displays match node correctly', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const BracketMatchCard(
          matchCode: 'M01 • R16',
          teamAName: 'Team One',
          teamBName: 'Team Two',
          teamAScore: 2,
          teamBScore: 0,
          isTeamAWinner: true,
          isFinal: true,
        ),
      ),
    );

    expect(find.text('M01 • R16'), findsOneWidget);
    expect(find.text('Team One'), findsOneWidget);
    expect(find.text('FINAL'), findsOneWidget);
  });

  testWidgets('CheckInCountdownBanner toggles state when clicked', (tester) async {
    bool clicked = false;
    await tester.pumpWidget(
      wrapWidget(
        CheckInCountdownBanner(
          remainingTimeText: '04:32',
          checkedInPlayers: 4,
          totalRequiredPlayers: 5,
          hasCheckedIn: false,
          onCheckInPressed: () => clicked = true,
        ),
      ),
    );

    expect(find.text('CỔNG CHECK-IN ĐANG MỞ'), findsOneWidget);
    expect(find.text('04:32'), findsOneWidget);
    await tester.tap(find.text('XÁC NHẬN CHECK-IN NGAY'));
    expect(clicked, isTrue);
  });

  testWidgets('ResultSubmissionCard displays provisional status and scores', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const ResultSubmissionCard(
          status: ResultSubmissionStatus.provisional,
          myClaimedScore: '2 - 1',
          opponentClaimedScore: '2 - 1',
          disputeCountdownText: '04:59',
        ),
      ),
    );

    expect(find.text('PROVISIONAL'), findsOneWidget);
    expect(find.text('2 - 1'), findsNWidgets(2));
    expect(find.text('KHIẾU NẠI KẾT QUẢ'), findsOneWidget);
  });

  testWidgets('PodiumTop3Card displays rank 1 champion and prize correctly', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const PodiumTop3Card(
          rank: 1,
          participantName: 'QuangHai VGM',
          teamTag: 'VGM',
          scorePoints: 720,
          prizeRewardV: 26000,
        ),
      ),
    );

    expect(find.text('QUÁN QUÂN'), findsOneWidget);
    expect(find.text('QuangHai VGM'), findsOneWidget);
    expect(find.text('[VGM] '), findsOneWidget);
    expect(find.text('720 ĐIỂM'), findsOneWidget);
    expect(find.text('+26000 V'), findsOneWidget);
    expect(find.text('50% QUỸ THƯỞNG'), findsOneWidget);
  });

  testWidgets('SeasonHeroCard displays title, days remaining and pool', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const SeasonHeroCard(
          seasonName: 'MÙA 1: KHỞI NGUYÊN CHIẾN ĐỊA',
          daysRemaining: 42,
          totalPoolV: 52000,
        ),
      ),
    );

    expect(find.text('MÙA 1: KHỞI NGUYÊN CHIẾN ĐỊA'), findsOneWidget);
    expect(find.text('Còn 42 ngày'), findsOneWidget);
    expect(find.text('52000 V'), findsOneWidget);
    expect(find.text('XEM BẢNG XẾP HẠNG & CHI TIẾT MÙA'), findsOneWidget);
  });

  testWidgets('TeamRosterTile displays captain, UID and 10 V HELD status', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const TeamRosterTile(
          playerName: 'Trần Thế Vinh',
          gameUid: 'LQ_8829103',
          isCaptain: true,
          isCurrentUser: true,
          holdAmountV: 10,
          isCheckedIn: true,
        ),
      ),
    );

    expect(find.text('Trần Thế Vinh'), findsOneWidget);
    expect(find.text('UID: LQ_8829103'), findsOneWidget);
    expect(find.text('ĐỘI TRƯỞNG'), findsOneWidget);
    expect(find.text('(BẠN)'), findsOneWidget);
    expect(find.text('10 V HELD'), findsOneWidget);
    expect(find.text('Đã check-in'), findsOneWidget);
  });

  testWidgets('InteractiveBracketView displays round columns and current team highlight', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const SizedBox(
          height: 600,
          child: InteractiveBracketView(
            currentTeamName: 'Saigon Flash Academy',
          ),
        ),
      ),
    );

    expect(find.text('VÒNG 1/16 (BO1)'), findsOneWidget);
    expect(find.text('TỨ KẾT (BO1)'), findsOneWidget);
    expect(find.text('BÁN KẾT (BO3)'), findsOneWidget);
    expect(find.text('CHUNG KẾT (BO3)'), findsOneWidget);
    expect(find.text('Đội của bạn: Saigon Flash Academy'), findsOneWidget);
  });

  testWidgets('MatchRoomScreen renders tabs and match information correctly with skeleton shimmer', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: MatchRoomScreen(matchId: 'M01_R16'),
      ),
    );

    expect(find.text('PHÒNG ĐẤU #M01 • R16'), findsOneWidget);
    expect(find.text('PHÒNG ĐẤU & KẾT QUẢ'), findsOneWidget);
    expect(find.text('SƠ ĐỒ BẢNG ĐẤU'), findsOneWidget);

    // Ban đầu màn hình hiển thị MatchRoomSkeletonView với hiệu ứng Shimmer
    expect(find.byType(MatchRoomSkeletonView), findsOneWidget);

    // Sau khi tải dữ liệu xong (pump 1000ms) -> chuyển sang nội dung chi tiết
    await tester.pump(const Duration(milliseconds: 1000));
    await tester.pump(const Duration(milliseconds: 350)); // Hoàn tất AnimatedSwitcher
    expect(find.text('LIÊN QUÂN CỘNG ĐỒNG • TỨ KẾT 01'), findsOneWidget);
  });

  testWidgets('TournamentCardSkeleton and TeamCardSkeleton render correctly', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const Column(
          children: [
            TournamentCardSkeleton(),
            TeamCardSkeleton(),
          ],
        ),
      ),
    );

    expect(find.byType(TournamentCardSkeleton), findsOneWidget);
    expect(find.byType(TeamCardSkeleton), findsOneWidget);
  });

  testWidgets('TournamentTeamCard displays urgent badge and triggers onJoinPressed', (tester) async {
    bool joined = false;
    await tester.pumpWidget(
      wrapWidget(
        TournamentTeamCard(
          teamName: 'Dragon Slayer Club',
          captainName: 'Nguyễn Văn Đạt',
          memberCount: 4,
          memberLimit: 5,
          isConsolidationPhase: true,
          canJoin: true,
          onJoinPressed: () => joined = true,
        ),
      ),
    );

    expect(find.text('Dragon Slayer Club'), findsOneWidget);
    expect(find.text('Đội trưởng: Nguyễn Văn Đạt'), findsOneWidget);
    expect(find.text('(4/5)'), findsOneWidget);
    expect(find.text('CẦN CỨU ĐỘI!'), findsOneWidget);
    expect(find.text('THAM GIA ĐỘI'), findsOneWidget);

    await tester.tap(find.text('THAM GIA ĐỘI'));
    expect(joined, isTrue);
  });

  testWidgets('TournamentDetailScreen transitions from skeleton to content', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: TournamentDetailScreen(tournamentId: 't-01'),
      ),
    );

    expect(find.text('CHI TIẾT GIẢI ĐẤU'), findsOneWidget);
    expect(find.byType(TournamentDetailSkeletonView), findsOneWidget);

    // Bơm qua thời gian skeleton loading (650ms + 350ms AnimatedSwitcher)
    await tester.pump(const Duration(milliseconds: 700));
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('LIÊN QUÂN CỘNG ĐỒNG - MÙA 1 (TUẦN 2)'), findsOneWidget);
    expect(find.text('CƠ CẤU PHÂN BỔ QUỸ GIẢI THƯỞNG (PRESET v2.2)'), findsOneWidget);
    expect(find.text('LỊCH TRÌNH VẬN HÀNH CHÍNH THỨC'), findsOneWidget);
    expect(find.text('CHỌN ĐỘI / VÀO ĐỘI'), findsOneWidget);
  });

  testWidgets('TeamSelectionScreen transitions from skeleton to team list', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: TeamSelectionScreen(tournamentId: 't-01'),
      ),
    );

    expect(find.text('CHỌN ĐỘI THI ĐẤU (TEAM-003)'), findsOneWidget);
    expect(find.byType(TeamCardSkeleton), findsWidgets);

    // Bơm qua thời gian skeleton loading (600ms + 350ms AnimatedSwitcher)
    await tester.pump(const Duration(milliseconds: 650));
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('Saigon Flash Academy'), findsOneWidget);
    expect(find.text('V Gaming Youth'), findsOneWidget);
    expect(find.text('Dragon Slayer Club'), findsOneWidget);
    expect(find.text('TẠO ĐỘI'), findsOneWidget);
  });

  testWidgets('Profile and Wallet skeletons render correctly with shimmer', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const Column(
          children: [
            WalletBalanceSkeleton(),
            WalletTransactionSkeleton(),
            GameAccountCardSkeleton(),
            SeasonLeaderboardRowSkeleton(),
            ProfileHeaderSkeleton(),
          ],
        ),
      ),
    );

    expect(find.byType(WalletBalanceSkeleton), findsOneWidget);
    expect(find.byType(WalletTransactionSkeleton), findsOneWidget);
    expect(find.byType(GameAccountCardSkeleton), findsOneWidget);
    expect(find.byType(SeasonLeaderboardRowSkeleton), findsOneWidget);
    expect(find.byType(ProfileHeaderSkeleton), findsOneWidget);
  });

  testWidgets('WalletScreen renders dual balance, counter animation, filter chips and topup button', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: WalletScreen(),
      ),
    );

    expect(find.text('VÍ TOURNAMENT'), findsOneWidget);
    expect(find.byType(WalletBalanceSkeleton), findsOneWidget);

    // Bơm qua thời gian skeleton loading (550ms) + AnimatedSwitcher (300ms) + Counter animation (1000ms)
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pump(const Duration(milliseconds: 350));
    await tester.pump(const Duration(milliseconds: 1050));

    expect(find.text('1500 V'), findsOneWidget);
    expect(find.text('50 V'), findsOneWidget);
    expect(find.text('Tất cả'), findsOneWidget);
    expect(find.text('Tạm giữ (Held)'), findsOneWidget);
    expect(find.text('Thưởng (Reward)'), findsOneWidget);
    expect(find.text('Nạp Sandbox'), findsOneWidget);
    expect(find.text('Hoàn tiền'), findsOneWidget);

    // Chuyển bộ lọc sang 'Thưởng (Reward)'
    await tester.tap(find.text('Thưởng (Reward)'));
    await tester.pump();
    expect(find.text('Thưởng giải Liên Quân Solo 1v1'), findsOneWidget);

    // Nhấn nút nạp Sandbox (+500 V)
    await tester.tap(find.text('NẠP TEST V'));
    await tester.pump(const Duration(milliseconds: 850));
    await tester.pump(const Duration(milliseconds: 1100));
    expect(find.text('2000 V'), findsOneWidget);
  });

  testWidgets('GameAccountScreen renders game account list, verified badge and copy UID', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: GameAccountScreen(),
      ),
    );

    expect(find.text('GAME ACCOUNTS'), findsOneWidget);
    expect(find.byType(GameAccountCardSkeleton), findsWidgets);

    // Bơm qua skeleton loading (500ms + 350ms)
    await tester.pump(const Duration(milliseconds: 550));
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('Liên Quân Mobile'), findsOneWidget);
    expect(find.text('Free Fire'), findsOneWidget);
    expect(find.text('ĐÃ XÁC THỰC'), findsWidgets);
    expect(find.text('2881928412'), findsOneWidget);

    // Nhấn sao chép UID
    final copyButtons = find.byIcon(Icons.copy_rounded);
    expect(copyButtons, findsWidgets);
    await tester.tap(copyButtons.first);
    await tester.pump();
    expect(find.text('✓ Đã sao chép UID Liên Quân Mobile (2881928412) vào bộ nhớ tạm!'), findsOneWidget);
  });

  testWidgets('SeasonHubScreen renders season hero, podium top 3 and handles tab switching', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: SeasonHubScreen(),
      ),
    );

    expect(find.text('MÙA GIẢI & DANH VỌNG'), findsOneWidget);

    // Bơm qua skeleton loading (550ms + 350ms)
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('MÙA 1: KHỞI NGUYÊN CHIẾN ĐỊA'), findsOneWidget);
    expect(find.text('TOP 3 DANH VỌNG MÙA GIẢI'), findsOneWidget);
    expect(find.text('QUÁN QUÂN'), findsOneWidget);
    expect(find.text('QuangHai VGM'), findsOneWidget);
    expect(find.text('BXH CÁ NHÂN (LIÊN QUÂN)'), findsOneWidget);
    expect(find.text('BXH ĐỘI TUYỂN (COMMUNITY)'), findsOneWidget);

    // Cuộn tới tab và chuyển tab sang 'BXH ĐỘI TUYỂN (COMMUNITY)'
    final teamTab = find.text('BXH ĐỘI TUYỂN (COMMUNITY)');
    await tester.ensureVisible(teamTab);
    await tester.tap(teamTab, warnIfMissed: false);
    await tester.pump(const Duration(milliseconds: 400));
  });

  testWidgets('ProfileScreen renders career highlights, trust score and logout dialog', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: ProfileScreen(),
      ),
    );

    expect(find.text('HỒ SƠ CÁ NHÂN'), findsOneWidget);
    expect(find.byType(ProfileHeaderSkeleton), findsOneWidget);

    // Bơm qua skeleton loading (500ms + 350ms)
    await tester.pump(const Duration(milliseconds: 550));
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('Lai Bâng'), findsOneWidget);
    expect(find.text('Player ID: #USR-99201 • Rank Cao Thủ'), findsOneWidget);
    expect(find.text('99.4%'), findsOneWidget);
    expect(find.text('48'), findsOneWidget);
    expect(find.text('68.8%'), findsOneWidget);
    expect(find.text('1,850 V'), findsOneWidget);

    // Cuộn tới nút ĐĂNG XUẤT TÀI KHOẢN trước khi tap
    final logoutButton = find.text('ĐĂNG XUẤT TÀI KHOẢN');
    await tester.ensureVisible(logoutButton);
    await tester.tap(logoutButton);
    await tester.pumpAndSettle();

    expect(find.text('Bạn có chắc chắn muốn đăng xuất khỏi Tournament Platform trên thiết bị này không?'), findsOneWidget);
    expect(find.text('HỦY BỎ'), findsOneWidget);

    // Nhấn HỦY BỎ để đóng dialog
    await tester.tap(find.text('HỦY BỎ'));
    await tester.pumpAndSettle();
    expect(find.text('Bạn có chắc chắn muốn đăng xuất khỏi Tournament Platform trên thiết bị này không?'), findsNothing);
  });

  testWidgets('TournamentTeamRoomScreen transitions from skeleton to roster and handles invite copy and leave dialog', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: TournamentTeamRoomScreen(tournamentId: 't-01', teamId: 'team-01'),
      ),
    );

    expect(find.text('PHÒNG ĐỘI • SFA'), findsOneWidget);
    expect(find.byType(TeamRoomSkeletonView), findsOneWidget);

    // Bơm qua skeleton loading (600ms + 350ms)
    await tester.pump(const Duration(milliseconds: 650));
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('Saigon Flash Academy'), findsOneWidget);
    expect(find.text('Mã Đội: #TEAM-SFA-01'), findsOneWidget);
    expect(find.text('Trần Thế Vinh'), findsOneWidget);
    expect(find.text('Cọc đội: 40 V HELD'), findsOneWidget);

    // Nhấn sao chép liên kết mời
    await tester.tap(find.byIcon(Icons.share));
    await tester.pump();
    expect(find.text('✓ Đã sao chép liên kết mời thành viên vào đội!'), findsOneWidget);

    // Cuộn tới nút RỜI ĐỘI & HOÀN TIỀN CỌC
    final leaveButton = find.text('RỜI ĐỘI & HOÀN TIỀN CỌC');
    await tester.ensureVisible(leaveButton);
    await tester.tap(leaveButton);
    await tester.pumpAndSettle();

    expect(find.text('XÁC NHẬN RỜI ĐỘI?'), findsOneWidget);
    expect(find.text('Ở LẠI'), findsOneWidget);

    // Đóng dialog
    await tester.tap(find.text('Ở LẠI'));
    await tester.pumpAndSettle();
    expect(find.text('XÁC NHẬN RỜI ĐỘI?'), findsNothing);
  });

  testWidgets('TeamSelectionScreen create team modal validates team name requirement', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: TeamSelectionScreen(tournamentId: 't-01'),
      ),
    );

    // Bơm qua skeleton loading
    await tester.pump(const Duration(milliseconds: 650));
    await tester.pump(const Duration(milliseconds: 400));

    // Nhấn nút TẠO ĐỘI
    await tester.tap(find.text('TẠO ĐỘI'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 300));

    expect(find.text('TẠO ĐỘI MỚI (TEAM-002)'), findsOneWidget);
    expect(find.text('TẠO ĐỘI VÀ ĐĂNG KÝ CỌC 10 V'), findsOneWidget);

    // Nhấn tạo mà không nhập tên đội
    await tester.tap(find.text('TẠO ĐỘI VÀ ĐĂNG KÝ CỌC 10 V'));
    await tester.pump();

    expect(find.text('Tên đội phải có tối thiểu 3 ký tự!'), findsOneWidget);
  });

  testWidgets('CompetitionRestrictionBanner renders penalty details and triggers pay callback', (tester) async {
    bool payCalled = false;
    bool appealCalled = false;

    await tester.pumpWidget(
      wrapWidget(
        CompetitionRestrictionBanner(
          reason: 'VI PHẠM NO-SHOW (VẮNG MẶT TRẬN ĐẤU)',
          tournamentTitle: 'Liên Quân S1 • QF-04',
          remainingPenaltyV: 40,
          totalLiabilityV: 50,
          forfeitedFeeV: 10,
          additionalPenaltyV: 40,
          onPay: () => payCalled = true,
          onAppeal: () => appealCalled = true,
        ),
      ),
    );

    expect(find.text('HẠN CHẾ THAM GIA GIẢI'), findsOneWidget);
    expect(find.text('VI PHẠM NO-SHOW (VẮNG MẶT TRẬN ĐẤU)'), findsOneWidget);
    expect(find.text('40 V'), findsOneWidget);
    expect(find.text('KHÁNG CÁO'), findsOneWidget);
    expect(find.text('NỘP PHẠT (40 V)'), findsOneWidget);

    // Mở rộng chi tiết
    await tester.tap(find.text('Chi tiết'));
    await tester.pump();

    expect(find.text('Cọc cá nhân đã bị tịch thu:'), findsOneWidget);
    expect(find.text('-10 V'), findsOneWidget);
    expect(find.text('Phạt bổ sung vi phạm no-show:'), findsOneWidget);
    expect(find.text('-40 V'), findsOneWidget);
    expect(find.text('Tổng nghĩa vụ bồi hoàn (Total Liability):'), findsOneWidget);

    // Bấm Nộp phạt
    await tester.tap(find.text('NỘP PHẠT (40 V)'));
    await tester.pump();
    expect(payCalled, isTrue);

    // Bấm Kháng cáo
    await tester.tap(find.text('KHÁNG CÁO'));
    await tester.pump();
    expect(appealCalled, isTrue);
  });

  testWidgets('TournamentDetailScreen disables registration CTA when isUserRestricted is true', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: TournamentDetailScreen(
          tournamentId: 't-01',
          isUserRestricted: true,
        ),
      ),
    );

    await tester.pump(const Duration(milliseconds: 700));
    await tester.pump(const Duration(milliseconds: 300));

    expect(find.text('BỊ HẠN CHẾ (CẦN NỘP PHẠT)'), findsOneWidget);

    // Nhấn nút bị hạn chế: hiển thị cảnh báo
    await tester.tap(find.text('BỊ HẠN CHẾ (CẦN NỘP PHẠT)'));
    await tester.pump();

    expect(find.text('Tài khoản đang bị hạn chế tham gia giải đấu do vi phạm no-show. Vui lòng vào Ví Tournament để nộp phạt!'), findsOneWidget);
  });

  testWidgets('TeamSelectionScreen blocks join and create team when isUserRestricted is true', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: TeamSelectionScreen(
          tournamentId: 't-01',
          isUserRestricted: true,
        ),
      ),
    );

    await tester.pump(const Duration(milliseconds: 700));
    await tester.pump(const Duration(milliseconds: 300));

    expect(find.text('TÀI KHOẢN ĐANG BỊ HẠN CHẾ (RESTRICTED)'), findsOneWidget);
    expect(find.text('Còn nợ 40 V phạt no-show • Cần thanh toán để mở khóa tạo/vào đội.'), findsOneWidget);

    // Thử tạo đội khi bị hạn chế
    await tester.tap(find.text('TẠO ĐỘI'));
    await tester.pump();

    expect(find.text('Tài khoản đang bị hạn chế thi đấu do chưa nộp phạt no-show. Không thể tạo đội!'), findsOneWidget);
  });

  testWidgets('DynamicEventRenderer renders generic campaign schema and executes claim callback', (tester) async {
    bool claimCalled = false;

    final testCampaign = EventCampaign(
      id: 'EVT-TEST-01',
      title: 'Chiến Binh Thử Nghiệm',
      subtitle: 'Generic Schema Campaign',
      description: 'Mô tả thử nghiệm không phụ thuộc hardcoded event type',
      themeVariant: EventThemeVariant.cyberpunk,
      status: EventLifecycleStatus.active,
      startsAt: DateTime(2026, 10, 1),
      endsAt: DateTime(2026, 11, 1),
      eligibilitySummary: 'Dành cho tuyển thủ hợp lệ',
      objectives: const [
        EventObjective(
          id: 'o-1',
          title: 'Đấu 3 trận giải',
          description: 'Hoàn thành 3 trận đấu hợp lệ',
          current: 3,
          target: 3,
          unit: 'trận',
          isCompleted: true,
        ),
      ],
      rewards: const [
        EventReward(
          id: 'r-1',
          type: RewardType.seasonPoints,
          title: '+100 Điểm Mùa',
          valueString: '+100 V',
          isUnlocked: true,
          isClaimed: false,
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DynamicEventRenderer(
            campaign: testCampaign,
            onClaimRewards: () => claimCalled = true,
          ),
        ),
      ),
    );

    await tester.pump();

    expect(find.text('Chiến Binh Thử Nghiệm'), findsOneWidget);
    expect(find.text('CAMPAIGN ID: EVT-TEST-01'), findsOneWidget);
    expect(find.text('Đấu 3 trận giải'), findsOneWidget);
    expect(find.text('3 / 3 trận'), findsOneWidget);
    expect(find.text('SẴN SÀNG NHẬN'), findsOneWidget);

    // Cuộn tới và bấm nhận thưởng
    await tester.ensureVisible(find.text('NHẬN TẤT CẢ PHẦN THƯỞNG ĐÃ MỞ'));
    await tester.pump();
    await tester.tap(find.text('NHẬN TẤT CẢ PHẦN THƯỞNG ĐÃ MỞ'));
    await tester.pump();

    expect(claimCalled, isTrue);
  });

  testWidgets('LeaderboardDetailScreen renders podium top 3 and sticky my rank bar', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: LeaderboardDetailScreen(),
      ),
    );

    await tester.pump();

    expect(find.text('BẢNG XẾP HẠNG DANH VỌNG'), findsOneWidget);
    expect(find.text('QuangHai VGM'), findsOneWidget);
    expect(find.text('Bâng SGP'), findsOneWidget);
    expect(find.text('Han Captain'), findsOneWidget);

    // Sticky My Rank Bar
    expect(find.text('#14 VanKhanh_Pro (Bạn)'), findsWidgets);
    expect(find.text('320 Điểm'), findsWidgets);
    expect(find.text('VỊ TRÍ'), findsOneWidget);

    // Nhấn Vị trí
    await tester.tap(find.text('VỊ TRÍ'));
    await tester.pump();

    expect(find.text('Đang định vị thứ hạng #14 của bạn trên bảng tổng sắp.'), findsOneWidget);
  });

  testWidgets('HallOfFameScreen displays past champions, trophies and MVPs', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: HallOfFameScreen(),
      ),
    );

    await tester.pump();

    expect(find.text('DANH SẢNH VINH DANH (HALL OF FAME)'), findsOneWidget);
    expect(find.text('TIỀN MÙA GIẢI: KHAI MỞ CHIẾN TRƯỜNG'), findsOneWidget);
    expect(find.text('VGM GAMING (V Gaming)'), findsOneWidget);
    expect(find.text('QuangHai VGM'), findsOneWidget);
    expect(find.text('85000 V'), findsOneWidget);
  });

  testWidgets('PrestigeCollectionScreen allows equipping VIP frames and titles', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: PrestigeCollectionScreen(),
      ),
    );

    await tester.pump();

    expect(find.text('BỘ SƯU TẬP DANH VỌNG'), findsOneWidget);
    expect(find.text('Genesis Gold Master'), findsOneWidget);
    expect(find.text('Cyberpunk Neon Matrix'), findsOneWidget);

    // Bấm trang bị khung Cyberpunk
    await tester.tap(find.widgetWithText(OutlinedButton, 'TRANG BỊ'));
    await tester.pump();

    expect(find.text('✓ Đã trang bị Khung Avatar VIP thành công vào Hồ Sơ!'), findsOneWidget);
  });

  testWidgets('SeasonRewardDetailScreen renders estimated pool, 20% net breakdown and 50/30/20 rank allocation', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: SeasonRewardDetailScreen(
          isFinalized: false,
          isUnderage: false,
          isKycVerified: true,
        ),
      ),
    );

    await tester.pump();

    expect(find.text('QUỸ THƯỞNG & TUÂN THỦ MÙA GIẢI'), findsOneWidget);
    expect(find.text('QUỸ ƯỚC TÍNH (ESTIMATED POOL)'), findsOneWidget);
    expect(find.text('52,000'), findsOneWidget);
    expect(find.text('CƠ CHẾ NGUỒN QUỸ (SPEC §22.1)'), findsOneWidget);
    expect(find.text('260,000 V'), findsOneWidget);
    expect(find.text('52,000 V'), findsOneWidget);
    expect(find.text('13,000 V'), findsOneWidget); // Top 1 50%
    expect(find.text('7,800 V'), findsOneWidget);  // Top 2 30%
    expect(find.text('5,200 V'), findsOneWidget);  // Top 3 20%
    expect(find.text('Đã xác nhận độ tuổi hợp lệ (≥ 18 tuổi)'), findsOneWidget);
  });

  testWidgets('SeasonRewardDetailScreen displays minor protection policy when isUnderage is true', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: SeasonRewardDetailScreen(
          isFinalized: false,
          isUnderage: true,
          isKycVerified: true,
        ),
      ),
    );

    await tester.pump();

    expect(find.text('CHÍNH SÁCH BẢO VỆ NGƯỜI CHƯA THÀNH NIÊN (<18 TUỔI)'), findsOneWidget);
    expect(find.text('HẠN CHẾ <18'), findsOneWidget);
    expect(find.text('Tài khoản chưa đủ 18 tuổi • Chế độ danh dự'), findsOneWidget);
  });

  testWidgets('CommunityTeamsScreen renders community teams list, filters recruiting, and handles team creation', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: CommunityTeamsScreen(),
      ),
    );

    await tester.pump();

    expect(find.text('CHIẾN ĐỘI CỘNG ĐỒNG (COMMUNITY)'), findsOneWidget);
    expect(find.text('Saigon Phantom'), findsOneWidget);
    expect(find.text('V Gaming'), findsOneWidget);
    expect(find.text('Team Flash'), findsOneWidget);

    // Bấm checkbox chỉ hiện đội đang tuyển quân
    await tester.tap(find.text('Chỉ hiện đội đang tuyển quân'));
    await tester.pump();

    // Team Flash không tuyển quân sẽ bị ẩn, Saigon Phantom tuyển quân vẫn hiển thị
    expect(find.text('Saigon Phantom'), findsOneWidget);
    expect(find.text('Team Flash'), findsNothing);

    // Mở Dialog Tạo đội
    await tester.tap(find.text('TẠO ĐỘI'));
    await tester.pumpAndSettle();

    expect(find.text('TẠO CHIẾN ĐỘI CỘNG ĐỒNG'), findsOneWidget);
    expect(find.textContaining('Bất biến Spec §19: CommunityTeam là định danh bền vững'), findsOneWidget);

    // Nhập Tên và Tag
    await tester.enterText(find.widgetWithText(TextField, 'Tên chiến đội'), 'Cerberus Esports');
    await tester.enterText(find.widgetWithText(TextField, 'Tag viết tắt (2-5 ký tự)'), 'CES');
    await tester.pump();

    // Bấm Tạo đội trong Dialog
    final createBtn = find.descendant(
      of: find.byType(AlertDialog),
      matching: find.text('TẠO ĐỘI'),
    );
    await tester.tap(createBtn);
    await tester.pumpAndSettle();

    expect(find.text('✓ Đã tạo thành công chiến đội [CES] Cerberus Esports!'), findsOneWidget);
  });

  testWidgets('CommunityTeamDetailScreen renders team details, roster tabs, trophies, and handles application', (tester) async {
    final team = sampleCommunityTeams.first;
    await tester.pumpWidget(
      MaterialApp(
        home: CommunityTeamDetailScreen(initialTeam: team),
      ),
    );

    await tester.pump();

    expect(find.text('Saigon Phantom'), findsOneWidget);
    expect(find.text('SGP'), findsWidgets);
    expect(find.text('Lai Bâng'), findsOneWidget);
    expect(find.text('Bá Chủ Đấu Trường'), findsOneWidget);
    expect(find.text('ĐỘI HÌNH (6)'), findsOneWidget);

    // Chuyển tab sang Phòng truyền thống
    await tester.tap(find.text('PHÒNG TRUYỀN THỐNG (2)'));
    await tester.pumpAndSettle();

    expect(find.text('Quán Quân Giải Đấu Tiền Mùa Giải 2026'), findsOneWidget);
    expect(find.textContaining('40000 V'), findsOneWidget);

    // Bấm Gửi đơn ứng tuyển
    await tester.tap(find.text('GỬI ĐƠN ỨNG TUYỂN VÀO CHIẾN ĐỘI'));
    await tester.pump();

    expect(find.textContaining('Đã gửi đơn gia nhập đến Ban Quản Trị chiến đội [SGP] Saigon Phantom'), findsOneWidget);
    expect(find.text('ĐÃ GỬI ĐƠN ỨNG TUYỂN (CHỜ DUYỆT)'), findsOneWidget);
  });

  testWidgets('RecruitmentBoardScreen renders LFM/LFT posts, non-interference invariant, and recruitment actions', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: RecruitmentBoardScreen(),
      ),
    );

    await tester.pump();

    expect(find.text('THỊ TRƯỜNG TUYỂN QUÂN (LFT/LFM)'), findsOneWidget);
    expect(find.textContaining('SOCIAL NON-INTERFERENCE INVARIANT'), findsOneWidget);
    expect(find.text('CHIẾN ĐỘI TÌM QUÂN (LFM)'), findsOneWidget);
    expect(find.text('Tuyển 01 Đi Rừng (Jungle) try-hard Giải Mùa 1'), findsOneWidget);

    // Bấm nút Ứng tuyển ngay trên bài LFM đầu tiên
    await tester.tap(find.widgetWithText(ElevatedButton, 'ỨNG TUYỂN NGAY').first);
    await tester.pump();

    expect(find.textContaining('Đã gửi thông tin ứng tuyển vào bài đăng'), findsOneWidget);

    // Chờ snackbar cũ hoàn thành
    await tester.pump(const Duration(milliseconds: 500));

    // Chuyển tab sang Tuyển thủ tìm đội (LFT)
    await tester.tap(find.text('TUYỂN THỦ TÌM ĐỘI (LFT)'));
    await tester.pumpAndSettle();

    expect(find.text('Tuyển thủ Đường Giữa (Mid) tìm team try-hard'), findsOneWidget);

    // Bấm Mời vào đội
    await tester.tap(find.widgetWithText(ElevatedButton, 'MỜI VÀO ĐỘI').first);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 600));

    expect(find.textContaining('Đã gửi lời mời tham gia chiến đội'), findsOneWidget);
  });

  testWidgets('ReportSafetyDialog renders violation categories, invariant note, and submits report safely', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => ElevatedButton(
              onPressed: () {
                ReportSafetyDialog.show(
                  context,
                  targetName: 'ToxicPlayer#1234',
                  targetType: 'Tuyển thủ',
                );
              },
              child: const Text('BÁO CÁO'),
            ),
          ),
        ),
      ),
    );

    // Mở ReportSafetyDialog
    await tester.tap(find.text('BÁO CÁO'));
    await tester.pumpAndSettle();

    expect(find.text('BÁO CÁO VI PHẠM AN TOÀN'), findsOneWidget);
    expect(find.text('ToxicPlayer#1234'), findsOneWidget);
    expect(find.textContaining('Báo cáo an toàn mạng xã hội tuyệt đối KHÔNG làm gián đoạn kênh lệnh thi đấu'), findsOneWidget);

    // Nhập chi tiết bằng chứng
    await tester.enterText(find.byType(TextField), 'Sử dụng ngôn từ xúc phạm sau khi thua trận.');
    await tester.pump();

    // Bấm Gửi báo cáo
    await tester.tap(find.widgetWithText(ElevatedButton, 'GỬI BÁO CÁO'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 700));

    expect(find.textContaining('Đã ghi nhận báo cáo an toàn'), findsOneWidget);
  });

  testWidgets('NetworkConnectivityBanner renders offline, reconnecting and online states with retry callback', (tester) async {
    bool retryTapped = false;

    // Test Offline State
    await tester.pumpWidget(
      wrapWidget(
        NetworkConnectivityBanner(
          status: NetworkStatus.offline,
          onRetry: () => retryTapped = true,
        ),
      ),
    );

    expect(find.text('MẤT KẾT NỐI MẠNG'), findsOneWidget);
    expect(find.textContaining('Dữ liệu cục bộ được bảo vệ an toàn'), findsOneWidget);
    expect(find.text('THỬ LẠI'), findsOneWidget);

    await tester.tap(find.text('THỬ LẠI'));
    expect(retryTapped, isTrue);

    // Test Reconnecting State
    await tester.pumpWidget(
      wrapWidget(
        const NetworkConnectivityBanner(
          status: NetworkStatus.reconnecting,
        ),
      ),
    );

    expect(find.text('ĐANG KHÔI PHỤC PHIÊN KẾT NỐI...'), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    // Test Online State
    await tester.pumpWidget(
      wrapWidget(
        const NetworkConnectivityBanner(
          status: NetworkStatus.online,
        ),
      ),
    );

    expect(find.text('KẾT NỐI ỔN ĐỊNH'), findsOneWidget);
  });

  testWidgets('SensitiveDataMasker masks confidential fields and toggles visibility safely', (tester) async {
    await tester.pumpWidget(
      wrapWidget(
        const Column(
          children: [
            SensitiveDataMasker(
              rawValue: '0987654321',
              type: SensitiveDataType.phoneNumber,
              label: 'SĐT',
            ),
            SensitiveDataMasker(
              rawValue: '079201001234',
              type: SensitiveDataType.nationalId,
              label: 'CCCD',
            ),
            SensitiveDataMasker(
              rawValue: '1029384756',
              type: SensitiveDataType.bankAccount,
              label: 'Ngân hàng',
            ),
          ],
        ),
      ),
    );

    // Kiểm tra đã được làm mờ đúng định dạng
    expect(find.text('098****321'), findsOneWidget);
    expect(find.text('0792********'), findsOneWidget);
    expect(find.text('**** **** 4756'), findsOneWidget);

    // Bấm hiện số điện thoại
    await tester.tap(find.byType(InkWell).first);
    await tester.pump();

    expect(find.text('0987654321'), findsOneWidget);

    // Bấm ẩn lại
    await tester.tap(find.byType(InkWell).first);
    await tester.pump();

    expect(find.text('098****321'), findsOneWidget);
  });

  testWidgets('ProfilePrivacyScreen (PROFILE-005) allows configuring field privacy and previewing public redaction', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: ProfilePrivacyScreen(),
      ),
    );

    await tester.pump();

    expect(find.text('QUYỀN RIÊNG TƯ & BẢO VỆ DỮ LIỆU'), findsOneWidget);
    expect(find.textContaining('BẤT BIẾN BẢO MẬT DỮ LIỆU (SPEC §19 & §35)'), findsOneWidget);
    expect(find.text('Hiển thị số dư Ví V trên hồ sơ công khai'), findsOneWidget);

    // Chuyển sang Tab Xem trước công khai (Public Preview)
    await tester.tap(find.text('XEM TRƯỚC CÔNG KHAI'));
    await tester.pumpAndSettle();

    expect(find.text('THÔNG TIN LIÊN HỆ & BẢO VỆ (REDACTED)'), findsOneWidget);
    expect(find.text('098****321'), findsOneWidget);
    expect(find.text('v***4@tournament.gg'), findsOneWidget);
    expect(find.text('Số dư Ví V: [Chủ tài khoản đã ẩn]'), findsOneWidget);

    // Bấm Lưu cài đặt
    await tester.tap(find.text('LƯU CÀI ĐẶT QUYỀN RIÊNG TƯ'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 600));

    expect(find.textContaining('Cài đặt quyền riêng tư & bảo vệ dữ liệu (PROFILE-005) đã được lưu'), findsOneWidget);
  });

  testWidgets('RateOperatorScreen (OPR-002) renders rating stars, criteria tags, and prevents review abuse', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: RateOperatorScreen(),
      ),
    );

    await tester.pump();

    expect(find.text('ĐÁNH GIÁ TRỌNG TÀI (OPR-002)'), findsOneWidget);
    expect(find.textContaining('Bất biến FSL-06 & §19: Tuyển thủ đã hoàn thành giải được đánh giá 1 lần duy nhất'), findsOneWidget);
    expect(find.text('5 Sao • Xuất sắc, tác phong chuẩn Esports'), findsOneWidget);

    // Tap đánh giá 4 sao sử dụng Semantics label chuẩn Accessibility
    await tester.tap(find.bySemanticsLabel('Đánh giá 4 sao'));
    await tester.pump();

    expect(find.text('4 Sao • Tốt, hỗ trợ nhiệt tình'), findsOneWidget);

    // Bấm chọn tag tiêu chí
    await tester.tap(find.widgetWithText(FilterChip, 'Hỗ trợ kịp thời'));
    await tester.pump();

    // Nhập nhận xét
    await tester.enterText(find.byType(TextField), 'Trọng tài xử lý phòng đấu rất nhanh và công tâm.');
    await tester.pump();

    // Bấm Gửi đánh giá (cuộn tới nút trước khi tap)
    final submitBtn = find.text('GỬI ĐÁNH GIÁ CHÍNH THỨC');
    await tester.ensureVisible(submitBtn);
    await tester.tap(submitBtn);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 700));

    expect(find.textContaining('Gửi đánh giá Trọng tài thành công'), findsOneWidget);
    expect(find.text('✓ BẠN ĐÃ ĐÁNH GIÁ GIẢI ĐẤU NÀY'), findsOneWidget);
  });

  testWidgets('MatchRoomScreen renders NetworkConnectivityBanner when network status is offline', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: MatchRoomScreen(
          matchId: 'm-01',
          networkStatus: NetworkStatus.offline,
        ),
      ),
    );

    expect(find.text('MẤT KẾT NỐI MẠNG'), findsOneWidget);

    // Fast forward shimmer loading (1000ms) to resolve initial Future.delayed timer
    await tester.pump(const Duration(milliseconds: 1000));
    await tester.pump();
  });
}


