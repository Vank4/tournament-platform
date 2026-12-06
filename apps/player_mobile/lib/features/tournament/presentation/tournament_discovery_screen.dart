import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/esports_shimmer.dart';
import '../../../shared/widgets/tournament_card.dart';
import '../../../shared/widgets/tournament_skeletons.dart';
import '../../../shared/widgets/wallet_summary_chip.dart';
import '../../../app/runtime_mode.dart';
import '../data/tournament_repository.dart';
import '../../wallet/data/wallet_repository.dart';

/// Màn hình Khám Phá Giải Đấu (TOUR-001).
/// Chuẩn hóa thiết kế hiện đại, responsive đa kích thước màn hình theo v2.2.
class TournamentDiscoveryScreen extends StatefulWidget {
  const TournamentDiscoveryScreen({super.key});

  @override
  State<TournamentDiscoveryScreen> createState() => _TournamentDiscoveryScreenState();
}

class _TournamentDiscoveryScreenState extends State<TournamentDiscoveryScreen> {
  int _selectedGameIndex = 0;
  int _selectedStatusIndex = 0;
  bool _isLoading = true;
  final TextEditingController _searchController = TextEditingController();
  final TournamentRepository _tournamentRepo = TournamentRepository();
  final WalletRepository _walletRepo = WalletRepository();
  int _userAvailableV = isEffectiveDemoMode ? 1500 : 0;
  int _userHeldV = isEffectiveDemoMode ? 50 : 0;

  final List<String> _gameFilters = ['Tất cả game', 'Liên Quân 5v5', 'Free Fire Squad'];
  final List<String> _statusFilters = ['Tất cả trạng thái', 'Gom đội (Consolidation)', 'Mở đăng ký', 'Đang đấu'];

  final List<Map<String, dynamic>> _allTournaments = [
    {
      'id': '66666666-0000-4000-8000-000000000001',
      'title': 'LIÊN QUÂN CỘNG ĐỒNG - MÙA 1',
      'game': 'Liên Quân Mobile',
      'format': '5v5 • Single Elimination (16 Đội)',
      'prizePool': 800,
      'entryFee': 10,
      'currentEntries': 14,
      'maxEntries': 16,
      'status': EsportsBadgeVariant.warning,
      'statusLabel': 'CONSOLIDATION',
      'startsAt': 'Hôm nay 19:00',
      'isHero': true,
    },
    {
      'id': '66666666-0000-4000-8000-000000000002',
      'title': 'FREE FIRE SINH TỒN AO LÀNG S1',
      'game': 'Free Fire',
      'format': 'Battle Royale Squad (12 Squads)',
      'prizePool': 600,
      'entryFee': 15,
      'currentEntries': 12,
      'maxEntries': 12,
      'status': EsportsBadgeVariant.ready,
      'statusLabel': 'ĐỦ 12 ĐỘI READY',
      'startsAt': 'Hôm nay 21:00',
      'isHero': false,
    },
  ];

  @override
  void initState() {
    super.initState();
    _loadInitialData();
  }

  Future<void> _loadInitialData() async {
    try {
      final list = await _tournamentRepo.getTournaments();
      final wallet = await _walletRepo.getWallet();

      if (mounted) {
        setState(() {
          _userAvailableV = wallet.availableV.round();
          _userHeldV = wallet.heldV.round();

          if (list.isNotEmpty || !isEffectiveDemoMode) {
            _allTournaments.clear();
            for (var i = 0; i < list.length; i++) {
              final t = list[i];
              final isLq = t.gameCode.toUpperCase().contains('AOV') || t.game.toLowerCase().contains('quân');
              EsportsBadgeVariant badgeVariant;
              String statusLabel;
              if (t.phase == 'CONSOLIDATION' || t.status == 'OPEN') {
                badgeVariant = EsportsBadgeVariant.warning;
                statusLabel = 'CONSOLIDATION';
              } else if (t.status == 'ROSTER_LOCKED') {
                badgeVariant = EsportsBadgeVariant.ready;
                statusLabel = 'ĐỦ ${t.maxEntries} ĐỘI READY';
              } else if (t.status == 'IN_PROGRESS' || t.status == 'APPROVED') {
                badgeVariant = EsportsBadgeVariant.live;
                statusLabel = 'ĐANG ĐẤU';
              } else {
                badgeVariant = EsportsBadgeVariant.open;
                statusLabel = 'MỞ ĐĂNG KÝ';
              }

              _allTournaments.add({
                'id': t.id,
                'title': t.title,
                'game': isLq ? 'Liên Quân Mobile' : 'Free Fire',
                'format': t.format,
                'prizePool': t.prizePool,
                'entryFee': t.entryFee,
                'currentEntries': t.currentEntries,
                'maxEntries': t.maxEntries,
                'status': badgeVariant,
                'statusLabel': statusLabel,
                'startsAt': 'Hôm nay ${t.startsAt.hour.toString().padLeft(2, '0')}:${t.startsAt.minute.toString().padLeft(2, '0')}',
                'isHero': i == 0,
              });
            }
          }
          _isLoading = false;
        });
        return;
      }
    } catch (_) {}

    if (mounted) {
      setState(() => _isLoading = false);
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> get _filteredTournaments {
    return _allTournaments.where((tour) {
      // Lọc game
      if (_selectedGameIndex == 1 && tour['game'] != 'Liên Quân Mobile') return false;
      if (_selectedGameIndex == 2 && tour['game'] != 'Free Fire') return false;

      // Lọc trạng thái
      if (_selectedStatusIndex == 1 && tour['statusLabel'] != 'CONSOLIDATION') return false;
      if (_selectedStatusIndex == 2 && tour['statusLabel'] != 'MỞ ĐĂNG KÝ') return false;
      if (_selectedStatusIndex == 3 && tour['statusLabel'] != 'ĐỦ 8 ĐỘI READY') return false;

      // Lọc theo từ khóa tìm kiếm
      final query = _searchController.text.trim().toLowerCase();
      if (query.isNotEmpty) {
        final title = (tour['title'] as String).toLowerCase();
        final format = (tour['format'] as String).toLowerCase();
        return title.contains(query) || format.contains(query);
      }

      return true;
    }).toList();
  }

  void _onFilterChanged(VoidCallback update) {
    HapticFeedback.selectionClick();
    setState(update);
  }

  @override
  Widget build(BuildContext context) {
    final tournaments = _filteredTournaments;

    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        backgroundColor: EsportsColors.surfaceZ1,
        elevation: 0,
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [EsportsColors.primaryCyan, EsportsColors.secondaryViolet],
                ),
                borderRadius: EsportsSpacing.roundedSm,
              ),
              child: const Icon(Icons.sports_esports, color: Colors.black, size: 20),
            ),
            const SizedBox(width: 10),
            Text('ĐẤU TRƯỜNG ESPORTS', style: EsportsTypography.titleMedium.copyWith(fontWeight: FontWeight.w800)),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 16),
            child: WalletSummaryChip(
              availableV: _userAvailableV,
              heldV: _userHeldV,
              onTap: () {
                HapticFeedback.lightImpact();
                context.push('/wallet');
              },
            ),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: EsportsColors.primaryCyan,
        backgroundColor: EsportsColors.surfaceZ1,
        onRefresh: () async {
          await _loadInitialData();
        },
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EsportsSpacing.screenPadding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Search Input Row
              Container(
                decoration: BoxDecoration(
                  color: EsportsColors.surfaceZ1,
                  borderRadius: EsportsSpacing.roundedMd,
                  border: Border.all(color: EsportsColors.border),
                ),
                child: TextField(
                  controller: _searchController,
                  style: const TextStyle(color: Colors.white, fontSize: 14),
                  onChanged: (_) => setState(() {}),
                  decoration: InputDecoration(
                    hintText: 'Tìm kiếm giải đấu theo tên hoặc thể thức...',
                    hintStyle: const TextStyle(color: EsportsColors.textMuted, fontSize: 13),
                    prefixIcon: const Icon(Icons.search, color: EsportsColors.primaryCyan, size: 20),
                    suffixIcon: _searchController.text.isNotEmpty
                        ? IconButton(
                            icon: const Icon(Icons.clear, color: EsportsColors.textMuted, size: 18),
                            onPressed: () {
                              _searchController.clear();
                              setState(() {});
                            },
                          )
                        : null,
                    border: InputBorder.none,
                    contentPadding: const EdgeInsets.symmetric(vertical: 12, horizontal: 16),
                  ),
                ),
              ),
              const SizedBox(height: EsportsSpacing.md),

              // Game filter chip tabs
              _buildFilterChips(
                items: _gameFilters,
                selectedIndex: _selectedGameIndex,
                onSelect: (idx) => _onFilterChanged(() => _selectedGameIndex = idx),
                activeColor: EsportsColors.primaryCyan,
              ),
              const SizedBox(height: EsportsSpacing.sm),

              // Status filter pills
              _buildFilterChips(
                items: _statusFilters,
                selectedIndex: _selectedStatusIndex,
                onSelect: (idx) => _onFilterChanged(() => _selectedStatusIndex = idx),
                activeColor: EsportsColors.secondaryViolet,
              ),
              const SizedBox(height: EsportsSpacing.lg),

              // Tournament List Header
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'DANH SÁCH GIẢI ĐẤU (${_isLoading ? "..." : tournaments.length})',
                    style: EsportsTypography.titleSmall.copyWith(
                      color: EsportsColors.primaryCyan,
                      fontWeight: FontWeight.bold,
                      letterSpacing: 0.5,
                    ),
                  ),
                  Row(
                    children: [
                      Container(
                        width: 7,
                        height: 7,
                        decoration: const BoxDecoration(
                          shape: BoxShape.circle,
                          color: EsportsColors.stateSuccess,
                        ),
                      ),
                      const SizedBox(width: 5),
                      Text(
                        'Realtime Synced',
                        style: EsportsTypography.caption.copyWith(color: EsportsColors.textMuted),
                      ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: EsportsSpacing.sm),

              // Animated Switcher: Skeleton Shimmer vs Loaded Content
              AnimatedSwitcher(
                duration: const Duration(milliseconds: 350),
                switchInCurve: Curves.easeOut,
                switchOutCurve: Curves.easeIn,
                child: _isLoading
                    ? const TournamentDiscoverySkeletonList(key: ValueKey('tour-skeleton-list'))
                    : tournaments.isEmpty
                        ? Container(
                            key: const ValueKey('tour-empty-state'),
                            width: double.infinity,
                            padding: const EdgeInsets.all(32),
                            decoration: BoxDecoration(
                              color: EsportsColors.surfaceZ1,
                              borderRadius: EsportsSpacing.roundedLg,
                              border: Border.all(color: EsportsColors.border),
                            ),
                            child: Column(
                              children: [
                                const Icon(Icons.search_off, size: 48, color: EsportsColors.textMuted),
                                const SizedBox(height: 12),
                                Text('Không tìm thấy giải đấu phù hợp', style: EsportsTypography.titleMedium),
                                const SizedBox(height: 6),
                                Text(
                                  'Hãy thử điều chỉnh bộ lọc game hoặc từ khóa tìm kiếm.',
                                  style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary),
                                  textAlign: TextAlign.center,
                                ),
                                const SizedBox(height: 16),
                                OutlinedButton(
                                  onPressed: () {
                                    HapticFeedback.selectionClick();
                                    _searchController.clear();
                                    setState(() {
                                      _selectedGameIndex = 0;
                                      _selectedStatusIndex = 0;
                                    });
                                  },
                                  style: OutlinedButton.styleFrom(
                                    foregroundColor: EsportsColors.primaryCyan,
                                    side: const BorderSide(color: EsportsColors.primaryCyan),
                                  ),
                                  child: const Text('Đặt lại bộ lọc'),
                                ),
                              ],
                            ),
                          )
                        : Column(
                            key: const ValueKey('tour-data-list'),
                            children: [
                              for (final tour in tournaments)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 8),
                                  child: tour['isHero'] == true
                                      ? EsportsPulseGlow(
                                          glowColor: EsportsColors.primaryCyan,
                                          minOpacity: 0.15,
                                          maxOpacity: 0.5,
                                          duration: const Duration(milliseconds: 1800),
                                          child: TournamentCard(
                                            title: tour['title'] as String,
                                            gameName: tour['game'] as String,
                                            formatText: tour['format'] as String,
                                            prizePoolV: tour['prizePool'] as int,
                                            entryFeeV: tour['entryFee'] as int,
                                            currentEntries: tour['currentEntries'] as int,
                                            maxEntries: tour['maxEntries'] as int,
                                            statusVariant: tour['status'] as EsportsBadgeVariant,
                                            statusLabel: tour['statusLabel'] as String,
                                            startsAtText: tour['startsAt'] as String,
                                            onTap: () {
                                              HapticFeedback.lightImpact();
                                              context.push('/tournaments/${tour['id']}');
                                            },
                                          ),
                                        )
                                      : TournamentCard(
                                          title: tour['title'] as String,
                                          gameName: tour['game'] as String,
                                          formatText: tour['format'] as String,
                                          prizePoolV: tour['prizePool'] as int,
                                          entryFeeV: tour['entryFee'] as int,
                                          currentEntries: tour['currentEntries'] as int,
                                          maxEntries: tour['maxEntries'] as int,
                                          statusVariant: tour['status'] as EsportsBadgeVariant,
                                          statusLabel: tour['statusLabel'] as String,
                                          startsAtText: tour['startsAt'] as String,
                                          onTap: () {
                                            HapticFeedback.lightImpact();
                                            context.push('/tournaments/${tour['id']}');
                                          },
                                        ),
                                ),
                            ],
                          ),
              ),
              const SizedBox(height: EsportsSpacing.xxl),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFilterChips({
    required List<String> items,
    required int selectedIndex,
    required Function(int) onSelect,
    required Color activeColor,
  }) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      physics: const BouncingScrollPhysics(),
      child: Row(
        children: List.generate(items.length, (index) {
          final isSelected = selectedIndex == index;
          return Padding(
            padding: const EdgeInsets.only(right: 8),
            child: InkWell(
              onTap: () => onSelect(index),
              borderRadius: BorderRadius.circular(999),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                curve: Curves.easeOutCubic,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                decoration: BoxDecoration(
                  color: isSelected ? activeColor.withValues(alpha: 0.15) : EsportsColors.surfaceZ1,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(
                    color: isSelected ? activeColor : EsportsColors.border,
                    width: isSelected ? 1.5 : 1,
                  ),
                  boxShadow: isSelected
                      ? [
                          BoxShadow(
                            color: activeColor.withValues(alpha: 0.25),
                            blurRadius: 8,
                            spreadRadius: 1,
                          ),
                        ]
                      : null,
                ),
                child: Text(
                  items[index],
                  style: EsportsTypography.labelSmall.copyWith(
                    color: isSelected ? activeColor : EsportsColors.textSecondary,
                    fontWeight: isSelected ? FontWeight.w800 : FontWeight.w500,
                  ),
                ),
              ),
            ),
          );
        }),
      ),
    );
  }
}
