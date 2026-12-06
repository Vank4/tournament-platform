import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:design_system/design_system.dart';

class AppScaffold extends StatelessWidget {
  final StatefulNavigationShell navigationShell;

  const AppScaffold({
    super.key,
    required this.navigationShell,
  });

  void _onTap(int index) {
    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: EsportsColors.surfaceZ1,
          border: Border(
            top: BorderSide(color: EsportsColors.border, width: 1),
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.4),
              blurRadius: 16,
              offset: const Offset(0, -4),
            ),
          ],
        ),
        child: NavigationBar(
          selectedIndex: navigationShell.currentIndex,
          onDestinationSelected: _onTap,
          backgroundColor: Colors.transparent,
          indicatorColor: EsportsColors.primaryCyan.withValues(alpha: 0.15),
          elevation: 0,
          labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.sports_esports_outlined, color: EsportsColors.textSecondary),
              selectedIcon: Icon(Icons.sports_esports, color: EsportsColors.accentPrimary),
              label: 'Giải đấu',
            ),
            NavigationDestination(
              icon: Icon(Icons.workspace_premium_outlined, color: EsportsColors.textSecondary),
              selectedIcon: Icon(Icons.workspace_premium, color: EsportsColors.accentSecondary),
              label: 'Mùa giải',
            ),
            NavigationDestination(
              icon: Icon(Icons.stadium_outlined, color: EsportsColors.textSecondary),
              selectedIcon: Icon(Icons.stadium, color: EsportsColors.accentPrimary),
              label: 'Trận đấu',
            ),
            NavigationDestination(
              icon: Icon(Icons.account_balance_wallet_outlined, color: EsportsColors.textSecondary),
              selectedIcon: Icon(Icons.account_balance_wallet, color: EsportsColors.rank1Gold),
              label: 'Ví V',
            ),
            NavigationDestination(
              icon: Icon(Icons.person_outline, color: EsportsColors.textSecondary),
              selectedIcon: Icon(Icons.person, color: EsportsColors.accentSecondary),
              label: 'Hồ sơ',
            ),
          ],
        ),
      ),
    );
  }
}
