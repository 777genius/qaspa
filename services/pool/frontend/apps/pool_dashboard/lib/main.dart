import 'dart:async';

import 'package:flutter/material.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:design_system/design_system.dart';
import 'package:go_router/go_router.dart';
import 'package:dashboard_presentation/dashboard_presentation.dart';
import 'package:miners_presentation/miners_presentation.dart';
import 'package:blocks_presentation/blocks_presentation.dart';
import 'package:payouts_presentation/payouts_presentation.dart';
import 'package:settings_presentation/settings_presentation.dart';
import 'package:miner_detail_presentation/miner_detail_presentation.dart';

import 'di/service_locator.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await sl.init();
  runApp(const PoolDashboardApp());
}

class PoolDashboardApp extends StatelessWidget {
  const PoolDashboardApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Pool Dashboard',
      debugShowCheckedModeBanner: false,
      theme: PoolTheme.light(),
      darkTheme: PoolTheme.dark(),
      themeMode: ThemeMode.system,
      routerConfig: _router,
    );
  }
}

final _router = GoRouter(
  initialLocation: '/',
  routes: [
    ShellRoute(
      builder: (context, state, child) => _AppShell(child: child),
      routes: [
        GoRoute(
          path: '/',
          name: 'dashboard',
          builder: (context, state) => DashboardPage(store: sl.dashboardStore),
        ),
        GoRoute(
          path: '/miners',
          name: 'miners',
          builder: (context, state) => MinersPage(store: sl.minersStore),
        ),
        GoRoute(
          path: '/miners/:address',
          name: 'miner-detail',
          pageBuilder: (context, state) => CustomTransitionPage(
            key: state.pageKey,
            child: MinerDetailPage(
              store: sl.minerDetailStore,
              address: state.pathParameters['address']!,
            ),
            transitionsBuilder: (context, animation, secondaryAnimation, child) {
              return FadeTransition(
                opacity: CurvedAnimation(
                  parent: animation,
                  curve: Curves.easeOut,
                ),
                child: SlideTransition(
                  position: Tween<Offset>(
                    begin: const Offset(0.05, 0),
                    end: Offset.zero,
                  ).animate(CurvedAnimation(
                    parent: animation,
                    curve: Curves.easeOutCubic,
                  )),
                  child: child,
                ),
              );
            },
          ),
        ),
        GoRoute(
          path: '/blocks',
          name: 'blocks',
          builder: (context, state) => BlocksPage(store: sl.blocksStore),
        ),
        GoRoute(
          path: '/payouts',
          name: 'payouts',
          builder: (context, state) => PayoutsPage(store: sl.payoutsStore),
        ),
        GoRoute(
          path: '/settings',
          name: 'settings',
          builder: (context, state) => SettingsPage(store: sl.settingsStore),
        ),
      ],
    ),
  ],
);

class _AppShell extends StatefulWidget {
  final Widget child;

  const _AppShell({required this.child});

  @override
  State<_AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<_AppShell> {
  late StreamSubscription<List<ConnectivityResult>> _connectivitySubscription;
  bool _isOffline = false;
  bool _showRestoredBanner = false;

  @override
  void initState() {
    super.initState();
    _connectivitySubscription = Connectivity().onConnectivityChanged.listen(_onConnectivityChanged);
    _checkInitialConnectivity();
  }

  @override
  void dispose() {
    _connectivitySubscription.cancel();
    super.dispose();
  }

  Future<void> _checkInitialConnectivity() async {
    final result = await Connectivity().checkConnectivity();
    setState(() {
      _isOffline = result.contains(ConnectivityResult.none);
    });
  }

  void _onConnectivityChanged(List<ConnectivityResult> results) {
    final wasOffline = _isOffline;
    final isNowOffline = results.contains(ConnectivityResult.none);

    setState(() {
      _isOffline = isNowOffline;
      if (wasOffline && !isNowOffline) {
        _showRestoredBanner = true;
        Future.delayed(const Duration(seconds: 3), () {
          if (mounted) {
            setState(() => _showRestoredBanner = false);
          }
        });
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final isDesktop = context.isDesktop;

    Widget content;
    if (isDesktop) {
      content = Scaffold(
        body: Row(
          children: [
            const _NavigationRail(),
            const VerticalDivider(width: 1),
            Expanded(child: widget.child),
          ],
        ),
      );
    } else {
      content = Scaffold(
        body: widget.child,
        bottomNavigationBar: const _BottomNavigation(),
      );
    }

    return Column(
      children: [
        if (_isOffline) const OfflineBanner(),
        if (_showRestoredBanner) const OnlineBanner(),
        Expanded(child: content),
      ],
    );
  }
}

class _NavigationRail extends StatelessWidget {
  const _NavigationRail();

  @override
  Widget build(BuildContext context) {
    final location = GoRouterState.of(context).uri.toString();
    final selectedIndex = _getSelectedIndex(location);

    return NavigationRail(
      selectedIndex: selectedIndex,
      onDestinationSelected: (index) => _onDestinationSelected(context, index),
      labelType: NavigationRailLabelType.all,
      leading: Padding(
        padding: const EdgeInsets.all(16),
        child: Text(
          'Pool',
          style: Theme.of(context).textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.bold,
                color: PoolColors.primary,
              ),
        ),
      ),
      destinations: const [
        NavigationRailDestination(
          icon: Icon(Icons.dashboard_outlined),
          selectedIcon: Icon(Icons.dashboard),
          label: Text('Dashboard'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.people_outlined),
          selectedIcon: Icon(Icons.people),
          label: Text('Miners'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.view_in_ar_outlined),
          selectedIcon: Icon(Icons.view_in_ar),
          label: Text('Blocks'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.payments_outlined),
          selectedIcon: Icon(Icons.payments),
          label: Text('Payouts'),
        ),
        NavigationRailDestination(
          icon: Icon(Icons.settings_outlined),
          selectedIcon: Icon(Icons.settings),
          label: Text('Settings'),
        ),
      ],
    );
  }
}

class _BottomNavigation extends StatelessWidget {
  const _BottomNavigation();

  @override
  Widget build(BuildContext context) {
    final location = GoRouterState.of(context).uri.toString();
    final selectedIndex = _getSelectedIndex(location);

    return NavigationBar(
      selectedIndex: selectedIndex,
      onDestinationSelected: (index) => _onDestinationSelected(context, index),
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.dashboard_outlined),
          selectedIcon: Icon(Icons.dashboard),
          label: 'Dashboard',
        ),
        NavigationDestination(
          icon: Icon(Icons.people_outlined),
          selectedIcon: Icon(Icons.people),
          label: 'Miners',
        ),
        NavigationDestination(
          icon: Icon(Icons.view_in_ar_outlined),
          selectedIcon: Icon(Icons.view_in_ar),
          label: 'Blocks',
        ),
        NavigationDestination(
          icon: Icon(Icons.payments_outlined),
          selectedIcon: Icon(Icons.payments),
          label: 'Payouts',
        ),
        NavigationDestination(
          icon: Icon(Icons.settings_outlined),
          selectedIcon: Icon(Icons.settings),
          label: 'Settings',
        ),
      ],
    );
  }
}

int _getSelectedIndex(String location) {
  if (location.startsWith('/miners')) return 1;
  if (location.startsWith('/blocks')) return 2;
  if (location.startsWith('/payouts')) return 3;
  if (location.startsWith('/settings')) return 4;
  return 0;
}

void _onDestinationSelected(BuildContext context, int index) {
  switch (index) {
    case 0:
      context.go('/');
    case 1:
      context.go('/miners');
    case 2:
      context.go('/blocks');
    case 3:
      context.go('/payouts');
    case 4:
      context.go('/settings');
  }
}
