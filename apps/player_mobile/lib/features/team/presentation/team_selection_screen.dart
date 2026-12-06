import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/esports_shimmer.dart';
import '../../../shared/widgets/tournament_skeletons.dart';
import '../../../shared/widgets/competition_restriction_banner.dart';

/// Màn hình Chọn Đội hoặc Tạo Đội mới trong Queue (TEAM-003 & TEAM-005).
/// Triển khai hiển thị Slot đội dạng Dots và minh bạch Ký quỹ Escrow Ví V theo SKILL.md.
class TeamSelectionScreen extends StatefulWidget {
  final String tournamentId;
  final bool isUserRestricted;

  const TeamSelectionScreen({
    super.key,
    required this.tournamentId,
    this.isUserRestricted = false,
  });

  @override
  State<TeamSelectionScreen> createState() => _TeamSelectionScreenState();
}

class _TeamSelectionScreenState extends State<TeamSelectionScreen> {
  final TextEditingController _searchController = TextEditingController();
  bool _isLoading = true;

  final List<Map<String, dynamic>> _teams = [
    {
      'id': 'team-01',
      'name': 'Saigon Flash Academy',
      'tag': 'SFA',
      'captain': 'Trần Thế Vinh',
      'currentMembers': 4,
      'maxMembers': 5,
      'isProtected': false,
      'isReady': false,
      'members': ['Trần Thế Vinh (C)', 'Phạm Hoàng Long', 'Đặng Tuấn Anh', 'Lê Quốc Bảo'],
    },
    {
      'id': 'team-02',
      'name': 'V Gaming Youth',
      'tag': 'VGY',
      'captain': 'Lê Hoàng Nam',
      'currentMembers': 5,
      'maxMembers': 5,
      'isProtected': false,
      'isReady': true,
      'members': ['Lê Hoàng Nam (C)', 'Nguyễn Hải Đăng', 'Vũ Đức Minh', 'Bùi Gia Huy', 'Trịnh Văn Sơn'],
    },
    {
      'id': 'team-03',
      'name': 'Dragon Slayer Club',
      'tag': 'DSC',
      'captain': 'Nguyễn Văn Đạt',
      'currentMembers': 3,
      'maxMembers': 5,
      'isProtected': true,
      'isReady': false,
      'members': ['Nguyễn Văn Đạt (C)', 'Cao Xuân Thắng', 'Dương Minh Khang'],
    },
    {
      'id': 'team-04',
      'name': 'Bacon Time VN',
      'tag': 'BTM',
      'captain': 'Phạm Quốc Bảo',
      'currentMembers': 2,
      'maxMembers': 5,
      'isProtected': false,
      'isReady': false,
      'members': ['Phạm Quốc Bảo (C)', 'Hà Anh Tuấn'],
    },
  ];

  @override
  void initState() {
    super.initState();
    Future.delayed(const Duration(milliseconds: 600), () {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<Map<String, dynamic>> get _filteredTeams {
    final query = _searchController.text.trim().toLowerCase();
    if (query.isEmpty) return _teams;
    return _teams.where((team) {
      final name = (team['name'] as String).toLowerCase();
      final tag = (team['tag'] as String).toLowerCase();
      final captain = (team['captain'] as String).toLowerCase();
      return name.contains(query) || tag.contains(query) || captain.contains(query);
    }).toList();
  }

  void _handleJoinTeam(Map<String, dynamic> team) {
    HapticFeedback.lightImpact();
    if (widget.isUserRestricted) {
      HapticFeedback.heavyImpact();
      ScaffoldMessenger.of(context).clearSnackBars();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Tài khoản đang bị hạn chế thi đấu do chưa nộp phạt no-show. Không thể vào đội!'),
          backgroundColor: EsportsColors.stateDanger,
        ),
      );
      return;
    }

    if (team['currentMembers'] >= team['maxMembers']) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Đội này đã đủ thành viên (TEAM_FULL)! Vui lòng chọn đội khác.'),
          backgroundColor: EsportsColors.stateDanger,
        ),
      );
      return;
    }

    if (team['isProtected'] == true) {
      _showPasswordModal(team);
    } else {
      _showEscrowConfirmModal(team['id'], team['name']);
    }
  }

  void _showPasswordModal(Map<String, dynamic> team) {
    final passwordController = TextEditingController();
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: EsportsColors.surfaceZ2,
        shape: RoundedRectangleBorder(
          borderRadius: EsportsSpacing.roundedLg,
          side: const BorderSide(color: EsportsColors.border),
        ),
        title: Row(
          children: [
            const Icon(Icons.lock, color: EsportsColors.stateWarning, size: 20),
            const SizedBox(width: 8),
            Text('ĐỘI CÓ MẬT KHẨU', style: EsportsTypography.titleSmall),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Nhập mật khẩu do Đội trưởng ${team['name']} cung cấp:',
              style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: passwordController,
              obscureText: true,
              style: const TextStyle(color: Colors.white),
              decoration: const InputDecoration(
                hintText: 'Nhập mật khẩu gia nhập...',
                filled: true,
                fillColor: EsportsColors.surfaceZ1,
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('HỦY', style: TextStyle(color: EsportsColors.textMuted)),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.pop(context);
              _showEscrowConfirmModal(team['id'], team['name']);
            },
            style: ElevatedButton.styleFrom(
              backgroundColor: EsportsColors.primaryCyan,
              foregroundColor: EsportsColors.surfaceZ0,
            ),
            child: const Text('XÁC NHẬN MẬT KHẨU', style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  void _showEscrowConfirmModal(String teamId, String teamName) {
    bool isHoldingEscrow = false;

    showModalBottomSheet(
      context: context,
      backgroundColor: EsportsColors.surfaceZ2,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (modalContext) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.account_balance_wallet, color: EsportsColors.rank1Gold, size: 24),
                  const SizedBox(width: 10),
                  Text('XÁC NHẬN KÝ QUỸ THAM GIA', style: EsportsTypography.titleMedium),
                ],
              ),
              const SizedBox(height: 14),

              // Escrow breakdown card
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: EsportsColors.surfaceZ1,
                  borderRadius: EsportsSpacing.roundedMd,
                  border: Border.all(color: EsportsColors.border),
                ),
                child: Column(
                  children: [
                    _buildEscrowRow('Đội gia nhập:', teamName, isBold: true),
                    const Divider(color: EsportsColors.border, height: 16),
                    _buildEscrowRow('Số dư khả dụng:', '1,500 V', isCyan: true),
                    const SizedBox(height: 6),
                    _buildEscrowRow('Phí tham gia cần giữ (Held):', '10 V', isGold: true),
                    const SizedBox(height: 6),
                    _buildEscrowRow('Số dư khả dụng sau khi giữ:', '1,490 V'),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // Invariant explanation
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: EsportsColors.primaryCyan.withValues(alpha: 0.08),
                  borderRadius: EsportsSpacing.roundedSm,
                  border: Border.all(color: EsportsColors.primaryCyan.withValues(alpha: 0.25)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.shield_outlined, color: EsportsColors.primaryCyan, size: 18),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Phí tham gia sẽ được tạm giữ an toàn trong Escrow và tự động hoàn trả 100% nếu giải đấu bị hủy hoặc đội không đủ điều kiện khởi tranh.',
                        style: EsportsTypography.caption.copyWith(color: EsportsColors.textSecondary),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              EsportsLoadingButton(
                label: 'XÁC NHẬN GIỮ CỌC 10 V & VÀO ĐỘI',
                isLoading: isHoldingEscrow,
                backgroundColor: EsportsColors.primaryCyan,
                textColor: EsportsColors.surfaceZ0,
                height: 48,
                width: double.infinity,
                onPressed: () async {
                  HapticFeedback.heavyImpact();
                  setModalState(() => isHoldingEscrow = true);
                  await Future.delayed(const Duration(milliseconds: 900));
                  if (modalContext.mounted) {
                    Navigator.pop(modalContext);
                    _confirmJoin(teamId, teamName);
                  }
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildEscrowRow(String label, String value, {bool isBold = false, bool isCyan = false, bool isGold = false}) {
    Color valColor = EsportsColors.textPrimary;
    if (isCyan) valColor = EsportsColors.primaryCyan;
    if (isGold) valColor = EsportsColors.rank1Gold;

    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary)),
        Text(
          value,
          style: EsportsTypography.monoCode.copyWith(
            fontWeight: isBold ? FontWeight.bold : FontWeight.w600,
            color: valColor,
            fontSize: 13,
          ),
        ),
      ],
    );
  }

  void _confirmJoin(String teamId, String teamName) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Đã tham gia đội $teamName thành công! Giữ cọc 10 V (HELD).'),
        backgroundColor: EsportsColors.stateSuccess,
      ),
    );
    context.push('/tournaments/${widget.tournamentId}/teams/$teamId');
  }

  void _showCreateTeamDialog() {
    final nameController = TextEditingController();
    final tagController = TextEditingController();
    final passwordController = TextEditingController();
    bool hasPassword = false;
    bool isCreatingTeam = false;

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
            left: 20,
            right: 20,
            top: 20,
            bottom: MediaQuery.of(modalContext).viewInsets.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('TẠO ĐỘI MỚI (TEAM-002)', style: EsportsTypography.titleMedium.copyWith(color: EsportsColors.primaryCyan)),
                  IconButton(
                    icon: const Icon(Icons.close, color: EsportsColors.textMuted),
                    onPressed: () => Navigator.pop(modalContext),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              // Team Name Input
              TextField(
                controller: nameController,
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(
                  labelText: 'Tên đội thi đấu (3-24 ký tự)',
                  filled: true,
                  fillColor: EsportsColors.surfaceZ1,
                ),
              ),
              const SizedBox(height: 12),

              // Team Tag Input
              TextField(
                controller: tagController,
                textCapitalization: TextCapitalization.characters,
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(
                  labelText: 'Tag viết tắt (2-5 ký tự, VD: SFA)',
                  filled: true,
                  fillColor: EsportsColors.surfaceZ1,
                ),
              ),
              const SizedBox(height: 12),

              // Password Switch
              SwitchListTile(
                value: hasPassword,
                onChanged: (val) => setModalState(() => hasPassword = val),
                title: const Text('Đặt mật khẩu gia nhập đội', style: TextStyle(color: Colors.white, fontSize: 14)),
                activeThumbColor: EsportsColors.primaryCyan,
                contentPadding: EdgeInsets.zero,
              ),
              if (hasPassword) ...[
                TextField(
                  controller: passwordController,
                  obscureText: true,
                  style: const TextStyle(color: Colors.white),
                  decoration: const InputDecoration(
                    labelText: 'Mật khẩu đội',
                    filled: true,
                    fillColor: EsportsColors.surfaceZ1,
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Escrow notice
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: EsportsColors.surfaceZ1,
                  borderRadius: EsportsSpacing.roundedMd,
                  border: Border.all(color: EsportsColors.border),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.shield_outlined, color: EsportsColors.primaryCyan, size: 20),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        'Bạn sẽ đặt cọc 10 V (ParticipationHold) để tạo đội. Tiền cọc sẽ tự động hoàn trả 100% nếu giải đấu bị hủy hoặc rời đội trước T-3h.',
                        style: EsportsTypography.caption.copyWith(color: EsportsColors.textSecondary),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              EsportsLoadingButton(
                label: 'TẠO ĐỘI VÀ ĐĂNG KÝ CỌC 10 V',
                isLoading: isCreatingTeam,
                backgroundColor: EsportsColors.primaryCyan,
                textColor: EsportsColors.surfaceZ0,
                height: 48,
                width: double.infinity,
                onPressed: () async {
                  final name = nameController.text.trim();
                  final tag = tagController.text.trim().toUpperCase();

                  if (name.length < 3) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Tên đội phải có tối thiểu 3 ký tự!'),
                        backgroundColor: EsportsColors.stateWarning,
                      ),
                    );
                    return;
                  }
                  if (tag.length < 2 || tag.length > 5) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Tag đội phải từ 2 đến 5 ký tự viết tắt!'),
                        backgroundColor: EsportsColors.stateWarning,
                      ),
                    );
                    return;
                  }

                  HapticFeedback.heavyImpact();
                  setModalState(() => isCreatingTeam = true);
                  await Future.delayed(const Duration(milliseconds: 850));

                  if (!mounted) return;
                  if (modalContext.mounted) {
                    Navigator.pop(modalContext);
                    final newTeamId = 'team-${DateTime.now().millisecondsSinceEpoch.toString().substring(7)}';
                    setState(() {
                      _teams.insert(0, {
                        'id': newTeamId,
                        'name': name,
                        'tag': tag,
                        'captain': 'Bạn (C)',
                        'currentMembers': 1,
                        'maxMembers': 5,
                        'isProtected': hasPassword,
                        'isReady': false,
                        'members': ['Bạn (C)'],
                      });
                    });
                    _confirmJoin(newTeamId, name);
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
    final teams = _filteredTeams;

    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        title: Text('CHỌN ĐỘI THI ĐẤU (TEAM-003)', style: EsportsTypography.titleMedium),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh, color: EsportsColors.textSecondary),
            onPressed: () async {
              HapticFeedback.selectionClick();
              setState(() => _isLoading = true);
              final messenger = ScaffoldMessenger.of(context);
              await Future.delayed(const Duration(milliseconds: 550));
              if (!mounted) return;
              setState(() => _isLoading = false);
              messenger.showSnackBar(
                const SnackBar(content: Text('Đã làm mới danh sách đội trong Queue.')),
              );
            },
          ),
        ],
      ),
      body: Padding(
        padding: EsportsSpacing.screenPadding,
        child: Column(
          children: [
            if (widget.isUserRestricted) ...[
              const CompetitionRestrictionBanner(
                isCompact: true,
                remainingPenaltyV: 40,
                tournamentTitle: 'Liên Quân S1',
              ),
              const SizedBox(height: EsportsSpacing.md),
            ],

            // Search and Create row
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _searchController,
                    style: const TextStyle(color: Colors.white, fontSize: 14),
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      hintText: 'Tìm theo tên đội hoặc Captain...',
                      hintStyle: const TextStyle(color: EsportsColors.textMuted, fontSize: 13),
                      prefixIcon: const Icon(Icons.search, color: EsportsColors.textMuted, size: 20),
                      filled: true,
                      fillColor: EsportsColors.surfaceZ1,
                      contentPadding: const EdgeInsets.symmetric(vertical: 0, horizontal: 12),
                      border: OutlineInputBorder(
                        borderRadius: EsportsSpacing.roundedMd,
                        borderSide: const BorderSide(color: EsportsColors.border),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: EsportsSpacing.sm),
                ElevatedButton.icon(
                  onPressed: () {
                    HapticFeedback.lightImpact();
                    if (widget.isUserRestricted) {
                      HapticFeedback.heavyImpact();
                      ScaffoldMessenger.of(context).clearSnackBars();
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Tài khoản đang bị hạn chế thi đấu do chưa nộp phạt no-show. Không thể tạo đội!'),
                          backgroundColor: EsportsColors.stateDanger,
                        ),
                      );
                      return;
                    }
                    _showCreateTeamDialog();
                  },
                  icon: const Icon(Icons.add, size: 16),
                  label: const Text('TẠO ĐỘI', style: TextStyle(fontWeight: FontWeight.bold)),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: widget.isUserRestricted ? EsportsColors.surfaceZ2 : EsportsColors.primaryCyan,
                    foregroundColor: widget.isUserRestricted ? EsportsColors.textMuted : EsportsColors.surfaceZ0,
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  ),
                ),
              ],
            ),
            const SizedBox(height: EsportsSpacing.md),

            // Queue stats chip
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ1,
                borderRadius: EsportsSpacing.roundedSm,
                border: Border.all(color: EsportsColors.border),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.hourglass_top, color: EsportsColors.stateWarning, size: 16),
                      const SizedBox(width: 8),
                      Text(
                        'ĐANG GOM ĐỘI (CONSOLIDATION)',
                        style: EsportsTypography.labelSmall.copyWith(
                          color: EsportsColors.stateWarning,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                  Text(
                    '${teams.length} Đội Đang Tuyển',
                    style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textSecondary),
                  ),
                ],
              ),
            ),
            const SizedBox(height: EsportsSpacing.md),

            // Team list with AnimatedSwitcher
            Expanded(
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 350),
                child: _isLoading
                    ? ListView.builder(
                        key: const ValueKey('team-skeleton-list'),
                        itemCount: 4,
                        itemBuilder: (_, __) => const TeamCardSkeleton(),
                      )
                    : ListView.builder(
                        key: const ValueKey('team-loaded-list'),
                        itemCount: teams.length,
                        itemBuilder: (context, index) {
                          final team = teams[index];
                          final int currentMembers = team['currentMembers'] as int;
                          final int maxMembers = team['maxMembers'] as int;
                          final isFull = currentMembers >= maxMembers;
                          final isAlmostFull = currentMembers == maxMembers - 1;

                          return Opacity(
                            opacity: isFull ? 0.6 : 1.0,
                            child: Container(
                              margin: const EdgeInsets.only(bottom: EsportsSpacing.sm),
                              padding: const EdgeInsets.all(EsportsSpacing.md),
                              decoration: BoxDecoration(
                                color: EsportsColors.surfaceZ1,
                                borderRadius: EsportsSpacing.roundedMd,
                                border: Border.all(
                                  color: isAlmostFull
                                      ? EsportsColors.stateWarning.withValues(alpha: 0.5)
                                      : (isFull
                                          ? EsportsColors.border.withValues(alpha: 0.3)
                                          : EsportsColors.border),
                                  width: isAlmostFull ? 1.5 : 1.0,
                                ),
                              ),
                              child: Row(
                                children: [
                                  // Team Avatar / Tag
                                  Container(
                                    width: 44,
                                    height: 44,
                                    decoration: BoxDecoration(
                                      color: EsportsColors.surfaceZ2,
                                      borderRadius: BorderRadius.circular(8),
                                      border: Border.all(
                                        color: isFull
                                            ? EsportsColors.textDisabled
                                            : EsportsColors.primaryCyan.withValues(alpha: 0.4),
                                      ),
                                    ),
                                    alignment: Alignment.center,
                                    child: Text(
                                      team['tag'],
                                      style: EsportsTypography.titleSmall.copyWith(
                                        color: isFull ? EsportsColors.textDisabled : EsportsColors.primaryCyan,
                                        fontWeight: FontWeight.w900,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 12),

                                  // Team Info
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Flexible(
                                              child: Text(
                                                team['name'],
                                                style: EsportsTypography.titleSmall.copyWith(
                                                  color: isFull ? EsportsColors.textMuted : EsportsColors.textPrimary,
                                                  fontWeight: FontWeight.bold,
                                                ),
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                              ),
                                            ),
                                            if (team['isProtected']) ...[
                                              const SizedBox(width: 6),
                                              const Icon(Icons.lock, color: EsportsColors.stateWarning, size: 14),
                                            ],
                                          ],
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          'Captain: ${team['captain']}',
                                          style: EsportsTypography.bodySmall.copyWith(
                                            color: EsportsColors.textMuted,
                                            fontSize: 11,
                                          ),
                                        ),
                                        const SizedBox(height: 6),

                                        // Dots representation with subtle glow on urgent empty slot
                                        Row(
                                          children: [
                                            for (int i = 0; i < maxMembers; i++) ...[
                                              () {
                                                final bool isFilled = i < currentMembers;
                                                final bool isNextEmpty = i == currentMembers && !isFull;

                                                final dotIcon = Padding(
                                                  padding: const EdgeInsets.only(right: 4),
                                                  child: Icon(
                                                    Icons.circle,
                                                    size: 8,
                                                    color: isFilled
                                                        ? (isFull ? EsportsColors.stateSuccess : EsportsColors.primaryCyan)
                                                        : (isNextEmpty
                                                            ? EsportsColors.stateWarning
                                                            : EsportsColors.border),
                                                  ),
                                                );

                                                if (isNextEmpty && isAlmostFull) {
                                                  return EsportsPulseGlow(
                                                    glowColor: EsportsColors.stateWarning,
                                                    minOpacity: 0.2,
                                                    maxOpacity: 0.8,
                                                    duration: const Duration(milliseconds: 1000),
                                                    child: dotIcon,
                                                  );
                                                }

                                                return dotIcon;
                                              }(),
                                            ],
                                            const SizedBox(width: 4),
                                            Text(
                                              '($currentMembers/$maxMembers)',
                                              style: EsportsTypography.caption.copyWith(
                                                color: isFull ? EsportsColors.stateSuccess : EsportsColors.textMuted,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),

                                  // Capacity and Join CTA
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.end,
                                    children: [
                                      if (isFull)
                                        const EsportsBadge(label: 'ĐÃ ĐỦ NGƯỜI', variant: EsportsBadgeVariant.ready)
                                      else if (isAlmostFull)
                                        const EsportsBadge(label: 'CÒN 1 CHỖ!', variant: EsportsBadgeVariant.warning)
                                      else
                                        const EsportsBadge(label: 'CÒN CHỖ', variant: EsportsBadgeVariant.open),
                                      const SizedBox(height: 8),
                                      ElevatedButton(
                                        onPressed: isFull ? null : () => _handleJoinTeam(team),
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor: isFull ? EsportsColors.surfaceZ2 : EsportsColors.primaryCyan,
                                          foregroundColor: isFull ? EsportsColors.textMuted : EsportsColors.surfaceZ0,
                                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                                          minimumSize: Size.zero,
                                        ),
                                        child: Text(
                                          isFull ? 'ĐÃ ĐỦ' : 'VÀO ĐỘI',
                                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
