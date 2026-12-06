import 'package:flutter_test/flutter_test.dart';
import 'package:player_mobile/app/runtime_mode.dart';

void main() {
  test('mock data is disabled unless explicitly opted into debug demo', () {
    expect(demoMode, isFalse);
  });
}
