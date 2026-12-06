import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/esports_shimmer.dart';
import '../../../shared/widgets/profile_wallet_skeletons.dart';
import '../data/game_account_model.dart';
import '../data/game_account_repository.dart';

class GameAccountScreen extends StatefulWidget {
  const GameAccountScreen({super.key});

  @override
  State<GameAccountScreen> createState() => _GameAccountScreenState();
}

class _GameAccountScreenState extends State<GameAccountScreen> {
  bool _isLoading = true;
  final GameAccountRepository _accountRepo = GameAccountRepository();
  List<GameCatalogModel> _gamesCatalog = [];

  final List<Map<String, dynamic>> _accounts = [
    {
      'game': 'Liên Quân Mobile',
      'ign': 'BângGG',
      'uid': '2881928412',
      'server': 'Mặt Trời (Việt Nam)',
      'isPrimary': true,
      'isVerified': true,
    },
    {
      'game': 'Free Fire',
      'ign': 'SGP_Bang',
      'uid': '77291048',
      'server': 'Việt Nam',
      'isPrimary': false,
      'isVerified': true,
    },
  ];

  @override
  void initState() {
    super.initState();
    _loadAccounts();
    Future.delayed(const Duration(milliseconds: 500), () {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    });
  }

  Future<void> _loadAccounts() async {
    try {
      final results = await Future.wait([
        _accountRepo.getMyAccounts(),
        _accountRepo.getGames(),
      ]);
      final accounts = results[0] as List<GameAccountModel>;
      final games = results[1] as List<GameCatalogModel>;
      if (mounted) {
        setState(() {
          _gamesCatalog = games;
          if (accounts.isNotEmpty) {
            _accounts.clear();
            for (var i = 0; i < accounts.length; i++) {
              final a = accounts[i];
              final isLq = a.gameCode.toUpperCase().contains('AOV');
              _accounts.add({
                'id': a.id,
                'game': isLq ? 'Liên Quân Mobile' : 'Free Fire',
                'ign': a.ign,
                'uid': a.uid,
                'server': a.server == 'VN' ? 'Mặt Trời (Việt Nam)' : a.server,
                'isPrimary': i == 0,
                'isVerified': a.verificationState == 'VERIFIED',
              });
            }
          }
        });
      }
    } catch (_) {}
  }

  void _copyUid(String uid, String game) {
    Clipboard.setData(ClipboardData(text: uid));
    HapticFeedback.lightImpact();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('✓ Đã sao chép UID $game ($uid) vào bộ nhớ tạm!'),
        backgroundColor: EsportsColors.primaryCyan,
        duration: const Duration(milliseconds: 2000),
      ),
    );
  }

  void _showAddAccountModal() {
    final uidController = TextEditingController();
    final ignController = TextEditingController();
    String selectedGame = 'Liên Quân Mobile';
    bool isVerifying = false;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: EsportsColors.surfaceZ2,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (modalContext) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(
            left: 24,
            right: 24,
            top: 24,
            bottom: MediaQuery.of(modalContext).viewInsets.bottom + 24,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('LIÊN KẾT GAME ACCOUNT', style: EsportsTypography.titleLarge),
                  IconButton(
                    icon: const Icon(Icons.close, color: EsportsColors.textMuted),
                    onPressed: () => Navigator.pop(modalContext),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // Game Selector
              Text('Chọn tựa game:', style: EsportsTypography.caption),
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14),
                decoration: BoxDecoration(
                  color: EsportsColors.surfaceZ0,
                  borderRadius: EsportsSpacing.roundedMd,
                  border: Border.all(color: EsportsColors.border),
                ),
                child: DropdownButtonHideUnderline(
                  child: DropdownButton<String>(
                    value: selectedGame,
                    isExpanded: true,
                    dropdownColor: EsportsColors.surfaceZ1,
                    items: ['Liên Quân Mobile', 'Free Fire']
                        .map((g) => DropdownMenuItem(value: g, child: Text(g, style: EsportsTypography.bodyMedium)))
                        .toList(),
                    onChanged: (val) {
                      if (val != null) {
                        setModalState(() => selectedGame = val);
                      }
                    },
                  ),
                ),
              ),
              const SizedBox(height: 14),

              // UID Input
              Text('Nhập UID / OpenID trong game:', style: EsportsTypography.caption),
              const SizedBox(height: 6),
              TextField(
                controller: uidController,
                style: EsportsTypography.monoCode,
                decoration: InputDecoration(
                  hintText: 'Ví dụ: 2881928412',
                  filled: true,
                  fillColor: EsportsColors.surfaceZ0,
                  border: OutlineInputBorder(
                    borderRadius: EsportsSpacing.roundedMd,
                    borderSide: const BorderSide(color: EsportsColors.border),
                  ),
                ),
              ),
              const SizedBox(height: 14),

              // IGN Input
              Text('Tên nhân vật trong game (IGN):', style: EsportsTypography.caption),
              const SizedBox(height: 6),
              TextField(
                controller: ignController,
                style: EsportsTypography.bodyMedium,
                decoration: InputDecoration(
                  hintText: 'Ví dụ: SGP.Bang',
                  filled: true,
                  fillColor: EsportsColors.surfaceZ0,
                  border: OutlineInputBorder(
                    borderRadius: EsportsSpacing.roundedMd,
                    borderSide: const BorderSide(color: EsportsColors.border),
                  ),
                ),
              ),
              const SizedBox(height: 12),

              // Security notice
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.security, size: 16, color: EsportsColors.stateSuccess),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Hệ thống cam kết tuyệt đối không bao giờ yêu cầu mật khẩu game của bạn (theo System Spec v1.4).',
                      style: EsportsTypography.caption.copyWith(color: EsportsColors.textSecondary),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 20),

              // Submit Button with EsportsLoadingButton
              EsportsLoadingButton(
                label: 'XÁC NHẬN LIÊN KẾT',
                isLoading: isVerifying,
                backgroundColor: EsportsColors.primaryCyan,
                textColor: EsportsColors.surfaceZ0,
                width: double.infinity,
                onPressed: () async {
                  final uid = uidController.text.trim();
                  final ign = ignController.text.trim();

                  if (uid.isEmpty || ign.isEmpty) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Vui lòng nhập đầy đủ UID và IGN!'),
                        backgroundColor: EsportsColors.stateWarning,
                      ),
                    );
                    return;
                  }

                  HapticFeedback.heavyImpact();
                  setModalState(() => isVerifying = true);

                  final gameItem = _gamesCatalog.firstWhere(
                    (g) => g.name == selectedGame || (selectedGame.contains('Liên Quân') && g.code == 'AOV'),
                    orElse: () => _gamesCatalog.isNotEmpty
                        ? _gamesCatalog.first
                        : const GameCatalogModel(id: '11111111-0000-4000-8000-000000000001', code: 'AOV', name: 'Liên Quân Mobile', servers: []),
                  );

                  await _accountRepo.linkAccount(
                    gameId: gameItem.id,
                    server: 'VN',
                    uid: uid,
                    ign: ign,
                  );

                  if (!mounted) return;
                  if (modalContext.mounted) {
                    Navigator.pop(modalContext);
                    await _loadAccounts();
                    if (!mounted) return;
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('✓ Đã liên kết tài khoản $selectedGame ($ign) thành công!'),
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
    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        title: Text('GAME ACCOUNTS', style: EsportsTypography.titleLarge),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh, color: EsportsColors.textSecondary),
            onPressed: () async {
              HapticFeedback.selectionClick();
              setState(() => _isLoading = true);
              await Future.delayed(const Duration(milliseconds: 500));
              if (mounted) setState(() => _isLoading = false);
            },
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: EsportsSpacing.screenPadding,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Info Header Banner
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ1,
                borderRadius: EsportsSpacing.roundedLg,
                border: Border.all(color: EsportsColors.border),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: EsportsColors.primaryCyan.withValues(alpha: 0.12),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(Icons.verified_user, color: EsportsColors.primaryCyan, size: 24),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Định danh thi đấu chính thức', style: EsportsTypography.titleMedium),
                        const SizedBox(height: 2),
                        Text(
                          'Mỗi giải đấu sẽ snapshot UID và IGN tại thời điểm đăng ký để Operator giám sát.',
                          style: EsportsTypography.caption,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: EsportsSpacing.lg),

            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('TÀI KHOẢN ĐÃ LIÊN KẾT', style: EsportsTypography.titleMedium),
                Text('${_accounts.length} ACCOUNTS', style: EsportsTypography.caption),
              ],
            ),
            const SizedBox(height: EsportsSpacing.sm),

            // Accounts List with AnimatedSwitcher
            AnimatedSwitcher(
              duration: const Duration(milliseconds: 300),
              child: _isLoading
                  ? Column(
                      key: const ValueKey('game-account-skeletons'),
                      children: List.generate(2, (_) => const GameAccountCardSkeleton()),
                    )
                  : Column(
                      key: const ValueKey('game-account-data-list'),
                      children: _accounts.map((acc) {
                        final bool isPrimary = acc['isPrimary'] == true;
                        final bool isVerified = acc['isVerified'] == true;

                        return Container(
                          margin: const EdgeInsets.symmetric(vertical: 6),
                          padding: EsportsSpacing.cardPadding,
                          decoration: BoxDecoration(
                            color: EsportsColors.surfaceZ1,
                            borderRadius: EsportsSpacing.roundedLg,
                            border: Border.all(
                              color: isPrimary ? EsportsColors.primaryCyan : EsportsColors.border,
                              width: isPrimary ? 1.5 : 1,
                            ),
                            boxShadow: isPrimary
                                ? [
                                    BoxShadow(
                                      color: EsportsColors.primaryCyan.withValues(alpha: 0.1),
                                      blurRadius: 10,
                                      offset: const Offset(0, 2),
                                    ),
                                  ]
                                : null,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Row(
                                    children: [
                                      const Icon(Icons.sports_esports, size: 18, color: EsportsColors.primaryCyan),
                                      const SizedBox(width: 8),
                                      Text(acc['game'] as String, style: EsportsTypography.titleMedium),
                                    ],
                                  ),
                                  Row(
                                    children: [
                                      if (isVerified)
                                        const EsportsPulseGlow(
                                          glowColor: EsportsColors.stateSuccess,
                                          minOpacity: 0.1,
                                          maxOpacity: 0.6,
                                          child: EsportsBadge(
                                            label: 'ĐÃ XÁC THỰC',
                                            icon: Icons.verified,
                                            variant: EsportsBadgeVariant.ready,
                                          ),
                                        ),
                                      if (isPrimary) ...[
                                        const SizedBox(width: 6),
                                        const EsportsBadge(
                                          label: 'CHÍNH THỨC',
                                          icon: Icons.star,
                                          variant: EsportsBadgeVariant.provisional,
                                        ),
                                      ],
                                    ],
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),

                              // In Game Name
                              Row(
                                children: [
                                  Text('Tên nhân vật (IGN): ', style: EsportsTypography.caption),
                                  Text(
                                    acc['ign'] as String,
                                    style: EsportsTypography.bodyLarge.copyWith(fontWeight: FontWeight.w700),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),

                              // UID with Tap-to-Copy
                              InkWell(
                                onTap: () => _copyUid(acc['uid'] as String, acc['game'] as String),
                                borderRadius: BorderRadius.circular(4),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(vertical: 2),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text('UID: ', style: EsportsTypography.caption),
                                      Text(
                                        acc['uid'] as String,
                                        style: EsportsTypography.monoCode.copyWith(
                                          fontSize: 14,
                                          color: EsportsColors.primaryCyan,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                      const SizedBox(width: 6),
                                      const Icon(Icons.copy_rounded, size: 14, color: EsportsColors.primaryCyan),
                                    ],
                                  ),
                                ),
                              ),
                              const SizedBox(height: 6),

                              // Server
                              Row(
                                children: [
                                  Text('Máy chủ: ', style: EsportsTypography.caption),
                                  Text(
                                    acc['server'] as String,
                                    style: EsportsTypography.caption.copyWith(color: EsportsColors.textSecondary),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        );
                      }).toList(),
                    ),
            ),
            const SizedBox(height: EsportsSpacing.lg),

            // Add Account Button with Tap bounce
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () {
                  HapticFeedback.lightImpact();
                  _showAddAccountModal();
                },
                icon: const Icon(Icons.add, size: 20),
                label: const Text('LIÊN KẾT THÊM GAME ACCOUNT'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: EsportsColors.primaryCyan,
                  side: const BorderSide(color: EsportsColors.primaryCyan),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
              ),
            ),
            const SizedBox(height: EsportsSpacing.xxl),
          ],
        ),
      ),
    );
  }
}
