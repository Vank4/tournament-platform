import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import 'esports_badge.dart';

/// Loại tin nhắn / sự kiện trong Kênh Điều Hành Trận Đấu Kín (Official Match Thread)
enum MatchThreadItemType {
  lobbyCredentials,   // Thẻ cấp mã phòng & pass từ Trọng tài
  operatorDirective,  // Lệnh / thông báo chính thức từ Trọng tài
  captainMessage,     // Tin nhắn trao đổi từ Đội trưởng
  dualResultEvidence, // Thẻ đối soát kết quả kép & bằng chứng OCR
  l1Decision,         // Quyết định phân xử L1 từ Trọng tài
}

class MatchThreadMessage {
  final String id;
  final MatchThreadItemType type;
  final String senderName;
  final String senderRole; // 'OPERATOR', 'CAPTAIN_A', 'CAPTAIN_B', 'SYSTEM'
  final String timeText;
  final String content;
  final Map<String, dynamic>? metadata;

  MatchThreadMessage({
    required this.id,
    required this.type,
    required this.senderName,
    required this.senderRole,
    required this.timeText,
    required this.content,
    this.metadata,
  });
}

/// Giao diện Kênh Điều Hành & Chat Trận Đấu Kín (Official Match Thread / Operational Hub)
/// Ánh xạ Section 11.2, 11.4 & Section 23.1 trong Tournament Platform System Specification v2.5.
/// 
/// Phạm vi: Đúng 10 tuyển thủ (2 đội) + 1 Trọng tài phụ trách.
/// Phân quyền: Chỉ 2 Đội trưởng (Captains) & Trọng tài được chat; thành viên khác ở chế độ Read-only.
class OfficialMatchThreadView extends StatefulWidget {
  final String matchId;
  final String roundName;
  final String operatorName;
  final String teamAName;
  final String teamBName;
  final String roomId;
  final String roomPassword;
  final bool initialIsCaptain;
  final VoidCallback? onLaunchGame;

  const OfficialMatchThreadView({
    super.key,
    this.matchId = 'M01',
    this.roundName = 'TỨ KẾT 01 • BO3',
    this.operatorName = 'Tuấn Minh (Lv.4 - Verified Operator)',
    this.teamAName = 'Saigon Flash Academy',
    this.teamBName = 'V Gaming Youth',
    this.roomId = 'LQ_ROOM_88921',
    this.roomPassword = 'ESPORTS_PASS_99',
    this.initialIsCaptain = true,
    this.onLaunchGame,
  });

  @override
  State<OfficialMatchThreadView> createState() => _OfficialMatchThreadViewState();
}

class _OfficialMatchThreadViewState extends State<OfficialMatchThreadView> {
  final TextEditingController _textController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  late bool _isCaptain;
  String _activeFilter = 'ALL'; // 'ALL', 'OPERATOR', 'RESULTS'

  late List<MatchThreadMessage> _messages;

  @override
  void initState() {
    super.initState();
    _isCaptain = widget.initialIsCaptain;
    _initSampleMessages();
  }

  void _initSampleMessages() {
    _messages = [
      // 1. Thẻ cấp phòng Lobby (System / Operator)
      MatchThreadMessage(
        id: 'msg-01',
        type: MatchThreadItemType.lobbyCredentials,
        senderName: 'HỆ THỐNG ĐIỀU HÀNH',
        senderRole: 'SYSTEM',
        timeText: '19:40',
        content: 'Trọng tài đã phát tán thông tin phòng thi đấu chính thức tới 10 tuyển thủ.',
        metadata: {
          'roomId': widget.roomId,
          'password': widget.roomPassword,
          'auditHash': '#HASH-99F12',
          'game': 'Liên Quân Mobile',
        },
      ),

      // 2. Chỉ thị của Trọng tài
      MatchThreadMessage(
        id: 'msg-02',
        type: MatchThreadItemType.operatorDirective,
        senderName: widget.operatorName,
        senderRole: 'OPERATOR',
        timeText: '19:42',
        content: 'Chào 2 đội tuyển! Hai đội vui lòng vào đúng slot phòng trước 19:50. Theo điều lệ v2.5, quá 5 phút sau thời gian quy định sẽ xử thua ván 1 (No-show Rule).',
      ),

      // 3. Captain Đội A báo cáo
      MatchThreadMessage(
        id: 'msg-03',
        type: MatchThreadItemType.captainMessage,
        senderName: 'Trần Thế Vinh (SGF.Vinh)',
        senderRole: 'CAPTAIN_A',
        timeText: '19:44',
        content: 'Saigon Flash Academy đã vào đủ 5 slot bên xanh rồi ạ. Chúng em sẵn sàng!',
      ),

      // 4. Captain Đội B báo cáo
      MatchThreadMessage(
        id: 'msg-04',
        type: MatchThreadItemType.captainMessage,
        senderName: 'Nguyễn Hoàng Long (VGM.Long)',
        senderRole: 'CAPTAIN_B',
        timeText: '19:46',
        content: 'V Gaming Youth đã đủ đội hình bên đỏ. Đã kiểm tra ping ổn định, xin phép bắt đầu cấm chọn.',
      ),

      // 5. Trọng tài xác nhận bắt đầu
      MatchThreadMessage(
        id: 'msg-05',
        type: MatchThreadItemType.operatorDirective,
        senderName: widget.operatorName,
        senderRole: 'OPERATOR',
        timeText: '19:48',
        content: 'Xác nhận cả 2 đội đã sẵn sàng. Trọng tài ra hiệu lệnh: BẮT ĐẦU CẤM CHỌN GAME 1. Chúc 2 đội thi đấu fair-play!',
      ),

      // 6. Thẻ đối soát kết quả kép (Dual Result Submission)
      MatchThreadMessage(
        id: 'msg-06',
        type: MatchThreadItemType.dualResultEvidence,
        senderName: 'HỆ THỐNG ĐỐI SOÁT KẾT QUẢ',
        senderRole: 'SYSTEM',
        timeText: '20:30',
        content: 'Cả 2 đội trưởng đã hoàn tất nộp kết quả đối chiếu song song.',
        metadata: {
          'teamAClaim': 'Thắng 2 - 1',
          'teamBClaim': 'Thua 1 - 2',
          'matchConfidence': '98.4%',
          'status': 'PROVISIONAL',
          'disputeWindowMinutes': 15,
        },
      ),
    ];
  }

  @override
  void dispose() {
    _textController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _sendMessage(String text, {MatchThreadItemType type = MatchThreadItemType.captainMessage}) {
    if (text.trim().isEmpty) return;
    HapticFeedback.lightImpact();

    final newMsg = MatchThreadMessage(
      id: 'msg-${DateTime.now().millisecondsSinceEpoch}',
      type: type,
      senderName: _isCaptain ? 'Trần Thế Vinh (SGF.Vinh)' : 'Thành viên (SGF)',
      senderRole: 'CAPTAIN_A',
      timeText: '${DateTime.now().hour.toString().padLeft(2, '0')}:${DateTime.now().minute.toString().padLeft(2, '0')}',
      content: text.trim(),
    );

    setState(() {
      _messages.add(newMsg);
      _textController.clear();
    });

    // Tự động cuộn xuống tin nhắn mới nhất
    Future.delayed(const Duration(milliseconds: 100), () {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 300),
          curve: Curves.easeOutQuad,
        );
      }
    });
  }

  void _sendQuickAction(String actionText) {
    _sendMessage(actionText);
  }

  List<MatchThreadMessage> get _filteredMessages {
    if (_activeFilter == 'OPERATOR') {
      return _messages.where((m) => m.type == MatchThreadItemType.operatorDirective).toList();
    }
    if (_activeFilter == 'RESULTS') {
      return _messages
          .where((m) =>
              m.type == MatchThreadItemType.lobbyCredentials ||
              m.type == MatchThreadItemType.dualResultEvidence ||
              m.type == MatchThreadItemType.l1Decision)
          .toList();
    }
    return _messages;
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // 1. TACTICAL HUD HEADER BAR
        _buildHudHeader(),

        // 2. PHÂN QUYỀN & CHUYỂN ĐỔI ROLE DEMO
        _buildRoleAccessBanner(),

        // 3. DANH SÁCH TIN NHẮN & THẺ ĐIỀU HÀNH
        Expanded(
          child: Container(
            color: EsportsColors.bgCanvas,
            child: ListView.builder(
              controller: _scrollController,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              itemCount: _filteredMessages.length,
              itemBuilder: (context, index) {
                final msg = _filteredMessages[index];
                return _buildThreadItem(msg);
              },
            ),
          ),
        ),

        // 4. QUICK ACTION CHIPS CHO CAPTAIN
        if (_isCaptain) _buildCaptainQuickChips(),

        // 5. INPUT BAR HOẶC READ-ONLY GUARD BAR
        _buildInputOrReadOnlyBar(),
      ],
    );
  }

  /// Tactical HUD Header Bar
  Widget _buildHudHeader() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: EsportsColors.bgElevated,
        border: Border(bottom: BorderSide(color: EsportsColors.strokeSubtle)),
      ),
      child: Column(
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: EsportsColors.statusSuccess,
                      boxShadow: [
                        BoxShadow(
                          color: EsportsColors.statusSuccess.withValues(alpha: 0.6),
                          blurRadius: 6,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    'KÊNH NGHIỆP VỤ: match:${widget.matchId}',
                    style: EsportsTypography.labelMedium.copyWith(
                      fontFamily: 'JetBrains Mono',
                      fontWeight: FontWeight.bold,
                      color: EsportsColors.accentPrimary,
                    ),
                  ),
                ],
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: EsportsColors.bgSurface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: EsportsColors.strokeSubtle),
                ),
                child: Text(
                  '10/10 TUYỂN THỦ ACTIVE',
                  style: EsportsTypography.labelSmall.copyWith(
                    fontFamily: 'JetBrains Mono',
                    color: EsportsColors.statusSuccess,
                    fontSize: 10,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),

          // Trọng tài phụ trách & Filter Pills
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  const Icon(Icons.shield_outlined, size: 14, color: EsportsColors.accentSecondary),
                  const SizedBox(width: 4),
                  Text(
                    'Trọng tài: ${widget.operatorName}',
                    style: EsportsTypography.bodySmall.copyWith(
                      color: EsportsColors.textSecondary,
                      fontSize: 11,
                    ),
                  ),
                ],
              ),
              Row(
                children: [
                  _buildFilterChip('Tất cả', 'ALL'),
                  const SizedBox(width: 4),
                  _buildFilterChip('Lệnh TT', 'OPERATOR'),
                  const SizedBox(width: 4),
                  _buildFilterChip('Kết quả', 'RESULTS'),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildFilterChip(String label, String filterKey) {
    final isSelected = _activeFilter == filterKey;
    return GestureDetector(
      onTap: () {
        HapticFeedback.selectionClick();
        setState(() => _activeFilter = filterKey);
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          color: isSelected ? EsportsColors.accentPrimary.withValues(alpha: 0.15) : EsportsColors.bgSurface,
          borderRadius: BorderRadius.circular(4),
          border: Border.all(
            color: isSelected ? EsportsColors.accentPrimary : EsportsColors.strokeSubtle,
          ),
        ),
        child: Text(
          label,
          style: EsportsTypography.labelSmall.copyWith(
            fontSize: 10,
            color: isSelected ? EsportsColors.accentPrimary : EsportsColors.textMuted,
            fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
          ),
        ),
      ),
    );
  }

  /// Banner phân quyền & Nút chuyển đổi vai trò Demo
  Widget _buildRoleAccessBanner() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
      color: _isCaptain
          ? EsportsColors.accentSecondary.withValues(alpha: 0.1)
          : EsportsColors.bgSurface,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Row(
              children: [
                Icon(
                  _isCaptain ? Icons.military_tech : Icons.visibility_outlined,
                  size: 15,
                  color: _isCaptain ? EsportsColors.accentSecondary : EsportsColors.textMuted,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    _isCaptain
                        ? 'Bạn là Đội trưởng SGF.Vinh. Bạn có quyền chat nghiệp vụ với Trọng tài.'
                        : 'Chế độ Chỉ Đọc (Read-only). Chỉ Đội trưởng & Trọng tài được chat.',
                    style: EsportsTypography.bodySmall.copyWith(
                      fontSize: 11,
                      color: _isCaptain ? EsportsColors.accentSecondary : EsportsColors.textMuted,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
          ),
          // Test button chuyển đổi role
          GestureDetector(
            onTap: () {
              HapticFeedback.mediumImpact();
              setState(() => _isCaptain = !_isCaptain);
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  duration: const Duration(milliseconds: 900),
                  content: Text(_isCaptain ? 'Đã đổi sang vai trò ĐỘI TRƯỞNG (Có quyền chat)' : 'Đã đổi sang vai trò THÀNH VIÊN (Chỉ đọc)'),
                ),
              );
            },
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(4),
                border: Border.all(color: EsportsColors.strokeSubtle),
              ),
              child: Text(
                _isCaptain ? 'Thử chế độ Read-only' : 'Thử làm Captain',
                style: const TextStyle(fontSize: 10, color: EsportsColors.accentPrimary),
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Renderer cho từng loại thẻ / tin nhắn
  Widget _buildThreadItem(MatchThreadMessage msg) {
    switch (msg.type) {
      case MatchThreadItemType.lobbyCredentials:
        return _buildLobbyCredentialsCard(msg);
      case MatchThreadItemType.operatorDirective:
        return _buildOperatorDirectiveCard(msg);
      case MatchThreadItemType.dualResultEvidence:
        return _buildDualResultEvidenceCard(msg);
      case MatchThreadItemType.captainMessage:
      default:
        return _buildCaptainChatBubble(msg);
    }
  }

  /// Thẻ Cấp Phòng Lobby Chính Thức (System Card)
  Widget _buildLobbyCredentialsCard(MatchThreadMessage msg) {
    final meta = msg.metadata ?? {};
    final roomId = meta['roomId'] ?? widget.roomId;
    final password = meta['password'] ?? widget.roomPassword;
    final hash = meta['auditHash'] ?? '#HASH-99F12';

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: EsportsColors.bgElevated,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: EsportsColors.accentPrimary.withValues(alpha: 0.5)),
        boxShadow: [
          BoxShadow(
            color: EsportsColors.accentPrimary.withValues(alpha: 0.1),
            blurRadius: 8,
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  const Icon(Icons.key, color: EsportsColors.accentPrimary, size: 16),
                  const SizedBox(width: 6),
                  Text(
                    'THÔNG TIN PHÒNG ĐẤU CHÍNH THỨC (LOBBY)',
                    style: EsportsTypography.labelSmall.copyWith(
                      fontWeight: FontWeight.bold,
                      color: EsportsColors.accentPrimary,
                    ),
                  ),
                ],
              ),
              Text(msg.timeText, style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontSize: 10)),
            ],
          ),
          const SizedBox(height: 6),
          Text(msg.content, style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary, fontSize: 12)),
          const SizedBox(height: 10),

          // Hộp Mã phòng & Mật khẩu Monospace
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: EsportsColors.bgSurface,
              borderRadius: BorderRadius.circular(6),
              border: Border.all(color: EsportsColors.strokeSubtle),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('MÃ PHÒNG (ROOM ID):', style: EsportsTypography.labelSmall.copyWith(fontSize: 10, color: EsportsColors.textMuted)),
                    Text(roomId, style: const TextStyle(fontFamily: 'JetBrains Mono', fontWeight: FontWeight.bold, fontSize: 14, color: Colors.white)),
                  ],
                ),
                Container(width: 1, height: 28, color: EsportsColors.strokeSubtle),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('MẬT KHẨU (PASSWORD):', style: EsportsTypography.labelSmall.copyWith(fontSize: 10, color: EsportsColors.textMuted)),
                    Text(password, style: const TextStyle(fontFamily: 'JetBrains Mono', fontWeight: FontWeight.bold, fontSize: 14, color: EsportsColors.accentPrimary)),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),

          // Nút bấm tương tác
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.copy, size: 14, color: EsportsColors.accentPrimary),
                  label: const Text('Sao chép mã', style: TextStyle(fontSize: 12, color: EsportsColors.accentPrimary)),
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(color: EsportsColors.accentPrimary),
                    padding: const EdgeInsets.symmetric(vertical: 8),
                  ),
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: 'Room: $roomId | Pass: $password'));
                    HapticFeedback.mediumImpact();
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Đã sao chép Room ID & Mật khẩu vào Clipboard!')),
                    );
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: ElevatedButton.icon(
                  icon: const Icon(Icons.rocket_launch, size: 14, color: Colors.black),
                  label: const Text('Mở Game', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.black)),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: EsportsColors.accentPrimary,
                    padding: const EdgeInsets.symmetric(vertical: 8),
                  ),
                  onPressed: widget.onLaunchGame ?? () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Đang khởi chạy Liên Quân Mobile...')),
                    );
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Align(
            alignment: Alignment.centerRight,
            child: Text('Audit Hash: $hash', style: const TextStyle(fontFamily: 'JetBrains Mono', fontSize: 9, color: EsportsColors.textMuted)),
          ),
        ],
      ),
    );
  }

  /// Thẻ Lệnh Trọng Tài (Operator Directive)
  Widget _buildOperatorDirectiveCard(MatchThreadMessage msg) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: EsportsColors.bgElevated,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: EsportsColors.accentSecondary.withValues(alpha: 0.6)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: EsportsColors.accentSecondary,
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: const Row(
                      children: [
                        Icon(Icons.gavel, size: 11, color: Colors.white),
                        SizedBox(width: 4),
                        Text(
                          'LỆNH TRỌNG TÀI',
                          style: TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Colors.white),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(msg.senderName, style: EsportsTypography.labelSmall.copyWith(fontWeight: FontWeight.bold)),
                ],
              ),
              Text(msg.timeText, style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontSize: 10)),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            msg.content,
            style: EsportsTypography.bodyMedium.copyWith(fontSize: 13, height: 1.4, color: Colors.white),
          ),
        ],
      ),
    );
  }

  /// Thẻ Đối Soát Kết Quả Kép (Dual Result Submission)
  Widget _buildDualResultEvidenceCard(MatchThreadMessage msg) {
    final meta = msg.metadata ?? {};
    final teamAClaim = meta['teamAClaim'] ?? 'Thắng 2 - 1';
    final teamBClaim = meta['teamBClaim'] ?? 'Thua 1 - 2';
    final ocrConfidence = meta['matchConfidence'] ?? '98.4%';

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: EsportsColors.bgElevated,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: EsportsColors.stateProvisional),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Row(
                children: [
                  Icon(Icons.fact_check, color: EsportsColors.stateProvisional, size: 16),
                  SizedBox(width: 6),
                  Text(
                    'ĐỐI SOÁT KẾT QUẢ KÉP (DUAL SUBMISSION)',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: EsportsColors.stateProvisional),
                  ),
                ],
              ),
              const EsportsBadge(label: 'PROVISIONAL', variant: EsportsBadgeVariant.provisional),
            ],
          ),
          const SizedBox(height: 6),
          Text(msg.content, style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textSecondary, fontSize: 12)),
          const SizedBox(height: 10),

          // So sánh hai bên
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: EsportsColors.bgSurface,
              borderRadius: BorderRadius.circular(6),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                Column(
                  children: [
                    Text('Saigon Flash (Đội A)', style: EsportsTypography.labelSmall.copyWith(fontSize: 11, color: EsportsColors.textMuted)),
                    const SizedBox(height: 2),
                    Text(teamAClaim, style: const TextStyle(fontWeight: FontWeight.bold, color: EsportsColors.statusSuccess, fontSize: 13)),
                  ],
                ),
                const Text('vs', style: TextStyle(color: EsportsColors.textMuted)),
                Column(
                  children: [
                    Text('V Gaming (Đội B)', style: EsportsTypography.labelSmall.copyWith(fontSize: 11, color: EsportsColors.textMuted)),
                    const SizedBox(height: 2),
                    Text(teamBClaim, style: const TextStyle(fontWeight: FontWeight.bold, color: EsportsColors.textSecondary, fontSize: 13)),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),

          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Độ tin cậy ảnh OCR: $ocrConfidence (Trùng khớp)', style: const TextStyle(fontSize: 11, color: EsportsColors.statusSuccess)),
              const Text('Dispute Window: 15m', style: TextStyle(fontFamily: 'JetBrains Mono', fontSize: 11, color: EsportsColors.stateProvisional)),
            ],
          ),
        ],
      ),
    );
  }

  /// Bubble tin nhắn chat của Captain
  Widget _buildCaptainChatBubble(MatchThreadMessage msg) {
    final isTeamA = msg.senderRole == 'CAPTAIN_A';
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: isTeamA ? CrossAxisAlignment.start : CrossAxisAlignment.end,
        children: [
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                msg.senderName,
                style: EsportsTypography.labelSmall.copyWith(
                  fontWeight: FontWeight.bold,
                  color: isTeamA ? EsportsColors.accentPrimary : EsportsColors.accentSecondary,
                  fontSize: 11,
                ),
              ),
              const SizedBox(width: 4),
              const Icon(Icons.verified, size: 12, color: EsportsColors.goldWinner),
              const SizedBox(width: 6),
              Text(msg.timeText, style: const TextStyle(fontSize: 9, color: EsportsColors.textMuted)),
            ],
          ),
          const SizedBox(height: 4),
          Container(
            constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.78),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: isTeamA ? EsportsColors.bgElevated : EsportsColors.bgSurface,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(
                color: isTeamA
                    ? EsportsColors.accentPrimary.withValues(alpha: 0.3)
                    : EsportsColors.accentSecondary.withValues(alpha: 0.3),
              ),
            ),
            child: Text(
              msg.content,
              style: EsportsTypography.bodyMedium.copyWith(fontSize: 13, height: 1.3),
            ),
          ),
        ],
      ),
    );
  }

  /// Phím tắt hành động nhanh cho Captain
  Widget _buildCaptainQuickChips() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      color: EsportsColors.bgSurface,
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            _buildQuickChip('⏱️ Xin tạm dừng 2 phút', 'Đội xin tạm dừng kỹ thuật 2 phút do sự cố thiết bị.'),
            const SizedBox(width: 8),
            _buildQuickChip('⚠️ Báo lỗi phòng game', 'Phòng game gặp lỗi delay / mất kết nối, xin Trọng tài hướng dẫn.'),
            const SizedBox(width: 8),
            _buildQuickChip('✅ Xác nhận đủ 5 người', 'Đội đã có mặt đầy đủ 5 thành viên trong phòng game.'),
          ],
        ),
      ),
    );
  }

  Widget _buildQuickChip(String label, String messageToSend) {
    return ActionChip(
      label: Text(label, style: const TextStyle(fontSize: 11, color: Colors.white)),
      backgroundColor: EsportsColors.bgElevated,
      side: const BorderSide(color: EsportsColors.strokeSubtle),
      onPressed: () => _sendQuickAction(messageToSend),
    );
  }

  /// Thanh gõ tin nhắn cho Captain HOẶC Khóa Read-only cho Member
  Widget _buildInputOrReadOnlyBar() {
    if (!_isCaptain) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
        color: EsportsColors.bgElevated,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.lock_outline, size: 16, color: EsportsColors.textMuted),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                'Kênh chỉ mở chat cho Đội trưởng và Trọng tài. Tuyển thủ theo dõi thông tin trực tiếp tại đây.',
                style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textMuted, fontSize: 12),
                textAlign: TextAlign.center,
              ),
            ),
          ],
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      color: EsportsColors.bgElevated,
      child: SafeArea(
        top: false,
        child: Row(
          children: [
            Expanded(
              child: Container(
                decoration: BoxDecoration(
                  color: EsportsColors.bgSurface,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: EsportsColors.strokeSubtle),
                ),
                child: TextField(
                  controller: _textController,
                  style: const TextStyle(fontSize: 13, color: Colors.white),
                  decoration: const InputDecoration(
                    hintText: 'Nhập tin nhắn nghiệp vụ gửi Trọng tài...',
                    hintStyle: TextStyle(fontSize: 12, color: EsportsColors.textMuted),
                    border: InputBorder.none,
                    contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  ),
                  onSubmitted: (val) => _sendMessage(val),
                ),
              ),
            ),
            const SizedBox(width: 8),
            IconButton(
              icon: const Icon(Icons.send_rounded, color: EsportsColors.accentPrimary),
              onPressed: () => _sendMessage(_textController.text),
            ),
          ],
        ),
      ),
    );
  }
}
