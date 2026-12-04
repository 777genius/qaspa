import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:payouts_presentation/payouts_presentation.dart';
import 'package:payouts_domain/payouts_domain.dart';
import 'package:pool_data/pool_data.dart';

class MockPoolApiDatasource extends Mock implements PoolApiDatasource {}

void main() {
  late MockPoolApiDatasource mockDatasource;
  late GetPayoutsUseCase getPayoutsUseCase;
  late PayoutsStore store;

  setUp(() {
    mockDatasource = MockPoolApiDatasource();
    getPayoutsUseCase = GetPayoutsUseCase(mockDatasource);
    store = PayoutsStore(getPayoutsUseCase: getPayoutsUseCase);
  });

  group('Payouts Integration Tests', () {
    testWidgets('displays loading indicator initially', (tester) async {
      final completer = Completer<Map<String, dynamic>>();

      when(() => mockDatasource.getPayouts(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            status: any(named: 'status'),
            type: any(named: 'type'),
            minerId: any(named: 'minerId'),
          )).thenAnswer((_) => completer.future);

      await tester.pumpWidget(
        MaterialApp(home: PayoutsPage(store: store)),
      );

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
    });

    testWidgets('displays payouts list when data loads', (tester) async {
      final testPayoutsResponse = {
        'payouts': [
          {
            'id': 1,
            'type': 'regular',
            'minerId': 'miner1',
            'workerName': 'Worker1',
            'amount': '10000000000',
            'address': 'qdev:qr123...',
            'transactionId': 'tx123abc...',
            'blockHash': null,
            'status': 'CONFIRMED',
            'createdAt': '2024-01-15T12:00:00Z',
            'confirmedAt': '2024-01-15T12:05:00Z',
          },
          {
            'id': 2,
            'type': 'stealth',
            'minerId': 'miner2',
            'workerName': 'Worker2',
            'amount': '5000000000',
            'address': null,
            'transactionId': 'tx456def...',
            'blockHash': null,
            'status': 'PENDING',
            'createdAt': '2024-01-15T13:00:00Z',
            'confirmedAt': null,
          },
        ],
        'total': 2,
        'page': 1,
        'limit': 50,
        'totalPages': 1,
        'stats': {
          'pending': 1,
          'pendingAmount': '5000000000',
          'confirmed': 1,
          'confirmedAmount': '10000000000',
          'failed': 0,
        },
      };

      when(() => mockDatasource.getPayouts(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            status: any(named: 'status'),
            type: any(named: 'type'),
            minerId: any(named: 'minerId'),
          )).thenAnswer((_) async => testPayoutsResponse);

      await tester.pumpWidget(
        MaterialApp(home: PayoutsPage(store: store)),
      );

      await tester.pumpAndSettle();

      // Verify payouts are displayed
      expect(find.text('Worker1'), findsOneWidget);
      expect(find.text('Worker2'), findsOneWidget);
      expect(find.text('CONFIRMED'), findsOneWidget);
      expect(find.text('PENDING'), findsOneWidget);
    });

    testWidgets('displays empty state when no payouts', (tester) async {
      final emptyResponse = {
        'payouts': <dynamic>[],
        'total': 0,
        'page': 1,
        'limit': 50,
        'totalPages': 0,
        'stats': {
          'pending': 0,
          'pendingAmount': '0',
          'confirmed': 0,
          'confirmedAmount': '0',
          'failed': 0,
        },
      };

      when(() => mockDatasource.getPayouts(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            status: any(named: 'status'),
            type: any(named: 'type'),
            minerId: any(named: 'minerId'),
          )).thenAnswer((_) async => emptyResponse);

      await tester.pumpWidget(
        MaterialApp(home: PayoutsPage(store: store)),
      );

      await tester.pumpAndSettle();

      expect(find.text('No payouts found'), findsOneWidget);
    });

    testWidgets('type filter buttons exist', (tester) async {
      final emptyResponse = {
        'payouts': <dynamic>[],
        'total': 0,
        'page': 1,
        'limit': 50,
        'totalPages': 0,
        'stats': {
          'pending': 0,
          'pendingAmount': '0',
          'confirmed': 0,
          'confirmedAmount': '0',
          'failed': 0,
        },
      };

      when(() => mockDatasource.getPayouts(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            status: any(named: 'status'),
            type: any(named: 'type'),
            minerId: any(named: 'minerId'),
          )).thenAnswer((_) async => emptyResponse);

      await tester.pumpWidget(
        MaterialApp(home: PayoutsPage(store: store)),
      );

      await tester.pumpAndSettle();

      // Verify type filter buttons exist
      expect(find.text('All'), findsOneWidget);
      expect(find.text('Stealth'), findsOneWidget);
      expect(find.text('Regular'), findsOneWidget);
    });
  });
}
