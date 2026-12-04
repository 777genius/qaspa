import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:miners_presentation/miners_presentation.dart';
import 'package:miners_domain/miners_domain.dart';
import 'package:pool_data/pool_data.dart';

class MockPoolApiDatasource extends Mock implements PoolApiDatasource {}

void main() {
  late MockPoolApiDatasource mockDatasource;
  late GetMinersUseCase getMinersUseCase;
  late MinersStore store;

  setUp(() {
    mockDatasource = MockPoolApiDatasource();
    getMinersUseCase = GetMinersUseCase(mockDatasource);
    store = MinersStore(getMinersUseCase: getMinersUseCase);
  });

  group('Miners Integration Tests', () {
    testWidgets('displays loading indicator initially', (tester) async {
      final completer = Completer<Map<String, dynamic>>();

      when(() => mockDatasource.getMiners(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            filter: any(named: 'filter'),
            sortBy: any(named: 'sortBy'),
            sortOrder: any(named: 'sortOrder'),
          )).thenAnswer((_) => completer.future);

      await tester.pumpWidget(
        MaterialApp(home: MinersPage(store: store)),
      );

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
    });

    testWidgets('displays miners list when data loads', (tester) async {
      final testMinersResponse = {
        'miners': [
          {
            'id': 'miner1',
            'workerName': 'Worker1',
            'balance': '1000000000',
            'totalPaid': '5000000000',
            'totalEarned': '6000000000',
            'isStealth': false,
            'payoutAddress': 'qdev:qr123...',
            'firstSeenAt': '2024-01-01T00:00:00Z',
            'lastShareAt': '2024-01-15T12:00:00Z',
            'isOnline': true,
            'shares24h': 100,
          },
          {
            'id': 'miner2',
            'workerName': 'Worker2',
            'balance': '500000000',
            'totalPaid': '2000000000',
            'totalEarned': '2500000000',
            'isStealth': true,
            'payoutAddress': null,
            'firstSeenAt': '2024-01-02T00:00:00Z',
            'lastShareAt': '2024-01-14T10:00:00Z',
            'isOnline': false,
            'shares24h': 50,
          },
        ],
        'total': 2,
        'page': 1,
        'limit': 50,
        'totalPages': 1,
      };

      when(() => mockDatasource.getMiners(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            filter: any(named: 'filter'),
            sortBy: any(named: 'sortBy'),
            sortOrder: any(named: 'sortOrder'),
          )).thenAnswer((_) async => testMinersResponse);

      await tester.pumpWidget(
        MaterialApp(home: MinersPage(store: store)),
      );

      await tester.pumpAndSettle();

      // Verify miners are displayed
      expect(find.text('Worker1'), findsOneWidget);
      expect(find.text('Worker2'), findsOneWidget);
      expect(find.text('Miners (2)'), findsOneWidget);
    });

    testWidgets('displays empty state when no miners', (tester) async {
      final emptyResponse = {
        'miners': <dynamic>[],
        'total': 0,
        'page': 1,
        'limit': 50,
        'totalPages': 0,
      };

      when(() => mockDatasource.getMiners(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            filter: any(named: 'filter'),
            sortBy: any(named: 'sortBy'),
            sortOrder: any(named: 'sortOrder'),
          )).thenAnswer((_) async => emptyResponse);

      await tester.pumpWidget(
        MaterialApp(home: MinersPage(store: store)),
      );

      await tester.pumpAndSettle();

      expect(find.text('No miners found'), findsOneWidget);
    });

    testWidgets('filter buttons work correctly', (tester) async {
      final testMinersResponse = {
        'miners': <dynamic>[],
        'total': 0,
        'page': 1,
        'limit': 50,
        'totalPages': 0,
      };

      when(() => mockDatasource.getMiners(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            filter: any(named: 'filter'),
            sortBy: any(named: 'sortBy'),
            sortOrder: any(named: 'sortOrder'),
          )).thenAnswer((_) async => testMinersResponse);

      await tester.pumpWidget(
        MaterialApp(home: MinersPage(store: store)),
      );

      await tester.pumpAndSettle();

      // Verify filter buttons exist
      expect(find.text('All'), findsOneWidget);
      expect(find.text('Online'), findsOneWidget);
      expect(find.text('Offline'), findsOneWidget);
    });
  });
}
