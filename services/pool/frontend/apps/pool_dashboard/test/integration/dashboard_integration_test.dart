import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:pool_domain/pool_domain.dart';
import 'package:dashboard_presentation/dashboard_presentation.dart';
import 'package:dashboard_domain/dashboard_domain.dart';
import 'package:pool_data/pool_data.dart';

class MockPoolApiDatasource extends Mock implements PoolApiDatasource {}

void main() {
  late MockPoolApiDatasource mockDatasource;
  late GetPoolStatsUseCase getPoolStatsUseCase;
  late GetHealthStatusUseCase getHealthStatusUseCase;
  late DashboardStore store;

  setUp(() {
    mockDatasource = MockPoolApiDatasource();
    getPoolStatsUseCase = GetPoolStatsUseCase(mockDatasource);
    getHealthStatusUseCase = GetHealthStatusUseCase(mockDatasource);
    store = DashboardStore(
      getPoolStatsUseCase: getPoolStatsUseCase,
      getHealthStatusUseCase: getHealthStatusUseCase,
    );
  });

  group('Dashboard Integration Tests', () {
    testWidgets('displays loading indicator initially', (tester) async {
      // Setup - never complete the future (no pending timer)
      final statsCompleter = Completer<PoolStats>();
      final healthCompleter = Completer<HealthStatus>();

      when(() => mockDatasource.getStats()).thenAnswer(
        (_) => statsCompleter.future,
      );
      when(() => mockDatasource.getHealth()).thenAnswer(
        (_) => healthCompleter.future,
      );

      await tester.pumpWidget(
        MaterialApp(home: DashboardPage(store: store)),
      );

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
    });

    testWidgets('displays pool stats when data loads', (tester) async {
      final testStats = PoolStats(
        hashrate: 1500000000,
        connectedMiners: 5,
        activeWorkers: 8,
        blocksFound: 10,
        blocksConfirmed: 7,
        totalPaid: '50000000000',
        sharesAccepted: 1000,
        sharesRejected: 10,
        currentDaaScore: '123456',
        nodeConnected: true,
        nodeSynced: true,
        uptime: 3600000,
      );

      final testHealth = HealthStatus(
        status: HealthState.healthy,
        uptime: 3600000,
        version: '0.1.0',
        checks: HealthChecks(
          node: HealthCheck(status: CheckStatus.ok, message: 'Node synced', latencyMs: 5),
          database: HealthCheck(status: CheckStatus.ok, message: 'Connected', latencyMs: 10),
          redis: HealthCheck(status: CheckStatus.ok, message: 'Connected', latencyMs: 2),
          templates: HealthCheck(status: CheckStatus.ok, message: 'daaScore: 123456', latencyMs: 1),
        ),
      );

      when(() => mockDatasource.getStats()).thenAnswer((_) async => testStats);
      when(() => mockDatasource.getHealth()).thenAnswer((_) async => testHealth);

      await tester.pumpWidget(
        MaterialApp(home: DashboardPage(store: store)),
      );

      // Wait for data to load
      await tester.pumpAndSettle();

      // Verify stats are displayed
      expect(find.text('5'), findsWidgets); // Connected miners
      expect(find.text('10'), findsWidgets); // Blocks found
    });

    testWidgets('displays error view when API fails', (tester) async {
      when(() => mockDatasource.getStats()).thenThrow(Exception('API Error'));
      when(() => mockDatasource.getHealth()).thenThrow(Exception('API Error'));

      await tester.pumpWidget(
        MaterialApp(home: DashboardPage(store: store)),
      );

      await tester.pumpAndSettle();

      expect(find.text('Failed to load dashboard'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
    });

    testWidgets('refresh button triggers data reload', (tester) async {
      final testStats = PoolStats(
        hashrate: 0,
        connectedMiners: 0,
        activeWorkers: 0,
        blocksFound: 0,
        blocksConfirmed: 0,
        totalPaid: '0',
        sharesAccepted: 0,
        sharesRejected: 0,
        currentDaaScore: '0',
        nodeConnected: true,
        nodeSynced: true,
        uptime: 0,
      );

      final testHealth = HealthStatus(
        status: HealthState.healthy,
        uptime: 0,
        version: '0.1.0',
        checks: HealthChecks(
          node: HealthCheck(status: CheckStatus.ok, message: '', latencyMs: 0),
          database: HealthCheck(status: CheckStatus.ok, message: '', latencyMs: 0),
          redis: HealthCheck(status: CheckStatus.ok, message: '', latencyMs: 0),
          templates: HealthCheck(status: CheckStatus.ok, message: '', latencyMs: 0),
        ),
      );

      when(() => mockDatasource.getStats()).thenAnswer((_) async => testStats);
      when(() => mockDatasource.getHealth()).thenAnswer((_) async => testHealth);

      await tester.pumpWidget(
        MaterialApp(home: DashboardPage(store: store)),
      );

      await tester.pumpAndSettle();

      // Tap refresh button
      await tester.tap(find.byIcon(Icons.refresh));
      await tester.pumpAndSettle();

      // Verify getStats was called twice (initial + refresh)
      verify(() => mockDatasource.getStats()).called(2);
    });
  });
}
