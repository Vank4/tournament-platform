import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/sensitive_data_masker.dart';
import '../../../shared/widgets/avatar_with_prestige_frame.dart';

/// Màn hình Cài Đặt Quyền Riêng Tư & Che Giấu Dữ Liệu Nhạy Cảm (PROFILE-005).
/// Ánh xạ Section 35, Screen Registry B.1 trong Dev_Frontend_Work_Package_v2.5.
class ProfilePrivacyScreen extends StatefulWidget {
  const ProfilePrivacyScreen({super.key});

  @override
  State<ProfilePrivacyScreen> createState() => _ProfilePrivacyScreenState();
}

class _ProfilePrivacyScreenState extends State<ProfilePrivacyScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;

  // Cấu hình quyền riêng tư
  bool _showWalletBalance = false;
  bool _showTournamentHistory = true;
  bool _showGameAccountId = false;
  bool _showCommunityTeam = true;
  bool _strictPrivacyMode = true;

  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _handleSaveSettings() async {
    HapticFeedback.heavyImpact();
    setState(() => _isSaving = true);
    await Future.delayed(const Duration(milliseconds: 500));

    if (!mounted) return;
    setState(() => _isSaving = false);

    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Row(
          children: [
            Icon(Icons.verified_user_rounded, color: Colors.white, size: 20),
            SizedBox(width: 10),
            Expanded(
              child: Text('✓ Cài đặt quyền riêng tư & bảo vệ dữ liệu (PROFILE-005) đã được lưu!'),
            ),
          ],
        ),
        backgroundColor: EsportsColors.stateSuccess,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        title: Text('QUYỀN RIÊNG TƯ & BẢO VỆ DỮ LIỆU', style: EsportsTypography.titleMedium),
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: EsportsColors.primaryCyan,
          labelColor: EsportsColors.primaryCyan,
          unselectedLabelColor: EsportsColors.textMuted,
          tabs: const [
            Tab(text: 'CẤU HÌNH HIỂN THỊ'),
            Tab(text: 'XEM TRƯỚC CÔNG KHAI'),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          // Tab 1: Cấu hình hiển thị
          _buildConfigurationTab(),

          // Tab 2: Xem trước công khai (Public Preview)
          _buildPublicPreviewTab(),
        ],
      ),
      bottomNavigationBar: _buildSaveBottomBar(),
    );
  }

  Widget _buildConfigurationTab() {
    return ListView(
      padding: EsportsSpacing.screenPadding,
      children: [
        // Invariant notice box
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: EsportsColors.primaryCyan.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: EsportsColors.primaryCyan.withValues(alpha: 0.3)),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.security_rounded, size: 20, color: EsportsColors.primaryCyan),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'BẤT BIẾN BẢO MẬT DỮ LIỆU (SPEC §19 & §35)',
                      style: EsportsTypography.labelSmall.copyWith(
                        color: EsportsColors.primaryCyan,
                        fontWeight: FontWeight.bold,
                        fontSize: 10,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Thông tin định danh nhạy cảm (CCCD/Passport, số điện thoại, số tài khoản nhận thưởng) luôn được che giấu tự động trước người dùng khác.',
                      style: EsportsTypography.bodySmall.copyWith(
                        color: EsportsColors.textSecondary,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),

        _buildSectionHeader('BẢO VỆ TÀI CHÍNH & ĐỊNH DANH'),
        _buildPrivacySwitchTile(
          title: 'Hiển thị số dư Ví V trên hồ sơ công khai',
          subtitle: 'Khi tắt: Người xem chỉ thấy trạng thái tài khoản kích hoạt, không thấy số dư khả dụng và số dư held',
          value: _showWalletBalance,
          onChanged: (val) => setState(() => _showWalletBalance = val),
        ),
        _buildPrivacySwitchTile(
          title: 'Ẩn mã UID tài khoản game (Chỉ hiện Ingame Name)',
          subtitle: 'Che giấu mã nhận diện tài khoản Liên Quân/Tốc Chiến để chống hành vi quấy rối hoặc tra cứu lậu',
          value: !_showGameAccountId,
          onChanged: (val) => setState(() => _showGameAccountId = !val),
        ),

        const SizedBox(height: 16),
        _buildSectionHeader('HOẠT ĐỘNG THI ĐẤU & XÃ HỘI'),
        _buildPrivacySwitchTile(
          title: 'Công khai lịch sử giải đấu & cúp danh vọng',
          subtitle: 'Cho phép người khác xem danh sách các giải đấu đã tham gia và thành tích phòng truyền thống',
          value: _showTournamentHistory,
          onChanged: (val) => setState(() => _showTournamentHistory = val),
        ),
        _buildPrivacySwitchTile(
          title: 'Hiển thị Chiến đội cộng đồng (Clan)',
          subtitle: 'Hiển thị clan tag và vai trò trong chiến đội bền vững của bạn',
          value: _showCommunityTeam,
          onChanged: (val) => setState(() => _showCommunityTeam = val),
        ),
        _buildPrivacySwitchTile(
          title: 'Chế độ bảo vệ danh tính tối đa (Strict Redaction)',
          subtitle: 'Tự động mask toàn bộ số điện thoại, email và thông tin giao dịch trong mọi log công khai',
          value: _strictPrivacyMode,
          activeColor: EsportsColors.stateWarning,
          onChanged: (val) => setState(() => _strictPrivacyMode = val),
        ),

        const SizedBox(height: 24),
      ],
    );
  }

  Widget _buildSectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        title,
        style: EsportsTypography.labelSmall.copyWith(
          color: EsportsColors.textMuted,
          fontWeight: FontWeight.bold,
          letterSpacing: 0.5,
          fontSize: 10,
        ),
      ),
    );
  }

  Widget _buildPrivacySwitchTile({
    required String title,
    required String subtitle,
    required bool value,
    required ValueChanged<bool> onChanged,
    Color activeColor = EsportsColors.primaryCyan,
  }) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: EsportsColors.border),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: EsportsTypography.bodyMedium.copyWith(
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: EsportsTypography.labelSmall.copyWith(
                    color: EsportsColors.textSecondary,
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Switch(
            value: value,
            activeThumbColor: activeColor,
            onChanged: (val) {
              HapticFeedback.lightImpact();
              onChanged(val);
            },
          ),
        ],
      ),
    );
  }

  Widget _buildPublicPreviewTab() {
    return ListView(
      padding: EsportsSpacing.screenPadding,
      children: [
        Container(
          padding: const EdgeInsets.all(10),
          margin: const EdgeInsets.only(bottom: 14),
          decoration: BoxDecoration(
            color: EsportsColors.surfaceZ2,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: EsportsColors.border),
          ),
          child: Row(
            children: [
              const Icon(Icons.remove_red_eye_outlined, size: 16, color: EsportsColors.textMuted),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Đây là giao diện người chơi khác sẽ nhìn thấy khi truy cập hồ sơ của bạn.',
                  style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted, fontSize: 11),
                ),
              ),
            ],
          ),
        ),

        // Preview Header Card
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: EsportsColors.surfaceZ1,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: EsportsColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const AvatarWithPrestigeFrame(
                    size: 54,
                    initials: 'VIP',
                    borderGradient: LinearGradient(
                      colors: [Color(0xFFFBBF24), Color(0xFFD97706)],
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              'Vank4_Esports',
                              style: EsportsTypography.titleSmall.copyWith(
                                color: Colors.white,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            const SizedBox(width: 6),
                            const Icon(Icons.verified, size: 16, color: EsportsColors.primaryCyan),
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Thách Đấu • Bậc Rank Tối Thượng',
                          style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.stateWarning),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const Divider(color: EsportsColors.border, height: 24),

              // Dữ liệu nhạy cảm được Masking
              Text('THÔNG TIN LIÊN HỆ & BẢO VỆ (REDACTED)', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  const SensitiveDataMasker(
                    rawValue: '0987654321',
                    type: SensitiveDataType.phoneNumber,
                    label: 'SĐT',
                    canToggle: false, // Người xem công khai không được phép mở
                  ),
                  const SensitiveDataMasker(
                    rawValue: 'vank4@tournament.gg',
                    type: SensitiveDataType.email,
                    label: 'Email',
                    canToggle: false,
                  ),
                  if (_showGameAccountId) ...[
                    const SensitiveDataMasker(
                      rawValue: 'UID-889922001',
                      type: SensitiveDataType.gameUid,
                      label: 'Game UID',
                      canToggle: false,
                    ),
                  ] else ...[
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: EsportsColors.surfaceZ2,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text('Game UID: [Đã ẩn bảo mật]', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 14),

              // Quyền riêng tư Tài chính
              Text('THÔNG TIN TÀI CHÍNH VÍ V', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
              const SizedBox(height: 6),
              if (_showWalletBalance) ...[
                Text('Số dư: 1,500 V • Đang giữ giải: 50 V', style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.stateSuccess)),
              ] else ...[
                Text('Số dư Ví V: [Chủ tài khoản đã ẩn]', style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textMuted)),
              ],
              const SizedBox(height: 14),

              // Quyền riêng tư Chiến đội
              Text('CHIẾN ĐỘI CỘNG ĐỒNG (CLAN)', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.textMuted)),
              const SizedBox(height: 6),
              if (_showCommunityTeam) ...[
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: EsportsColors.primaryCyan.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: Text('[SGP]', style: EsportsTypography.labelSmall.copyWith(color: EsportsColors.primaryCyan, fontWeight: FontWeight.bold)),
                    ),
                    const SizedBox(width: 8),
                    Text('Saigon Phantom (Thành viên chính thức)', style: EsportsTypography.bodySmall.copyWith(color: Colors.white)),
                  ],
                ),
              ] else ...[
                Text('Chiến đội: [Chủ tài khoản đã ẩn]', style: EsportsTypography.bodySmall.copyWith(color: EsportsColors.textMuted)),
              ],
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildSaveBottomBar() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: const BoxDecoration(
        color: EsportsColors.surfaceZ1,
        border: Border(top: BorderSide(color: EsportsColors.border)),
      ),
      child: SafeArea(
        child: SizedBox(
          width: double.infinity,
          height: 48,
          child: ElevatedButton(
            onPressed: _isSaving ? null : _handleSaveSettings,
            style: ElevatedButton.styleFrom(
              backgroundColor: EsportsColors.primaryCyan,
              foregroundColor: Colors.black,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            child: _isSaving
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation(Colors.black)),
                  )
                : const Text('LƯU CÀI ĐẶT QUYỀN RIÊNG TƯ', style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ),
      ),
    );
  }
}
