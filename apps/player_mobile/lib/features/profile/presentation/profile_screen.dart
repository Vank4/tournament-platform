import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:design_system/design_system.dart';
import '../../../shared/widgets/esports_badge.dart';
import '../../../shared/widgets/profile_wallet_skeletons.dart';
import '../../../shared/widgets/avatar_with_prestige_frame.dart';
import '../../showcase/presentation/design_system_showcase_screen.dart';
import 'prestige_collection_screen.dart';
import 'profile_privacy_screen.dart';
import '../../community/presentation/community_teams_screen.dart';
import '../data/profile_repository.dart';
import '../data/profile_model.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final ProfileRepository _profileRepo = ProfileRepository();
  PlayerProfileModel? _profile;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadProfile();
    Future.delayed(const Duration(milliseconds: 500), () {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    });
  }

  Future<void> _loadProfile() async {
    try {
      final p = await _profileRepo.getProfile();
      if (mounted) {
        setState(() {
          _profile = p;
        });
      }
    } catch (_) {}
  }

  String get _avatarInitials {
    final name = _profile?.username ?? 'LB';
    final parts = name.trim().split(RegExp(r'\s+'));
    if (parts.length >= 2) {
      return '${parts[0][0]}${parts[1][0]}'.toUpperCase();
    }
    return name.substring(0, name.length >= 2 ? 2 : name.length).toUpperCase();
  }

  void _showLogoutConfirmDialog() {
    bool isLoggingOut = false;

    showDialog(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: EsportsColors.surfaceZ2,
          shape: RoundedRectangleBorder(
            borderRadius: EsportsSpacing.roundedLg,
            side: const BorderSide(color: EsportsColors.border),
          ),
          title: Row(
            children: [
              const Icon(Icons.logout, color: EsportsColors.stateDanger, size: 22),
              const SizedBox(width: 10),
              Text('ĐĂNG XUẤT TÀI KHOẢN', style: EsportsTypography.titleMedium),
            ],
          ),
          content: Text(
            'Bạn có chắc chắn muốn đăng xuất khỏi Tournament Platform trên thiết bị này không?',
            style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textSecondary),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('HỦY BỎ', style: TextStyle(color: EsportsColors.textMuted)),
            ),
            ElevatedButton(
              onPressed: isLoggingOut
                  ? null
                  : () async {
                      HapticFeedback.heavyImpact();
                      setDialogState(() => isLoggingOut = true);
                      await _profileRepo.logout();
                      await Future.delayed(const Duration(milliseconds: 400));
                      if (!mounted) return;
                      if (dialogContext.mounted) {
                        Navigator.pop(dialogContext);
                        setState(() => _profile = null);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('✓ Đã đăng xuất thành công khỏi thiết bị.'),
                            backgroundColor: EsportsColors.stateSuccess,
                          ),
                        );
                      }
                    },
              style: ElevatedButton.styleFrom(
                backgroundColor: EsportsColors.stateDanger,
                foregroundColor: Colors.white,
              ),
              child: isLoggingOut
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation(Colors.white)),
                    )
                  : const Text('ĐĂNG XUẤT', style: TextStyle(fontWeight: FontWeight.bold)),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.surfaceZ0,
      appBar: AppBar(
        title: Text('HỒ SƠ CÁ NHÂN', style: EsportsTypography.titleLarge),
        actions: [
          IconButton(
            icon: const Icon(Icons.settings_outlined, color: EsportsColors.textSecondary),
            onPressed: () {
              HapticFeedback.lightImpact();
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Cài đặt tài khoản nâng cao đang mở.')),
              );
            },
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: EsportsSpacing.screenPadding,
        child: Column(
          children: [
            // User Profile Header with AnimatedSwitcher
            AnimatedSwitcher(
              duration: const Duration(milliseconds: 300),
              child: _isLoading
                  ? const ProfileHeaderSkeleton(key: ValueKey('profile-header-skeleton'))
                  : _buildProfileHeaderCard(),
            ),
            const SizedBox(height: EsportsSpacing.lg),

            // Career Highlights Stats
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              decoration: BoxDecoration(
                color: EsportsColors.surfaceZ1,
                borderRadius: EsportsSpacing.roundedLg,
                border: Border.all(color: EsportsColors.border),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: [
                  _buildStatItem('GIẢI ĐÃ ĐẤU', '48', EsportsColors.primaryCyan),
                  Container(width: 1, height: 32, color: EsportsColors.border),
                  _buildStatItem('TỈ LỆ THẮNG', '68.8%', EsportsColors.stateSuccess),
                  Container(width: 1, height: 32, color: EsportsColors.border),
                  _buildStatItem('TỔNG THƯỞNG', '1,850 V', EsportsColors.goldWinner),
                  Container(width: 1, height: 32, color: EsportsColors.border),
                  _buildStatItem('TIN CẬY', '99.4%', EsportsColors.primaryCyan),
                ],
              ),
            ),
            const SizedBox(height: EsportsSpacing.lg),

            // Quick access to Design System Showcase
            Container(
              padding: EsportsSpacing.cardPadding,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [
                    EsportsColors.primaryCyan.withValues(alpha: 0.12),
                    EsportsColors.surfaceZ1,
                  ],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: EsportsSpacing.roundedLg,
                border: Border.all(color: EsportsColors.primaryCyan.withValues(alpha: 0.4)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.palette_outlined, color: EsportsColors.primaryCyan, size: 28),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Design System Showcase', style: EsportsTypography.titleMedium),
                        const SizedBox(height: 2),
                        Text('Xem toàn bộ component, tokens & state machine', style: EsportsTypography.caption),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.arrow_forward_ios, size: 16, color: EsportsColors.primaryCyan),
                    onPressed: () {
                      HapticFeedback.lightImpact();
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (context) => const DesignSystemShowcaseScreen(),
                        ),
                      );
                    },
                  ),
                ],
              ),
            ),
            const SizedBox(height: EsportsSpacing.lg),

            // Menu Options
            _buildMenuItem(
              icon: Icons.groups_rounded,
              title: 'Chiến Đội Cộng Đồng & Tuyển Mộ',
              subtitle: 'Persistent Clan, Roster chính thức, Phòng truyền thống & LFM/LFT',
              onTap: () {
                HapticFeedback.lightImpact();
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => const CommunityTeamsScreen()),
                );
              },
            ),
            _buildMenuItem(
              icon: Icons.workspace_premium_rounded,
              title: 'Bộ Sưu Tập Danh Vọng (Prestige)',
              subtitle: 'Khung Avatar VIP, Danh hiệu thi đấu & Huy hiệu di sản',
              onTap: () {
                HapticFeedback.lightImpact();
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => const PrestigeCollectionScreen()),
                );
              },
            ),
            _buildMenuItem(
              icon: Icons.privacy_tip_outlined,
              title: 'Quyền riêng tư & Bảo vệ dữ liệu',
              subtitle: 'Che giấu số dư, ẩn UID game & cấu hình hồ sơ công khai (PROFILE-005)',
              onTap: () {
                HapticFeedback.lightImpact();
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => const ProfilePrivacyScreen()),
                );
              },
            ),
            _buildMenuItem(
              icon: Icons.security,
              title: 'Bảo mật tài khoản & MFA',
              subtitle: 'Đã kích hoạt xác thực 2 lớp chuẩn Esports',
              onTap: () {
                HapticFeedback.lightImpact();
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Bảo mật tài khoản: Trạng thái 2FA đang hoạt động an toàn.')),
                );
              },
            ),
            _buildMenuItem(
              icon: Icons.history,
              title: 'Lịch sử thi đấu & Ký quỹ',
              subtitle: '12 giải đấu đã hoàn thành • 0 vi phạm no-show',
              onTap: () {
                HapticFeedback.lightImpact();
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Lịch sử thi đấu: 100% giải đấu đã kết toán.')),
                );
              },
            ),
            _buildMenuItem(
              icon: Icons.dark_mode,
              title: 'Giao diện ứng dụng',
              subtitle: 'Dark-First Esports (Authoritative)',
              trailing: Switch(
                value: true,
                onChanged: (_) {},
                activeThumbColor: EsportsColors.primaryCyan,
              ),
            ),
            _buildMenuItem(
              icon: Icons.help_outline,
              title: 'Điều khoản & Luật thi đấu v2.2',
              subtitle: 'Contract TEAM-FORMATION-CONTRACT-2.2',
              onTap: () {
                HapticFeedback.lightImpact();
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Quy chế thi đấu Invariant v2.2 đang áp dụng.')),
                );
              },
            ),
            const SizedBox(height: EsportsSpacing.xl),

            // Logout Button
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () {
                  HapticFeedback.lightImpact();
                  _showLogoutConfirmDialog();
                },
                icon: const Icon(Icons.logout, size: 18),
                label: const Text('ĐĂNG XUẤT TÀI KHOẢN'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: EsportsColors.stateDanger,
                  side: const BorderSide(color: EsportsColors.stateDanger),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
              ),
            ),
            const SizedBox(height: 12),
            Text('Tournament Platform • Phiên bản v2.2 Authoritative Mobile', style: EsportsTypography.caption),
            const SizedBox(height: EsportsSpacing.xxl),
          ],
        ),
      ),
    );
  }

  Widget _buildProfileHeaderCard() {
    return Container(
      key: const ValueKey('profile-header-card'),
      padding: EsportsSpacing.cardPadding,
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedLg,
        border: Border.all(color: EsportsColors.border),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.3),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        children: [
          AvatarWithPrestigeFrame(
            size: 64,
            initials: _avatarInitials,
            borderGradient: EsportsColors.rank1GoldGradient,
            glowColor: EsportsColors.rank1Gold,
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        _profile?.username ?? 'Lai Bâng',
                        style: EsportsTypography.titleLarge,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: 8),
                    if (_profile?.emailVerified ?? true)
                      const Icon(Icons.verified, color: EsportsColors.primaryCyan, size: 16),
                  ],
                ),
                const SizedBox(height: 2),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                  decoration: BoxDecoration(
                    color: EsportsColors.rank1Gold.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(4),
                    border: Border.all(color: EsportsColors.rank1Gold.withValues(alpha: 0.4)),
                  ),
                  child: Text(
                    _profile?.accountStatus == 'ACTIVE' ? 'TÀI KHOẢN CHÍNH THỨC' : 'BÁ CHỦ ĐẤU TRƯỜNG',
                    style: EsportsTypography.labelSmall.copyWith(
                      color: EsportsColors.rank1Gold,
                      fontWeight: FontWeight.bold,
                      fontSize: 9,
                    ),
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'Player ID: #${_profile?.id ?? "USR-99201"} • Rank Cao Thủ',
                  style: EsportsTypography.caption,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 6),
                const Row(
                  children: [
                    EsportsBadge(
                      label: 'CAPTAIN ELIGIBLE',
                      icon: Icons.star,
                      variant: EsportsBadgeVariant.provisional,
                    ),
                    SizedBox(width: 6),
                    EsportsBadge(
                      label: 'TIER S',
                      icon: Icons.military_tech,
                      variant: EsportsBadgeVariant.ready,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatItem(String label, String value, Color valueColor) {
    return Column(
      children: [
        Text(label, style: EsportsTypography.caption.copyWith(fontSize: 10)),
        const SizedBox(height: 3),
        Text(
          value,
          style: EsportsTypography.monoCode.copyWith(
            color: valueColor,
            fontSize: 13,
            fontWeight: FontWeight.bold,
          ),
        ),
      ],
    );
  }

  Widget _buildMenuItem({
    required IconData icon,
    required String title,
    required String subtitle,
    Widget? trailing,
    VoidCallback? onTap,
  }) {
    return Container(
      margin: const EdgeInsets.symmetric(vertical: 4),
      decoration: BoxDecoration(
        color: EsportsColors.surfaceZ1,
        borderRadius: EsportsSpacing.roundedMd,
        border: Border.all(color: EsportsColors.border),
      ),
      child: ListTile(
        leading: Icon(icon, color: EsportsColors.primaryCyan),
        title: Text(title, style: EsportsTypography.bodyMedium.copyWith(color: EsportsColors.textPrimary)),
        subtitle: Text(subtitle, style: EsportsTypography.caption),
        trailing: trailing ?? const Icon(Icons.chevron_right, color: EsportsColors.textMuted),
        onTap: onTap,
      ),
    );
  }
}
