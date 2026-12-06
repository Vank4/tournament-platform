import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:player_mobile/app/app.dart';

void main() {
  testWidgets('TournamentApp smoke test with router', (WidgetTester tester) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(
      const ProviderScope(
        child: TournamentApp(),
      ),
    );
    await tester.pumpAndSettle();

    // Verify that the initial screen is GIẢI ĐẤU.
    expect(find.textContaining('Chưa kết nối dịch vụ.'), findsOneWidget);

    // Verify bottom navigation bar destinations
    expect(find.text('Ví V'), findsNothing);
    expect(find.text('Game UID'), findsNothing);
    expect(find.text('Hồ sơ'), findsNothing);
  });
}
