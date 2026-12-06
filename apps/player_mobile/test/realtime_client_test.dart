import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:player_mobile/core/realtime/realtime_client.dart';
import 'package:player_mobile/features/match_room/presentation/match_room_screen.dart';

void main() {
  test('MockRealtimeClient handles subscriptions, event dispatches and gap detection', () {
    final client = MockRealtimeClient();
    client.connect(token: 'test-token');
    expect(client.isConnected, isTrue);

    client.subscribe('match:match-001');
    expect(client.subscribedChannels.contains('match:match-001'), isTrue);

    int eventCount = 0;
    client.addListener('MATCH_RESULT_PROVISIONAL', (event) {
      eventCount++;
      if (eventCount == 1) {
        expect(event.data['score_a'], equals(2));
        expect(event.data['score_b'], equals(1));
      } else if (eventCount == 2) {
        expect(event.data['score_a'], equals(3));
        expect(event.data['score_b'], equals(1));
      }
    });

    // 1. Dispatch normal monotonic event
    client.emit(const RealtimeEnvelope(
      eventId: 'ev-1',
      eventType: 'MATCH_RESULT_PROVISIONAL',
      eventVersion: 1,
      aggregateType: 'MATCH',
      aggregateId: 'match-001',
      aggregateVersion: 1,
      occurredAt: '2026-10-22T21:00:00Z',
      correlationId: 'corr-1',
      data: {'score_a': 2, 'score_b': 1},
    ));
    expect(eventCount, equals(1));

    // 2. Gap detection test
    bool gapDetected = false;
    client.setGapCallback((aggId, expected, received) {
      gapDetected = true;
      expect(aggId, equals('match-001'));
      expect(expected, equals(2));
      expect(received, equals(4)); // Gap! received 4 instead of 2
    });

    client.emit(const RealtimeEnvelope(
      eventId: 'ev-2',
      eventType: 'MATCH_RESULT_PROVISIONAL',
      eventVersion: 1,
      aggregateType: 'MATCH',
      aggregateId: 'match-001',
      aggregateVersion: 4, // Jumps from v1 to v4!
      occurredAt: '2026-10-22T21:00:01Z',
      correlationId: 'corr-2',
      data: {'score_a': 3, 'score_b': 1},
    ));
    expect(gapDetected, isTrue);
  });

  testWidgets('MatchRoomScreen updates live score when receiving MATCH_RESULT_PROVISIONAL realtime event',
      (tester) async {
    final mockClient = MockRealtimeClient();

    await tester.pumpWidget(
      MaterialApp(
        home: MatchRoomScreen(
          matchId: 'live-match-123',
          realtimeClient: mockClient,
        ),
      ),
    );

    // Initial settle
    await tester.pump(const Duration(milliseconds: 1000));

    // Emit live score update from websocket
    mockClient.emit(const RealtimeEnvelope(
      eventId: 'evt-score-update',
      eventType: 'MATCH_RESULT_PROVISIONAL',
      eventVersion: 1,
      aggregateType: 'MATCH',
      aggregateId: 'live-match-123',
      aggregateVersion: 2,
      occurredAt: '2026-10-22T21:05:00Z',
      correlationId: 'corr-100',
      data: {
        'score_a': 3,
        'score_b': 0,
      },
    ));

    await tester.pump();

    // Verify MatchRoomScreen now reflects the updated score
    expect(find.text('3'), findsOneWidget);
    expect(find.text('0'), findsOneWidget);
  });
}
