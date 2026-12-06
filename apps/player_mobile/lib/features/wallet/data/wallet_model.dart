/// Model representing the player's wallet balance
class WalletBalanceModel {
  final String id;
  final String currency;
  final String displaySymbol;
  final double availableV;
  final double heldV;
  final double pendingWithdrawV;

  const WalletBalanceModel({
    required this.id,
    required this.currency,
    required this.displaySymbol,
    required this.availableV,
    required this.heldV,
    required this.pendingWithdrawV,
  });

  double get totalV => availableV + heldV;

  factory WalletBalanceModel.fromJson(Map<String, dynamic> json) {
    return WalletBalanceModel(
      id: json['id'] as String? ?? '',
      currency: json['currency'] as String? ?? 'V',
      displaySymbol: json['display_symbol'] as String? ?? 'V',
      availableV: double.tryParse(json['available_v']?.toString() ?? '0') ?? 0.0,
      heldV: double.tryParse(json['held_v']?.toString() ?? '0') ?? 0.0,
      pendingWithdrawV: double.tryParse(json['pending_withdraw_v']?.toString() ?? '0') ?? 0.0,
    );
  }
}

/// Model representing a ledger transaction entry
class WalletLedgerEntryModel {
  final String seq;
  final String transactionId;
  final String bucket;
  final String direction; // 'CREDIT' or 'DEBIT'
  final double amountV;
  final String purpose;
  final DateTime occurredAt;

  const WalletLedgerEntryModel({
    required this.seq,
    required this.transactionId,
    required this.bucket,
    required this.direction,
    required this.amountV,
    required this.purpose,
    required this.occurredAt,
  });

  factory WalletLedgerEntryModel.fromJson(Map<String, dynamic> json) {
    return WalletLedgerEntryModel(
      seq: json['seq'] as String? ?? '',
      transactionId: json['transaction_id'] as String? ?? '',
      bucket: json['bucket'] as String? ?? 'AVAILABLE',
      direction: json['direction'] as String? ?? 'CREDIT',
      amountV: double.tryParse(json['amount_v']?.toString() ?? '0') ?? 0.0,
      purpose: json['purpose'] as String? ?? 'TOP_UP',
      occurredAt: json['occurred_at'] != null
          ? DateTime.tryParse(json['occurred_at'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}
