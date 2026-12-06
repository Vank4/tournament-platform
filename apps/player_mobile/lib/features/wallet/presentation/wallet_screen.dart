import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/esports_shimmer.dart';
import '../../../shared/widgets/profile_wallet_skeletons.dart';
import '../../../shared/widgets/competition_restriction_banner.dart';

import '../../../app/runtime_mode.dart';
import '../data/wallet_repository.dart';

class WalletScreen extends StatefulWidget {
  const WalletScreen({super.key});

  @override
  State<WalletScreen> createState() => _WalletScreenState();
}

class _WalletScreenState extends State<WalletScreen> with SingleTickerProviderStateMixin {
  final WalletRepository _walletRepo = WalletRepository();
  int _availableV = isEffectiveDemoMode ? 1500 : 0;
  int _heldV = isEffectiveDemoMode ? 50 : 0;
  bool _isLoading = true;
  bool _isToppingUp = false;
  int _selectedFilterIndex = 0; // 0: Tất cả, 1: HELD, 2: REWARD, 3: TOPUP, 4: REFUND, 5: PENALTY
  bool _hasUnpaidPenalty = false;
  final int _unpaidPenaltyV = 40;
  bool _isPenaltyAppealed = false;

  late AnimationController _counterController;
  late Animation<double> _balanceAnimation;
  int _displayedBalance = 0;

  final List<String> _filters = ['Tất cả', 'Tạm giữ (Held)', 'Thưởng (Reward)', 'Thưởng mùa (Season)', 'Nạp Sandbox', 'Hoàn tiền', 'Phạt vi phạm'];

  final List<Map<String, dynamic>> _allTransactions = [
    {
      'title': 'Thưởng cuối mùa 20% Net Platform (Á Quân Mùa 1)',
      'amount': 7800,
      'date': 'Hôm qua 23:00',
      'status': 'SEASONAL_REWARD',
      'isHeld': false,
      'code': '#TX-SEASON-REW-01',
      'taxWithheld': 'Đã khấu trừ 10% PIT (Thuế TNCN theo Luật 109/2025/QH15)',
    },
    {
      'title': 'Tạm giữ phí tham gia giải Liên Quân S1',
      'amount': -50,
      'date': 'Hôm nay 17:20',
      'status': 'HELD',
      'isHeld': true,
      'code': '#TX-ESCROW-9102',
    },
    {
      'title': 'Thưởng giải Liên Quân Solo 1v1',
      'amount': 200,
      'date': 'Hôm qua 21:45',
      'status': 'REWARD',
      'isHeld': false,
      'code': '#TX-PRIZE-8819',
    },
    {
      'title': 'Nạp Sandbox V (Test Token)',
      'amount': 1000,
      'date': '09/10/2026',
      'status': 'TOPUP',
      'isHeld': false,
      'code': '#TX-TOPUP-7721',
    },
    {
      'title': 'Hoàn trả phí giải hủy thiếu đội',
      'amount': 50,
      'date': '08/10/2026',
      'status': 'REFUND',
      'isHeld': false,
      'code': '#TX-REFUND-6612',
    },
  ];

  @override
  void initState() {
    super.initState();
    _counterController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    );

    _balanceAnimation = Tween<double>(begin: 0, end: _availableV.toDouble()).animate(
      CurvedAnimation(parent: _counterController, curve: Curves.easeOutCubic),
    )..addListener(() {
        setState(() {
          _displayedBalance = _balanceAnimation.value.round();
        });
      });

    Future.delayed(const Duration(milliseconds: 550), () {
      if (mounted) {
        setState(() => _isLoading = false);
        _counterController.forward();
      }
    });

    _loadWalletData();
  }

  Future<void> _loadWalletData() async {
    try {
      final balance = await _walletRepo.getWallet();
      final ledger = await _walletRepo.getLedgerHistory();
      if (mounted) {
        setState(() {
          _availableV = balance.availableV.round();
          _heldV = balance.heldV.round();
          if (ledger.isNotEmpty || !isEffectiveDemoMode) {
            _allTransactions.clear();
            for (final entry in ledger) {
              final isHeld = entry.bucket == 'HELD';
              final isPenalty = entry.purpose.toUpperCase().contains('PENALTY') || entry.purpose.toUpperCase().contains('FORFEIT');
              final isDebit = entry.direction == 'DEBIT';
              final amt = isDebit ? -entry.amountV.round() : entry.amountV.round();
              _allTransactions.add({
                'title': _translatePurpose(entry.purpose),
                'amount': amt,
                'date': _formatDate(entry.occurredAt),
                'status': entry.purpose,
                'isHeld': isHeld,
                'isPenalty': isPenalty,
                'code': '#TX-${entry.transactionId.length > 8 ? entry.transactionId.substring(0, 8).toUpperCase() : entry.transactionId.toUpperCase()}',
              });
            }
          }
        });
        _balanceAnimation = Tween<double>(begin: 0, end: _availableV.toDouble()).animate(
          CurvedAnimation(parent: _counterController, curve: Curves.easeOutCubic),
        );
      }
    } catch (_) {}
  }

  String _translatePurpose(String purpose) {
    switch (purpose.toUpperCase()) {
      case 'SANDBOX_TOP_UP':
      case 'TOP_UP':
        return 'Nạp Sandbox V (Test Token)';
      case 'HOLD_ENTRY_FEE':
      case 'ESCROW_HOLD':
        return 'Tạm giữ phí ký quỹ giải đấu';
      case 'REFUND_ENTRY_FEE':
      case 'REFUND':
        return 'Hoàn trả tiền ký quỹ giải';
      case 'PAYOUT_PRIZE':
      case 'REWARD':
        return 'Thưởng giải Liên Quân Solo 1v1';
      case 'SEASONAL_REWARD':
        return 'Thưởng xếp hạng cuối mùa';
      case 'PENALTY_DUE':
      case 'PENALTY':
        return 'Nghĩa vụ phạt vi phạm no-show';
      case 'FORFEIT':
        return 'Tịch thu tiền cọc do vắng mặt';
      default:
        return purpose.replaceAll('_', ' ');
    }
  }

  String _formatDate(DateTime dt) {
    final now = DateTime.now();
    if (dt.year == now.year && dt.month == now.month && dt.day == now.day) {
      return 'Hôm nay ${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')}';
    }
    return '${dt.day.toString().padLeft(2, '0')}/${dt.month.toString().padLeft(2, '0')}/${dt.year}';
  }

  @override
  void dispose() {
    _counterController.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> get _filteredTransactions {
    return _allTransactions.where((tx) {
      if (_selectedFilterIndex == 1) return tx['status'] == 'HELD';
      if (_selectedFilterIndex == 2) return tx['status'] == 'REWARD';
      if (_selectedFilterIndex == 3) return tx['status'] == 'SEASONAL_REWARD';
      if (_selectedFilterIndex == 4) return tx['status'] == 'TOPUP';
      if (_selectedFilterIndex == 5) return tx['status'] == 'REFUND';
      if (_selectedFilterIndex == 6) return tx['isPenalty'] == true || tx['status'] == 'PENALTY_PAID';
      return true;
    }).toList();
  }

  Future<void> _handlePayPenalty() async {
    HapticFeedback.heavyImpact();
    if (_availableV < _unpaidPenaltyV) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Số dư khả dụng không đủ để thanh toán tiền phạt! Vui lòng nạp thêm.'),
          backgroundColor: EsportsColors.stateDanger,
        ),
      );
      return;
    }

    final oldVal = _availableV;
    final newVal = _availableV - _unpaidPenaltyV;

    setState(() {
      _availableV = newVal;
      _hasUnpaidPenalty = false;
      _allTransactions.insert(0, {
        'title': 'Thanh toán nghĩa vụ phạt No-show (Liên Quân S1)',
        'amount': -_unpaidPenaltyV,
        'date': 'Vừa xong',
        'status': 'PENALTY_PAID',
        'isHeld': false,
        'isPenalty': true,
        'code': '#TX-PENALTY-${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}',
      });
    });

    _balanceAnimation = Tween<double>(begin: oldVal.toDouble(), end: newVal.toDouble()).animate(
      CurvedAnimation(parent: _counterController, curve: Curves.easeOutCubic),
    );
    _counterController.forward(from: 0);

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('✓ Đã thanh toán 40 V nghĩa vụ phạt. Hạn chế thi đấu đã được gỡ bỏ!'),
        backgroundColor: EsportsColors.stateSuccess,
      ),
    );
  }

  void _handleAppealPenalty() {
    HapticFeedback.lightImpact();
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: EsportsColors.surfaceZ2,
        title: Text('KHÁNG CÁO PHẠT NO-SHOW', style: EsportsTypography.titleMedium),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Gửi đơn khiếu nại tới Ban Trọng tài L2 nếu bạn gặp sự cố khách quan được miễn trừ theo Điều lệ v2.5 §9.4:',
              style: EsportsTypography.caption.copyWith(color: EsportsColors.textSecondary),
            ),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ1,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: EsportsColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('• Sự cố y tế khẩn cấp có xác nhận', style: EsportsTypography.caption),
                  const SizedBox(height: 4),
                  Text('• Sự cố cáp viễn thông diện rộng', style: EsportsTypography.caption),
                  const SizedBox(height: 4),
                  Text('• Lỗi xác thực máy chủ game nhà phát hành', style: EsportsTypography.caption),
                ],
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('ĐÓNG'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: EsportsColors.goldWinner),
            onPressed: () {
              Navigator.pop(ctx);
              setState(() => _isPenaltyAppealed = true);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('✓ Đã gửi đơn kháng cáo lên Ban Trọng tài L2 thẩm tra.'),
                  backgroundColor: EsportsColors.primaryCyan,
                ),
              );
            },
            child: const Text('GỬI KHÁNG CÁO'),
          ),
        ],
      ),
    );
  }

  Future<void> _topUpSandbox() async {
    HapticFeedback.mediumImpact();
    setState(() => _isToppingUp = true);

    await Future.delayed(const Duration(milliseconds: 800));
    if (!mounted) return;

    final oldVal = _availableV;
    final newVal = _availableV + 500;

    setState(() {
      _isToppingUp = false;
      _availableV = newVal;
      _allTransactions.insert(0, {
        'title': 'Nạp thêm +500 Sandbox V',
        'amount': 500,
        'date': 'Vừa xong',
        'status': 'TOPUP',
        'isHeld': false,
        'code': '#TX-TOPUP-${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}',
      });
    });

    _balanceAnimation = Tween<double>(begin: oldVal.toDouble(), end: newVal.toDouble()).animate(
      CurvedAnimation(parent: _counterController, curve: Curves.easeOutCubic),
    );
    _counterController.forward(from: 0);

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('✓ Đã nạp thành công +500 V vào Ví Sandbox!'),
        backgroundColor: EsportsColors.stateSuccess,
      ),
    );
  }

  void _showWithdrawModal() {
    HapticFeedback.lightImpact();
    bool isProcessingWithdraw = false;
    final withdrawController = TextEditingController(text: '100');

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: EsportsColors.surfaceZ2,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (modalCtx, setModalState) => Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 20,
            bottom: MediaQuery.of(modalCtx).viewInsets.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('RÚT TIỀN TỪ VÍ V', style: EsportsTypography.titleLarge),
                  IconButton(
                    icon: const Icon(Icons.close, color: EsportsColors.textMuted),
                    onPressed: () => Navigator.pop(modalCtx),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: EsportsColors.surfaceZ1,
                  borderRadius: EsportsSpacing.roundedMd,
                  border: Border.all(color: EsportsColors.border),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Số dư khả dụng để rút:', style: EsportsTypography.caption),
                    Text(
                      '$_availableV V',
                      style: EsportsTypography.monoCode.copyWith(
                        color: EsportsColors.goldWinner,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Text('Nhập số V muốn rút (Tối thiểu 50 V):', style: EsportsTypography.caption),
              const SizedBox(height: 6),
              TextField(
                controller: withdrawController,
                keyboardType: TextInputType.number,
                style: EsportsTypography.monoCode.copyWith(color: Colors.white, fontSize: 16),
                decoration: InputDecoration(
                  hintText: 'Nhập số V...',
                  filled: true,
                  fillColor: EsportsColors.surfaceZ1,
                  suffixText: 'V',
                  border: OutlineInputBorder(
                    borderRadius: EsportsSpacing.roundedMd,
                    borderSide: const BorderSide(color: EsportsColors.border),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Text(
                '• Tỷ lệ quy đổi: 1 V = 1.000 VNĐ (Không mất phí rút).\n'
                '• Tiền sẽ được chuyển khoản qua ngân hàng liên kết trong 5-15 phút.',
                style: EsportsTypography.caption.copyWith(color: EsportsColors.textSecondary),
              ),
              const SizedBox(height: 16),
              EsportsLoadingButton(
                label: 'XÁC NHẬN YÊU CẦU RÚT TIỀN',
                isLoading: isProcessingWithdraw,
                backgroundColor: EsportsColors.primaryCyan,
                textColor: EsportsColors.surfaceZ0,
                width: double.infinity,
                onPressed: () async {
                  HapticFeedback.heavyImpact();
                  final amount = int.tryParse(withdrawController.text.trim()) ?? 0;
                  if (amount < 50) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Số V rút tối thiểu là 50 V!'),
                        backgroundColor: EsportsColors.stateWarning,
                      ),
                    );
                    return;
                  }
                  if (amount > _availableV) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Số dư khả dụng không đủ để rút!'),
                        backgroundColor: EsportsColors.stateDanger,
                      ),
                    );
                    return;
                  }

                  setModalState(() => isProcessingWithdraw = true);
                  await Future.delayed(const Duration(milliseconds: 900));
                  if (!mounted) return;
                  if (modalCtx.mounted) {
                    Navigator.pop(modalCtx);
                    setState(() {
                      _availableV -= amount;
                      _allTransactions.insert(0, {
                        'title': 'Yêu cầu rút $amount V về tài khoản',
                        'amount': -amount,
                        'date': 'Vừa xong',
                        'status': 'WITHDRAW',
                        'isHeld': false,
                        'code': '#TX-WDR-${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}',
                      });
                    });
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('✓ Đã tạo lệnh rút $amount V thành công!'),
                        backgroundColor: EsportsColors.stateSuccess,
                      ),
                    );
                  }
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final transactions = _filteredTransactions;

    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        title: Text('VÍ TOURNAMENT', style: EsportsTypography.titleLarge),
        actions: [
          IconButton(
            icon: const Icon(Icons.info_outline, color: EsportsColors.primaryCyan),
            onPressed: () {
              HapticFeedback.lightImpact();
              _showLedgerInfoModal();
            },
          ),
        ],
      ),
      body: RefreshIndicator(
        color: EsportsColors.primaryCyan,
        backgroundColor: EsportsColors.surfaceZ1,
        onRefresh: () async {
          HapticFeedback.selectionClick();
          setState(() => _isLoading = true);
          await Future.delayed(const Duration(milliseconds: 600));
          if (mounted) {
            setState(() => _isLoading = false);
            _counterController.forward(from: 0);
          }
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EsportsSpacing.screenPadding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Dual Balance Card with AnimatedSwitcher
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 300),
                child: _isLoading
                    ? const WalletBalanceSkeleton(key: ValueKey('wallet-balance-skeleton'))
                    : _buildBalanceCard(),
              ),

              // Competition Restriction Banner (Spec v2.5 §16.3 & §9.4)
              if (!_isLoading && _hasUnpaidPenalty) ...[
                const SizedBox(height: EsportsSpacing.md),
                CompetitionRestrictionBanner(
                  reason: 'VI PHẠM NO-SHOW (VẮNG MẶT TẠI GIẢI ĐẤU)',
                  tournamentTitle: 'Liên Quân S1 • Vòng Tứ Kết QF-04',
                  remainingPenaltyV: _unpaidPenaltyV,
                  totalLiabilityV: 50,
                  forfeitedFeeV: 10,
                  additionalPenaltyV: 40,
                  deadlineStr: _isPenaltyAppealed ? 'ĐÃ GỬI KHÁNG CÁO (CHỜ TRỌNG TÀI L2)' : 'Hạn chót: 23:59 hôm nay',
                  onPay: _handlePayPenalty,
                  onAppeal: _isPenaltyAppealed ? null : _handleAppealPenalty,
                ),
              ],
              const SizedBox(height: EsportsSpacing.lg),

              // Action Buttons: Nạp & Rút
              Row(
                children: [
                  Expanded(
                    child: EsportsLoadingButton(
                      label: 'NẠP TEST V',
                      icon: Icons.add_circle_outline,
                      isLoading: _isToppingUp,
                      backgroundColor: EsportsColors.primaryCyan,
                      textColor: EsportsColors.surfaceZ0,
                      onPressed: _topUpSandbox,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _showWithdrawModal,
                      icon: const Icon(Icons.arrow_circle_up, size: 20),
                      label: const Text('RÚT TIỀN'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: EsportsColors.primaryCyan,
                        side: const BorderSide(color: EsportsColors.primaryCyan),
                        padding: const EdgeInsets.symmetric(vertical: 14),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: EsportsSpacing.xl),

              // Transaction Filter Pills
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                physics: const BouncingScrollPhysics(),
                child: Row(
                  children: List.generate(_filters.length, (index) {
                    final isSelected = _selectedFilterIndex == index;
                    return Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: InkWell(
                        onTap: () {
                          HapticFeedback.selectionClick();
                          setState(() => _selectedFilterIndex = index);
                        },
                        borderRadius: BorderRadius.circular(999),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 150),
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                          decoration: BoxDecoration(
                            color: isSelected
                                ? EsportsColors.primaryCyan.withValues(alpha: 0.15)
                                : EsportsColors.surfaceZ1,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: isSelected ? EsportsColors.primaryCyan : EsportsColors.border,
                              width: isSelected ? 1.5 : 1,
                            ),
                          ),
                          child: Text(
                            _filters[index],
                            style: EsportsTypography.labelSmall.copyWith(
                              color: isSelected ? EsportsColors.primaryCyan : EsportsColors.textSecondary,
                              fontWeight: isSelected ? FontWeight.w800 : FontWeight.w500,
                            ),
                          ),
                        ),
                      ),
                    );
                  }),
                ),
              ),
              const SizedBox(height: EsportsSpacing.md),

              // Transaction History Header
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('LỊCH SỬ SỔ CÁI (DOUBLE-ENTRY)', style: EsportsTypography.titleMedium),
                  Text('${transactions.length} GIAO DỊCH', style: EsportsTypography.caption),
                ],
              ),
              const SizedBox(height: EsportsSpacing.sm),

              // Transactions List with AnimatedSwitcher
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 300),
                child: _isLoading
                    ? Column(
                        key: const ValueKey('wallet-tx-skeleton-list'),
                        children: List.generate(4, (_) => const WalletTransactionSkeleton()),
                      )
                    : Column(
                        key: const ValueKey('wallet-tx-data-list'),
                        children: transactions.map((tx) {
                          final bool isPositive = (tx['amount'] as int) > 0;
                          final bool isHeld = tx['isHeld'] == true;

                          return Container(
                            margin: const EdgeInsets.symmetric(vertical: 6),
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: EsportsColors.surfaceZ1,
                              borderRadius: EsportsSpacing.roundedMd,
                              border: Border.all(
                                color: isHeld
                                    ? EsportsColors.stateWarning.withValues(alpha: 0.4)
                                    : EsportsColors.border,
                              ),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(8),
                                  decoration: BoxDecoration(
                                    color: tx['status'] == 'SEASONAL_REWARD'
                                        ? EsportsColors.rank1Gold.withValues(alpha: 0.15)
                                        : (tx['isPenalty'] == true
                                            ? EsportsColors.stateDanger.withValues(alpha: 0.15)
                                            : (isPositive
                                                ? EsportsColors.stateSuccess.withValues(alpha: 0.12)
                                                : (isHeld
                                                    ? EsportsColors.stateWarning.withValues(alpha: 0.15)
                                                    : EsportsColors.stateDanger.withValues(alpha: 0.12)))),
                                    shape: BoxShape.circle,
                                  ),
                                  child: Icon(
                                    tx['status'] == 'SEASONAL_REWARD'
                                        ? Icons.military_tech_rounded
                                        : (tx['isPenalty'] == true
                                            ? Icons.gavel_rounded
                                            : (isPositive
                                                ? Icons.arrow_downward
                                                : (isHeld ? Icons.lock_clock : Icons.arrow_upward))),
                                    size: 16,
                                    color: tx['status'] == 'SEASONAL_REWARD'
                                        ? EsportsColors.rank1Gold
                                        : (tx['isPenalty'] == true
                                            ? EsportsColors.stateDanger
                                            : (isPositive
                                                ? EsportsColors.stateSuccess
                                                : (isHeld ? EsportsColors.stateWarning : EsportsColors.stateDanger))),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        tx['title'] as String,
                                        style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textPrimary),
                                      ),
                                      const SizedBox(height: 2),
                                      Row(
                                        children: [
                                          Text(tx['date'] as String, style: EsportsTypography.caption),
                                          const SizedBox(width: 8),
                                          Text(
                                            tx['code'] ?? '',
                                            style: EsportsTypography.caption.copyWith(color: EsportsColors.textMuted, fontSize: 10),
                                          ),
                                        ],
                                      ),
                                      if (tx['taxWithheld'] != null)
                                        Padding(
                                          padding: const EdgeInsets.only(top: 2),
                                          child: Text(
                                            tx['taxWithheld'] as String,
                                            style: EsportsTypography.labelSmall.copyWith(
                                              color: EsportsColors.accentPrimary,
                                              fontSize: 10,
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                                Text(
                                  '${isPositive ? '+' : ''}${tx['amount']} V',
                                  style: EsportsTypography.monoCode.copyWith(
                                    color: tx['status'] == 'SEASONAL_REWARD'
                                        ? EsportsColors.rank1Gold
                                        : (isPositive
                                            ? EsportsColors.stateSuccess
                                            : (isHeld ? EsportsColors.stateWarning : EsportsColors.stateDanger)),
                                    fontSize: 16,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          );
                        }).toList(),
                      ),
              ),

              const SizedBox(height: EsportsSpacing.xxl),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildBalanceCard() {
    return Container(
      key: const ValueKey('wallet-balance-card'),
      width: double.infinity,
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: [
            EsportsColors.surfaceZ2,
            EsportsColors.surfaceZ1,
          ],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: EsportsColors.borderActive.withValues(alpha: 0.4), width: 1.5),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.4),
            blurRadius: 16,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('TỔNG SỐ DƯ TÀI KHOẢN', style: EsportsTypography.caption.copyWith(letterSpacing: 1.2)),
              const EsportsPulseGlow(
                glowColor: EsportsColors.primaryCyan,
                minOpacity: 0.1,
                maxOpacity: 0.5,
                child: EsportsBadge(
                  label: 'SANDBOX V',
                  icon: Icons.shield,
                  variant: EsportsBadgeVariant.provisional,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Main Available Balance with Counter Animation
          Text(
            '$_displayedBalance V',
            style: EsportsTypography.displayLarge.copyWith(
              color: EsportsColors.goldWinner,
              fontWeight: FontWeight.w900,
            ),
          ),
          Text(
            'Tương đương: ~${_displayedBalance * 1000} VNĐ (1 V = 1.000 VNĐ)',
            style: EsportsTypography.caption,
          ),
          const SizedBox(height: 16),
          const Divider(height: 1, color: EsportsColors.border),
          const SizedBox(height: 14),

          // Sub Balances: Held & Pending
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('ĐANG TẠM GIỮ (HELD)', style: EsportsTypography.caption),
                    const SizedBox(height: 2),
                    Text(
                      '$_heldV V',
                      style: EsportsTypography.monoCode.copyWith(
                        color: EsportsColors.stateWarning,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
              Container(width: 1, height: 28, color: EsportsColors.border),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('CHỜ RÚT TIỀN', style: EsportsTypography.caption),
                    const SizedBox(height: 2),
                    Text(
                      '0 V',
                      style: EsportsTypography.monoCode.copyWith(
                        color: EsportsColors.textSecondary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  void _showLedgerInfoModal() {
    showModalBottomSheet(
      context: context,
      backgroundColor: EsportsColors.surfaceZ2,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) {
        return Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('CƠ CHẾ VÍ & SỔ CÁI BẤT BIẾN', style: EsportsTypography.titleLarge),
              const SizedBox(height: 12),
              Text(
                '• Khả dụng (Available): Số V bạn có thể dùng để đăng ký giải đấu mới.\n\n'
                '• Đang giữ (Held): Phí tham gia đang được giữ để cam kết slot thi đấu. Nếu giải bị hủy hoặc đội không đủ điều kiện, số V này sẽ tự động giải phóng về ví khả dụng.\n\n'
                '• Sổ cái kép: Toàn bộ giao dịch đều được ghi nhận bất biến theo nguyên tắc double-entry ledger của Backend Spec v1.4.',
                style: EsportsTypography.bodyMedium,
              ),
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('ĐÃ HIỂU'),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
