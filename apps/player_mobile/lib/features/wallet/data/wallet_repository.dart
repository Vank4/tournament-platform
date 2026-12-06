import 'package:flutter/foundation.dart';
import '../../../app/runtime_mode.dart';
import '../../../core/api/api_client.dart';
import '../../../core/api/api_constants.dart';
import 'wallet_model.dart';

/// Repository for reading player's wallet balance and ledger transaction history
class WalletRepository {
  final ApiClient _api = ApiClient();

  static const WalletBalanceModel _emptyLiveWallet = WalletBalanceModel(
    id: '',
    currency: 'V',
    displaySymbol: 'V',
    availableV: 0.0,
    heldV: 0.0,
    pendingWithdrawV: 0.0,
  );

  static const WalletBalanceModel _fallbackWallet = WalletBalanceModel(
    id: 'wallet-local-01',
    currency: 'FAKE_V',
    displaySymbol: 'V',
    availableV: 1500.0,
    heldV: 50.0,
    pendingWithdrawV: 0.0,
  );

  static final List<WalletLedgerEntryModel> _fallbackLedger = [
    WalletLedgerEntryModel(
      seq: '1',
      transactionId: 'TX-SEASON-REW-01',
      bucket: 'AVAILABLE',
      direction: 'CREDIT',
      amountV: 7800.0,
      purpose: 'SEASONAL_REWARD',
      occurredAt: DateTime.now().subtract(const Duration(days: 1)),
    ),
    WalletLedgerEntryModel(
      seq: '2',
      transactionId: 'TX-ESCROW-9102',
      bucket: 'HELD',
      direction: 'DEBIT',
      amountV: 50.0,
      purpose: 'HELD',
      occurredAt: DateTime.now().subtract(const Duration(hours: 3)),
    ),
    WalletLedgerEntryModel(
      seq: '3',
      transactionId: 'TX-PRIZE-8819',
      bucket: 'AVAILABLE',
      direction: 'CREDIT',
      amountV: 200.0,
      purpose: 'REWARD',
      occurredAt: DateTime.now().subtract(const Duration(days: 1)),
    ),
    WalletLedgerEntryModel(
      seq: '4',
      transactionId: 'TX-TOPUP-7721',
      bucket: 'AVAILABLE',
      direction: 'CREDIT',
      amountV: 1000.0,
      purpose: 'TOPUP',
      occurredAt: DateTime.now().subtract(const Duration(days: 2)),
    ),
    WalletLedgerEntryModel(
      seq: '5',
      transactionId: 'TX-REFUND-6612',
      bucket: 'AVAILABLE',
      direction: 'CREDIT',
      amountV: 50.0,
      purpose: 'REFUND',
      occurredAt: DateTime.now().subtract(const Duration(days: 3)),
    ),
  ];

  /// Initialize player wallet if not exists
  Future<bool> initializeWallet() async {
    try {
      final res = await _api.post(ApiConstants.wallet, data: {});
      return res.statusCode == 200 || res.statusCode == 201;
    } catch (e) {
      debugPrint('[WalletRepository] initializeWallet notice ($e)');
      return false;
    }
  }

  /// Fetch wallet balance from backend (read-only; never auto-mutates on read failure)
  Future<WalletBalanceModel> getWallet() async {
    try {
      final res = await _api.get(ApiConstants.wallet);
      if (res.statusCode == 200 && res.data is Map) {
        final body = res.data as Map;
        final rawData = body['data'];
        if (rawData is Map) {
          return WalletBalanceModel.fromJson(Map<String, dynamic>.from(rawData));
        }
      }
    } catch (e) {
      debugPrint('[WalletRepository] Failed to read wallet ($e)');
    }
    return isEffectiveDemoMode ? _fallbackWallet : _emptyLiveWallet;
  }

  /// Fetch ledger transaction entries
  Future<List<WalletLedgerEntryModel>> getLedgerHistory({String? cursor}) async {
    try {
      final res = await _api.get(
        ApiConstants.walletLedger,
        queryParameters: cursor != null ? {'cursor': cursor} : null,
      );
      if (res.statusCode == 200 && res.data is Map) {
        final body = res.data as Map;
        final rawData = body['data'];
        if (rawData is Map && rawData['entries'] is List) {
          final entries = rawData['entries'] as List;
          return entries.map((e) => WalletLedgerEntryModel.fromJson(Map<String, dynamic>.from(e as Map))).toList();
        }
      }
    } catch (e) {
      debugPrint('[WalletRepository] Failed to read ledger history ($e)');
    }
    return isEffectiveDemoMode ? _fallbackLedger : const [];
  }
}
