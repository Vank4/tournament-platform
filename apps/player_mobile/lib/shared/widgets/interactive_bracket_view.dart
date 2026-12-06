import 'package:flutter/material.dart';
import 'package:design_system/design_system.dart';
import 'bracket_match_card.dart';
import 'match_skeletons.dart';

/// Dữ liệu một trận đấu trong cây sơ đồ bracket.
class BracketNode {
  final String matchCode;
  final String teamAName;
  final String teamBName;
  final int? teamAScore;
  final int? teamBScore;
  final bool isTeamAWinner;
  final bool isTeamBWinner;
  final bool isLive;
  final bool isFinal;
  final bool isProvisional;
  final bool isWalkover;
  final bool isHighlighted;
  final String format; // BO1 / BO3

  const BracketNode({
    required this.matchCode,
    required this.teamAName,
    required this.teamBName,
    this.teamAScore,
    this.teamBScore,
    this.isTeamAWinner = false,
    this.isTeamBWinner = false,
    this.isLive = false,
    this.isFinal = false,
    this.isProvisional = false,
    this.isWalkover = false,
    this.isHighlighted = false,
    this.format = 'BO1',
  });
}

/// CustomPainter vẽ các nhánh nối cây giải đấu (Bracket Branch Connectors).
class BracketBranchPainter extends CustomPainter {
  final Color color;
  final bool isHighlighted;

  const BracketBranchPainter({
    this.color = EsportsColors.strokeSubtle,
    this.isHighlighted = false,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = isHighlighted ? EsportsColors.accentPrimary : color
      ..strokeWidth = isHighlighted ? 2.0 : 1.2
      ..style = PaintingStyle.stroke;

    final path = Path();
    // Đường nhánh trên (Top branch)
    path.moveTo(0, size.height * 0.25);
    path.lineTo(size.width * 0.5, size.height * 0.25);
    // Đường trục dọc nối 2 nhánh (Vertical spine)
    path.lineTo(size.width * 0.5, size.height * 0.75);
    // Đường nhánh dưới (Bottom branch)
    path.moveTo(0, size.height * 0.75);
    path.lineTo(size.width * 0.5, size.height * 0.75);
    // Đường trung tâm dẫn sang vòng kế tiếp (Exit connector)
    path.moveTo(size.width * 0.5, size.height * 0.5);
    path.lineTo(size.width, size.height * 0.5);

    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(covariant BracketBranchPainter oldDelegate) =>
      oldDelegate.color != color || oldDelegate.isHighlighted != isHighlighted;
}

/// Widget Sơ đồ Bảng đấu Trực tiếp (BRACKET-001) với hỗ trợ Pan, Zoom và nhánh nối Pro Esports.
class InteractiveBracketView extends StatefulWidget {
  final String? currentTeamName;
  final bool isLoading;
  final Function(String matchCode)? onMatchTap;

  const InteractiveBracketView({
    super.key,
    this.currentTeamName = 'Saigon Flash Academy',
    this.isLoading = false,
    this.onMatchTap,
  });

  @override
  State<InteractiveBracketView> createState() => _InteractiveBracketViewState();
}

class _InteractiveBracketViewState extends State<InteractiveBracketView> {
  late TransformationController _transformationController;
  bool _internalLoading = false;

  void _triggerRefreshSimulation() {
    setState(() => _internalLoading = true);
    Future.delayed(const Duration(milliseconds: 1200), () {
      if (mounted) {
        setState(() => _internalLoading = false);
      }
    });
  }

  // Dữ liệu mẫu 16 Đội Single Elimination
  final List<BracketNode> _roundOf16 = const [
    BracketNode(
      matchCode: 'M01 • R16',
      teamAName: 'Saigon Flash Academy',
      teamBName: 'V Gaming Youth',
      teamAScore: 2,
      teamBScore: 1,
      isTeamAWinner: true,
      isFinal: true,
      isHighlighted: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'M02 • R16',
      teamAName: 'Team Secret VN',
      teamBName: 'Box Gaming Jr',
      teamAScore: 0,
      teamBScore: 2,
      isTeamBWinner: true,
      isFinal: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'M03 • R16',
      teamAName: 'HEAVY Esports',
      teamBName: 'Cerberus Young',
      teamAScore: 2,
      teamBScore: 0,
      isTeamAWinner: true,
      isFinal: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'M04 • R16',
      teamAName: 'MDH Esports',
      teamBName: 'TDT Academy',
      teamAScore: 1,
      teamBScore: 2,
      isTeamBWinner: true,
      isFinal: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'M05 • R16',
      teamAName: 'HQ Esports',
      teamBName: 'GOW Gaming',
      teamAScore: 2,
      teamBScore: 1,
      isTeamAWinner: true,
      isFinal: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'M06 • R16',
      teamAName: 'Phoenix Clan',
      teamBName: 'Dragon Warriors',
      teamAScore: 2,
      teamBScore: 0,
      isTeamAWinner: true,
      isFinal: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'M07 • R16',
      teamAName: 'Titan Stars',
      teamBName: 'Nova Legion',
      teamAScore: 1,
      teamBScore: 2,
      isTeamBWinner: true,
      isFinal: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'M08 • R16',
      teamAName: 'Shadow Hunters',
      teamBName: 'Storm Chasers',
      teamAScore: 2,
      teamBScore: 0,
      isTeamAWinner: true,
      isFinal: true,
      format: 'BO1',
    ),
  ];

  final List<BracketNode> _quarterFinals = const [
    BracketNode(
      matchCode: 'QF01 • Tứ Kết',
      teamAName: 'Saigon Flash Academy',
      teamBName: 'Box Gaming Jr',
      teamAScore: 2,
      teamBScore: 1,
      isLive: true,
      isHighlighted: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'QF02 • Tứ Kết',
      teamAName: 'HEAVY Esports',
      teamBName: 'TDT Academy',
      teamAScore: 1,
      teamBScore: 1,
      isLive: true,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'QF03 • Tứ Kết',
      teamAName: 'HQ Esports',
      teamBName: 'Phoenix Clan',
      teamAScore: null,
      teamBScore: null,
      format: 'BO1',
    ),
    BracketNode(
      matchCode: 'QF04 • Tứ Kết',
      teamAName: 'Nova Legion',
      teamBName: 'Shadow Hunters',
      teamAScore: null,
      teamBScore: null,
      format: 'BO1',
    ),
  ];

  final List<BracketNode> _semiFinals = const [
    BracketNode(
      matchCode: 'SF01 • Bán Kết',
      teamAName: 'Thắng QF01',
      teamBName: 'Thắng QF02',
      teamAScore: null,
      teamBScore: null,
      isHighlighted: true,
      format: 'BO3',
    ),
    BracketNode(
      matchCode: 'SF02 • Bán Kết',
      teamAName: 'Thắng QF03',
      teamBName: 'Thắng QF04',
      teamAScore: null,
      teamBScore: null,
      format: 'BO3',
    ),
  ];

  final List<BracketNode> _grandFinal = const [
    BracketNode(
      matchCode: 'FINAL • Chung Kết',
      teamAName: 'Thắng SF01',
      teamBName: 'Thắng SF02',
      teamAScore: null,
      teamBScore: null,
      isHighlighted: true,
      format: 'BO3',
    ),
  ];

  @override
  void initState() {
    super.initState();
    _transformationController = TransformationController();
    _transformationController.value = Matrix4.translationValues(-20.0, -20.0, 0.0);
  }

  @override
  void dispose() {
    _transformationController.dispose();
    super.dispose();
  }

  void _resetZoom() {
    setState(() {
      _transformationController.value = Matrix4.identity();
    });
  }

  void _showMatchDetailModal(BracketNode node) {
    showModalBottomSheet(
      context: context,
      backgroundColor: EsportsColors.bgElevated,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    const Icon(Icons.sports_esports, color: EsportsColors.accentPrimary, size: 22),
                    const SizedBox(width: 8),
                    Text(node.matchCode, style: EsportsTypography.titleMedium),
                  ],
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: node.isLive
                        ? EsportsColors.accentPrimary.withValues(alpha: 0.15)
                        : (node.isProvisional
                            ? EsportsColors.stateProvisional.withValues(alpha: 0.15)
                            : (node.isWalkover
                                ? EsportsColors.stateWarning.withValues(alpha: 0.15)
                                : (node.isFinal ? EsportsColors.statusSuccess.withValues(alpha: 0.15) : EsportsColors.bgSurface))),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    node.isLive
                        ? 'ĐANG ĐẤU (LIVE)'
                        : (node.isProvisional
                            ? 'TẠM TÍNH (PROVISIONAL)'
                            : (node.isWalkover
                                ? 'XỬ THẮNG (WALKOVER)'
                                : (node.isFinal ? 'KẾT THÚC' : 'SẮP DIỄN RA'))),
                    style: EsportsTypography.labelSmall.copyWith(
                      color: node.isLive
                          ? EsportsColors.accentPrimary
                          : (node.isProvisional
                              ? EsportsColors.stateProvisional
                              : (node.isWalkover
                                  ? EsportsColors.stateWarning
                                  : (node.isFinal ? EsportsColors.statusSuccess : EsportsColors.textMuted))),
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),

            // Two teams card
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: EsportsColors.bgSurface,
                borderRadius: EsportsSpacing.roundedMd,
                border: Border.all(color: EsportsColors.strokeSubtle),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: [
                  // Team A
                  Expanded(
                    child: Column(
                      children: [
                        const Icon(Icons.shield, color: EsportsColors.accentPrimary, size: 36),
                        const SizedBox(height: 6),
                        Text(
                          node.teamAName,
                          style: EsportsTypography.labelMedium.copyWith(
                            color: node.isTeamAWinner ? EsportsColors.rank1Gold : EsportsColors.textPrimary,
                            fontWeight: FontWeight.bold,
                          ),
                          textAlign: TextAlign.center,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),

                  // Score
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Column(
                      children: [
                        Text(
                          node.teamAScore != null ? '${node.teamAScore} - ${node.teamBScore}' : 'VS',
                          style: EsportsTypography.monoScore.copyWith(
                            fontSize: 24,
                            color: node.isLive ? EsportsColors.accentPrimary : EsportsColors.textPrimary,
                          ),
                        ),
                        Text(
                          node.format,
                          style: EsportsTypography.caption.copyWith(color: EsportsColors.textMuted),
                        ),
                      ],
                    ),
                  ),

                  // Team B
                  Expanded(
                    child: Column(
                      children: [
                        const Icon(Icons.shield, color: EsportsColors.secondaryViolet, size: 36),
                        const SizedBox(height: 6),
                        Text(
                          node.teamBName,
                          style: EsportsTypography.labelMedium.copyWith(
                            color: node.isTeamBWinner ? EsportsColors.rank1Gold : EsportsColors.textPrimary,
                            fontWeight: FontWeight.bold,
                          ),
                          textAlign: TextAlign.center,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () {
                  Navigator.pop(context);
                  if (widget.onMatchTap != null) {
                    widget.onMatchTap!(node.matchCode);
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: EsportsColors.accentPrimary,
                  foregroundColor: Colors.black,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                child: Text(
                  node.isHighlighted ? 'VÀO PHÒNG TRẬN ĐẤU CỦA ĐỘI BẠN' : 'ĐÓNG',
                  style: EsportsTypography.labelLarge.copyWith(color: Colors.black, fontWeight: FontWeight.bold),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final showLoading = widget.isLoading || _internalLoading;

    return Container(
      color: EsportsColors.bgCanvas,
      child: AnimatedSwitcher(
        duration: const Duration(milliseconds: 350),
        switchInCurve: Curves.easeOutCubic,
        switchOutCurve: Curves.easeInCubic,
        child: showLoading
            ? const KeyedSubtree(
                key: ValueKey('bracket_loading_skeleton'),
                child: BracketViewSkeleton(),
              )
            : Stack(
                key: const ValueKey('bracket_loaded_content'),
                children: [
                  // Vùng InteractiveViewer cho phép Pan & Zoom mượt mà
                  InteractiveViewer(
                    transformationController: _transformationController,
                    constrained: false,
                    boundaryMargin: const EdgeInsets.all(120),
                    minScale: 0.6,
                    maxScale: 2.0,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 40, vertical: 30),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _buildRoundColumn('VÒNG 1/16 (BO1)', _roundOf16, 8),
                          _buildConnectorColumn(count: 4, height: 240, isHighlightedIndex: 0),
                          _buildRoundColumn('TỨ KẾT (BO1)', _quarterFinals, 4, isQuarter: true),
                          _buildConnectorColumn(count: 2, height: 480, isHighlightedIndex: 0),
                          _buildRoundColumn('BÁN KẾT (BO3)', _semiFinals, 2, isSemi: true),
                          _buildConnectorColumn(count: 1, height: 960, isHighlightedIndex: 0),
                          _buildRoundColumn('CHUNG KẾT (BO3)', _grandFinal, 1, isFinal: true),
                        ],
                      ),
                    ),
                  ),

                  // Floating Controls (Reset Zoom, Refresh Simulation & Legend)
                  Positioned(
                    top: 16,
                    right: 16,
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(
                            color: EsportsColors.bgElevated.withValues(alpha: 0.9),
                            borderRadius: EsportsSpacing.roundedSm,
                            border: Border.all(color: EsportsColors.strokeSubtle),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Container(
                                width: 8,
                                height: 8,
                                decoration: const BoxDecoration(
                                  color: EsportsColors.accentPrimary,
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                'Đội của bạn: ${widget.currentTeamName}',
                                style: EsportsTypography.labelSmall.copyWith(
                                  color: EsportsColors.textPrimary,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        IconButton(
                          onPressed: _triggerRefreshSimulation,
                          icon: const Icon(Icons.refresh, color: EsportsColors.accentPrimary),
                          tooltip: 'Tải lại nhánh đấu (Shimmer Demo)',
                          style: IconButton.styleFrom(
                            backgroundColor: EsportsColors.bgElevated,
                            side: const BorderSide(color: EsportsColors.strokeSubtle),
                          ),
                        ),
                        const SizedBox(width: 8),
                        IconButton(
                          onPressed: _resetZoom,
                          icon: const Icon(Icons.center_focus_strong, color: EsportsColors.accentPrimary),
                          tooltip: 'Căn giữa bảng đấu',
                          style: IconButton.styleFrom(
                            backgroundColor: EsportsColors.bgElevated,
                            side: const BorderSide(color: EsportsColors.strokeSubtle),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
      ),
    );
  }

  Widget _buildConnectorColumn({required int count, required double height, int isHighlightedIndex = -1}) {
    return SizedBox(
      width: 48,
      child: Column(
        children: [
          const SizedBox(height: 54), // Offset ngang bằng với Round Header
          for (int i = 0; i < count; i++)
            SizedBox(
              height: height,
              width: 48,
              child: CustomPaint(
                painter: BracketBranchPainter(
                  isHighlighted: i == isHighlightedIndex,
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildRoundColumn(
    String title,
    List<BracketNode> matches,
    int count, {
    bool isQuarter = false,
    bool isSemi = false,
    bool isFinal = false,
  }) {
    double itemSpacing = 16;
    if (isQuarter) itemSpacing = 92;
    if (isSemi) itemSpacing = 240;
    if (isFinal) itemSpacing = 420;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        // Round Title Pill
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          decoration: BoxDecoration(
            color: isFinal
                ? EsportsColors.rank1Gold.withValues(alpha: 0.15)
                : EsportsColors.bgSurface,
            borderRadius: EsportsSpacing.roundedSm,
            border: Border.all(
              color: isFinal ? EsportsColors.rank1Gold : EsportsColors.strokeSubtle,
            ),
          ),
          child: Text(
            title,
            style: EsportsTypography.labelMedium.copyWith(
              color: isFinal ? EsportsColors.rank1Gold : EsportsColors.textPrimary,
              fontWeight: FontWeight.bold,
              letterSpacing: 0.8,
            ),
          ),
        ),
        const SizedBox(height: 24),

        // List of Matches
        for (int i = 0; i < matches.length; i++) ...[
          _buildMatchCardWrapper(matches[i]),
          if (i < matches.length - 1) SizedBox(height: itemSpacing),
        ],
      ],
    );
  }

  Widget _buildMatchCardWrapper(BracketNode node) {
    return Container(
      decoration: BoxDecoration(
        boxShadow: node.isHighlighted
            ? [
                BoxShadow(
                  color: EsportsColors.accentPrimary.withValues(alpha: 0.25),
                  blurRadius: 16,
                  spreadRadius: 2,
                ),
              ]
            : null,
      ),
      child: BracketMatchCard(
        matchCode: node.matchCode,
        teamAName: node.teamAName,
        teamBName: node.teamBName,
        teamAScore: node.teamAScore,
        teamBScore: node.teamBScore,
        isTeamAWinner: node.isTeamAWinner,
        isTeamBWinner: node.isTeamBWinner,
        isLive: node.isLive,
        isFinal: node.isFinal,
        isProvisional: node.isProvisional,
        isWalkover: node.isWalkover,
        onTap: () => _showMatchDetailModal(node),
      ),
    );
  }
}
