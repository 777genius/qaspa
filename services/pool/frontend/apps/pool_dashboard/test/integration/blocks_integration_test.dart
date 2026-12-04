import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';
import 'package:blocks_presentation/blocks_presentation.dart';
import 'package:blocks_domain/blocks_domain.dart';
import 'package:pool_data/pool_data.dart';

class MockPoolApiDatasource extends Mock implements PoolApiDatasource {}

void main() {
  late MockPoolApiDatasource mockDatasource;
  late GetBlocksUseCase getBlocksUseCase;
  late BlocksStore store;

  setUp(() {
    mockDatasource = MockPoolApiDatasource();
    getBlocksUseCase = GetBlocksUseCase(mockDatasource);
    store = BlocksStore(getBlocksUseCase: getBlocksUseCase);
  });

  group('Blocks Integration Tests', () {
    testWidgets('displays loading indicator initially', (tester) async {
      final completer = Completer<Map<String, dynamic>>();

      when(() => mockDatasource.getBlocks(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            status: any(named: 'status'),
            minerId: any(named: 'minerId'),
          )).thenAnswer((_) => completer.future);

      await tester.pumpWidget(
        MaterialApp(home: BlocksPage(store: store)),
      );

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
    });

    testWidgets('displays blocks list when data loads', (tester) async {
      final testBlocksResponse = {
        'blocks': [
          {
            'id': 1,
            'hash': 'abc123def456...',
            'daaScore': '100000',
            'blueScore': '99000',
            'minerId': 'miner1',
            'workerName': 'Worker1',
            'reward': '50000000000',
            'fees': '1000000',
            'status': 'CONFIRMED',
            'confirmations': 100,
            'foundAt': '2024-01-15T12:00:00Z',
            'confirmedAt': '2024-01-15T12:10:00Z',
          },
          {
            'id': 2,
            'hash': 'xyz789abc123...',
            'daaScore': '100001',
            'blueScore': '99001',
            'minerId': 'miner2',
            'workerName': 'Worker2',
            'reward': '50000000000',
            'fees': '500000',
            'status': 'PENDING',
            'confirmations': 5,
            'foundAt': '2024-01-15T13:00:00Z',
            'confirmedAt': null,
          },
        ],
        'total': 2,
        'page': 1,
        'limit': 50,
        'totalPages': 1,
        'stats': {
          'total': 2,
          'pending': 1,
          'confirmed': 1,
          'orphaned': 0,
        },
      };

      when(() => mockDatasource.getBlocks(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            status: any(named: 'status'),
            minerId: any(named: 'minerId'),
          )).thenAnswer((_) async => testBlocksResponse);

      await tester.pumpWidget(
        MaterialApp(home: BlocksPage(store: store)),
      );

      await tester.pumpAndSettle();

      // Verify blocks are displayed
      expect(find.text('CONFIRMED'), findsOneWidget);
      expect(find.text('PENDING'), findsOneWidget);
    });

    testWidgets('displays empty state when no blocks', (tester) async {
      final emptyResponse = {
        'blocks': <dynamic>[],
        'total': 0,
        'page': 1,
        'limit': 50,
        'totalPages': 0,
        'stats': {
          'total': 0,
          'pending': 0,
          'confirmed': 0,
          'orphaned': 0,
        },
      };

      when(() => mockDatasource.getBlocks(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            status: any(named: 'status'),
            minerId: any(named: 'minerId'),
          )).thenAnswer((_) async => emptyResponse);

      await tester.pumpWidget(
        MaterialApp(home: BlocksPage(store: store)),
      );

      await tester.pumpAndSettle();

      expect(find.text('No blocks found'), findsOneWidget);
    });

    testWidgets('filter tabs exist', (tester) async {
      final emptyResponse = {
        'blocks': <dynamic>[],
        'total': 0,
        'page': 1,
        'limit': 50,
        'totalPages': 0,
        'stats': {
          'total': 0,
          'pending': 0,
          'confirmed': 0,
          'orphaned': 0,
        },
      };

      when(() => mockDatasource.getBlocks(
            page: any(named: 'page'),
            limit: any(named: 'limit'),
            status: any(named: 'status'),
            minerId: any(named: 'minerId'),
          )).thenAnswer((_) async => emptyResponse);

      await tester.pumpWidget(
        MaterialApp(home: BlocksPage(store: store)),
      );

      await tester.pumpAndSettle();

      // Verify filter tabs exist (may have duplicates with status chips)
      expect(find.text('All'), findsOneWidget);
      expect(find.text('Pending'), findsWidgets);
      expect(find.text('Confirmed'), findsWidgets);
    });
  });
}
