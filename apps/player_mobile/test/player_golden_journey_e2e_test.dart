import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:design_system/design_system.dart';
import 'package:player_mobile/shared/widgets/tournament_card.dart';
import 'package:player_mobile/shared/widgets/result_submission_card.dart';
import 'package:player_mobile/features/tournament/presentation/tournament_detail_screen.dart';
import 'package:player_mobile/features/team/presentation/team_selection_screen.dart';
import 'package:player_mobile/features/team/presentation/tournament_team_room_screen.dart';
import 'package:player_mobile/features/match_room/presentation/match_room_screen.dart';
import 'package:player_mobile/features/operator/presentation/rate_operator_screen.dart';
import 'package:player_mobile/features/profile/presentation/profile_privacy_screen.dart';
import 'package:player_mobile/shared/widgets/sensitive_data_masker.dart';

void main() {
  Widget wrapWidget(Widget child) {
    return MaterialApp(
      theme: EsportsTheme.darkTheme,
      home: Scaffold(body: SingleChildScrollView(child: child)),
    );
  }

  group('E2E Mobile Player Golden Journey & Security Scenarios', () {
    testWidgets('Phase 1: Discovery & Tournament Detail Inspection', (tester) async {
      // 1. Player discovers Tournament Card on Home Feed
      await tester.pumpWidget(
        wrapWidget(
          TournamentCard(
            title: 'LIÊN QUÂN S1 OPEN',
            prizePoolV: 800,
            entryFeeV: 50,
            currentEntries: 12,
            maxEntries: 16,
            startsAtText: '19:00 Hôm nay',
            onTap: () {},
          ),
        ),
      );

      expect(find.text('LIÊN QUÂN S1 OPEN'), findsOneWidget);
      expect(find.text('800 V'), findsOneWidget);
      expect(find.text('50 V'), findsOneWidget);
      expect(find.text('12/16 Đội'), findsOneWidget);

      // 2. Player opens Tournament Detail Screen
      await tester.pumpWidget(
        const MaterialApp(
          home: TournamentDetailScreen(
            tournamentId: 't-01',
          ),
        ),
      );

      // Let skeleton shimmer settle
      await tester.pump(const Duration(milliseconds: 700));
      await tester.pump(const Duration(milliseconds: 400));

      expect(find.text('CHI TIẾT GIẢI ĐẤU'), findsOneWidget);
      expect(find.text('LIÊN QUÂN CỘNG ĐỒNG - MÙA 1 (TUẦN 2)'), findsOneWidget);
      expect(find.text('CƠ CẤU PHÂN BỔ QUỸ GIẢI THƯỞNG (PRESET v2.2)'), findsOneWidget);
    });

    testWidgets('Phase 2: Team Selection & Escrow Hold Verification in Team Room', (tester) async {
      // 1. Player views available teams
      await tester.pumpWidget(
        const MaterialApp(
          home: TeamSelectionScreen(
            tournamentId: 't-01',
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 650));
      await tester.pump(const Duration(milliseconds: 400));

      expect(find.text('CHỌN ĐỘI THI ĐẤU (TEAM-003)'), findsOneWidget);
      expect(find.text('Saigon Flash Academy'), findsOneWidget);
      expect(find.text('TẠO ĐỘI'), findsOneWidget);

      // 2. Player enters Team Room with members and Escrow Holds
      await tester.pumpWidget(
        const MaterialApp(
          home: TournamentTeamRoomScreen(
            tournamentId: 't-01',
            teamId: 'team-01',
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 650));
      await tester.pump(const Duration(milliseconds: 400));

      expect(find.text('PHÒNG ĐỘI • SFA'), findsOneWidget);
      expect(find.text('Saigon Flash Academy'), findsOneWidget);
      expect(find.text('Cọc đội: 40 V HELD'), findsOneWidget);
    });

    testWidgets('Phase 3: Match Room & Dual-Submission Result', (tester) async {
      // 1. Player opens Match Room
      await tester.pumpWidget(
        const MaterialApp(
          home: MatchRoomScreen(
            matchId: 'M01_R16',
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 1000));
      await tester.pump(const Duration(milliseconds: 400));

      expect(find.text('PHÒNG ĐẤU #M01 • R16'), findsOneWidget);
      expect(find.text('LIÊN QUÂN CỘNG ĐỒNG • TỨ KẾT 01'), findsOneWidget);

      // 2. Result submission widget test
      await tester.pumpWidget(
        wrapWidget(
          const ResultSubmissionCard(
            status: ResultSubmissionStatus.provisional,
            myClaimedScore: '2 - 0',
            opponentClaimedScore: '2 - 0',
            disputeCountdownText: '04:59',
          ),
        ),
      );

      expect(find.text('PROVISIONAL'), findsOneWidget);
      expect(find.text('2 - 0'), findsNWidgets(2));
      expect(find.text('KHIẾU NẠI KẾT QUẢ'), findsOneWidget);
    });

    testWidgets('Phase 4: Post-Match Operator Rating (OPR-002)', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: RateOperatorScreen(),
        ),
      );
      await tester.pump();

      expect(find.text('ĐÁNH GIÁ TRỌNG TÀI (OPR-002)'), findsOneWidget);
      expect(find.textContaining('Bất biến FSL-06 & §19: Tuyển thủ đã hoàn thành giải được đánh giá 1 lần duy nhất'), findsOneWidget);
      expect(find.text('5 Sao • Xuất sắc, tác phong chuẩn Esports'), findsOneWidget);

      // Select criteria tag
      await tester.tap(find.widgetWithText(FilterChip, 'Hỗ trợ kịp thời'));
      await tester.pump();

      // Submit review button is enabled
      final submitBtn = find.text('GỬI ĐÁNH GIÁ CHÍNH THỨC');
      expect(submitBtn, findsOneWidget);
      await tester.ensureVisible(submitBtn);
      await tester.tap(submitBtn);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 700));

      expect(find.textContaining('Gửi đánh giá Trọng tài thành công'), findsOneWidget);
      expect(find.text('✓ BẠN ĐÃ ĐÁNH GIÁ GIẢI ĐẤU NÀY'), findsOneWidget);
    });

    testWidgets('Phase 5: Profile Privacy & Public Redaction Verification (PROFILE-005)', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: ProfilePrivacyScreen(),
        ),
      );
      await tester.pump();

      expect(find.text('QUYỀN RIÊNG TƯ & BẢO VỆ DỮ LIỆU'), findsOneWidget);
      expect(find.textContaining('BẤT BIẾN BẢO MẬT DỮ LIỆU (SPEC §19 & §35)'), findsOneWidget);
      expect(find.text('Hiển thị số dư Ví V trên hồ sơ công khai'), findsOneWidget);

      // Switch to Public Preview tab
      await tester.tap(find.text('XEM TRƯỚC CÔNG KHAI'));
      await tester.pumpAndSettle();

      expect(find.text('THÔNG TIN LIÊN HỆ & BẢO VỆ (REDACTED)'), findsOneWidget);
      expect(find.text('098****321'), findsOneWidget);
      expect(find.text('v***4@tournament.gg'), findsOneWidget);
      expect(find.text('Số dư Ví V: [Chủ tài khoản đã ẩn]'), findsOneWidget);

      // Verify masking formatter operates reliably
      expect(SensitiveDataFormatter.mask('0912345678', SensitiveDataType.phoneNumber), '091****678');
      expect(SensitiveDataFormatter.mask('player@tournament.vn', SensitiveDataType.email), 'p***r@tournament.vn');
      expect(SensitiveDataFormatter.mask('079201004567', SensitiveDataType.nationalId), '0792********');
      expect(SensitiveDataFormatter.mask('9876543210', SensitiveDataType.gameUid), '98****10');
    });
  });
}
