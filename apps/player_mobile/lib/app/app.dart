import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:design_system/design_system.dart';
import '../features/profile/data/profile_repository.dart';
import 'router/app_router.dart';
import 'runtime_mode.dart';

class TournamentApp extends ConsumerWidget {
  const TournamentApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return ValueListenableBuilder<RuntimeConnectionMode>(
      valueListenable: runtimeSession,
      builder: (context, mode, _) {
        return MaterialApp.router(
          title: 'Tournament Platform',
          debugShowCheckedModeBanner: false,
          theme: EsportsTheme.darkTheme,
          routerConfig: appRouter,
          builder: (context, child) {
            if (mode == RuntimeConnectionMode.unconnectedGate) {
              return const _EsportsSecurityAuthGate();
            }

            final isLive = mode == RuntimeConnectionMode.liveApi;
            return Banner(
              message: isLive ? 'LIVE • API' : 'DEMO • LOCAL',
              location: BannerLocation.topEnd,
              color: isLive ? EsportsColors.stateSuccess : EsportsColors.stateWarning,
              child: child ?? const SizedBox.shrink(),
            );
          },
        );
      },
    );
  }
}

class _EsportsSecurityAuthGate extends StatefulWidget {
  const _EsportsSecurityAuthGate();

  @override
  State<_EsportsSecurityAuthGate> createState() => _EsportsSecurityAuthGateState();
}

class _EsportsSecurityAuthGateState extends State<_EsportsSecurityAuthGate> {
  final ProfileRepository _profileRepo = ProfileRepository();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  final TextEditingController _usernameController = TextEditingController();
  bool _isRegisterMode = false;
  bool _isSubmitting = false;
  String? _feedbackMessage;
  bool _isError = false;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _usernameController.dispose();
    super.dispose();
  }

  Future<void> _handleAuthSubmit() async {
    final email = _emailController.text.trim();
    final password = _passwordController.text;
    final username = _usernameController.text.trim();

    if (email.isEmpty || password.isEmpty || (_isRegisterMode && username.isEmpty)) {
      setState(() {
        _isError = true;
        _feedbackMessage = 'Vui lòng nhập đầy đủ thông tin xác thực tài khoản.';
      });
      return;
    }

    setState(() {
      _isSubmitting = true;
      _feedbackMessage = null;
    });

    if (_isRegisterMode) {
      final ok = await _profileRepo.register(email, password, username);
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _isError = !ok;
        _feedbackMessage = ok
            ? 'Đăng ký thành công! Vui lòng xác minh email trong hộp thư cục bộ (Mailpit :8025) trước khi đăng nhập.'
            : 'Không thể đăng ký tài khoản. Kiểm tra kết nối API (:3000) hoặc định dạng mật khẩu.';
        if (ok) {
          _isRegisterMode = false;
        }
      });
      return;
    }

    final ok = await _profileRepo.login(email, password);
    if (!mounted) return;
    setState(() {
      _isSubmitting = false;
    });

    if (ok) {
      runtimeSession.enterLiveApi();
    } else {
      setState(() {
        _isError = true;
        _feedbackMessage =
            'Đăng nhập chưa thành công. Kiểm tra email/mật khẩu, trạng thái xác minh email hoặc dịch vụ API (:3000).';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: EsportsColors.bgCanvas,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 420),
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: EsportsColors.bgSurface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: EsportsColors.accentCyan.withValues(alpha: 0.35),
                  width: 1.2,
                ),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 52,
                    height: 52,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: EsportsColors.accentCyan.withValues(alpha: 0.12),
                      border: Border.all(
                        color: EsportsColors.accentCyan.withValues(alpha: 0.4),
                      ),
                    ),
                    child: const Icon(
                      Icons.shield_outlined,
                      color: EsportsColors.accentCyan,
                      size: 26,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'ESPORTS SECURITY GATE',
                    style: EsportsTypography.mono(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: EsportsColors.accentCyan,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Chưa kết nối dịch vụ.\nDữ liệu tài khoản, ví và giải đấu chỉ được hiển thị sau khi API xác thực. Không có giao dịch nào được thực hiện.',
                    textAlign: TextAlign.center,
                    style: EsportsTypography.bodyMedium.copyWith(
                      color: EsportsColors.textSecondary,
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (_feedbackMessage != null) ...[
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: (_isError ? EsportsColors.stateDanger : EsportsColors.stateSuccess)
                            .withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(
                          color: (_isError ? EsportsColors.stateDanger : EsportsColors.stateSuccess)
                              .withValues(alpha: 0.45),
                        ),
                      ),
                      child: Text(
                        _feedbackMessage!,
                        style: EsportsTypography.caption.copyWith(
                          color: _isError ? EsportsColors.stateDanger : EsportsColors.stateSuccess,
                        ),
                        textAlign: TextAlign.center,
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (_isRegisterMode) ...[
                    TextField(
                      controller: _usernameController,
                      style: EsportsTypography.bodyMedium,
                      decoration: const InputDecoration(
                        labelText: 'Tên tuyển thủ (Username)',
                        prefixIcon: Icon(Icons.badge_outlined, size: 18),
                        isDense: true,
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  TextField(
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    style: EsportsTypography.bodyMedium,
                    decoration: const InputDecoration(
                      labelText: 'Email tài khoản',
                      prefixIcon: Icon(Icons.alternate_email, size: 18),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _passwordController,
                    obscureText: true,
                    style: EsportsTypography.bodyMedium,
                    decoration: const InputDecoration(
                      labelText: 'Mật khẩu',
                      prefixIcon: Icon(Icons.lock_outline, size: 18),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: _isSubmitting ? null : _handleAuthSubmit,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: EsportsColors.accentCyan,
                        foregroundColor: EsportsColors.bgCanvas,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                      ),
                      child: Text(
                        _isSubmitting
                            ? 'ĐANG XÁC THỰC...'
                            : (_isRegisterMode ? 'ĐĂNG KÝ TÀI KHOẢN' : 'ĐĂNG NHẬP API THẬT'),
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      TextButton(
                        onPressed: () {
                          setState(() {
                            _isRegisterMode = !_isRegisterMode;
                            _feedbackMessage = null;
                          });
                        },
                        child: Text(
                          _isRegisterMode ? 'Đã có tài khoản? Đăng nhập' : 'Tạo tài khoản mới',
                          style: EsportsTypography.caption.copyWith(color: EsportsColors.accentCyan),
                        ),
                      ),
                      if (!kReleaseMode)
                        TextButton(
                          onPressed: () => runtimeSession.enterDemoPreview(),
                          child: Text(
                            'Xem bản Demo cục bộ',
                            style: EsportsTypography.caption.copyWith(color: EsportsColors.stateWarning),
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
