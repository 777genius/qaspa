import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:pool_dashboard/main.dart' as app;

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  group('Pool Dashboard E2E Tests', () {
    testWidgets('complete app flow test', (tester) async {
      // Start the app once
      app.main();
      await tester.pump(const Duration(seconds: 3));
      await tester.pump(const Duration(milliseconds: 500));

      // === Test 1: Dashboard loads ===
      expect(find.text('Dashboard'), findsWidgets);
      expect(find.text('Pool Statistics'), findsOneWidget);
      expect(find.text('Pool Hashrate'), findsOneWidget);
      expect(find.text('Connected Miners'), findsOneWidget);
      expect(find.text('Blocks Found'), findsOneWidget);
      expect(find.text('Share Rate'), findsOneWidget);
      expect(find.text('System Health'), findsOneWidget);
      expect(find.text('Node Connection'), findsOneWidget);
      expect(find.text('Database'), findsOneWidget);

      // === Test 2: Refresh button works ===
      final refreshButton = find.byIcon(Icons.refresh);
      expect(refreshButton, findsOneWidget);
      await tester.tap(refreshButton);
      await tester.pump(const Duration(seconds: 2));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.text('Pool Hashrate'), findsOneWidget);

      // === Test 3: Navigate to Miners ===
      await tester.tap(find.text('Miners').first);
      await tester.pump(const Duration(seconds: 2));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.textContaining('Miners'), findsWidgets);
      expect(find.text('All'), findsOneWidget);
      expect(find.text('Online'), findsOneWidget);
      expect(find.text('Offline'), findsOneWidget);

      // === Test 4: Miners filter works ===
      await tester.tap(find.text('Online'));
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 500));
      await tester.tap(find.text('Offline'));
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 500));
      await tester.tap(find.text('All'));
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 500));

      // === Test 5: Navigate to Blocks ===
      await tester.tap(find.text('Blocks').first);
      await tester.pump(const Duration(seconds: 2));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.text('Blocks'), findsWidgets);
      expect(find.text('Total'), findsOneWidget);

      // === Test 6: Navigate to Payouts ===
      await tester.tap(find.text('Payouts').first);
      await tester.pump(const Duration(seconds: 2));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.textContaining('Payouts'), findsWidgets);
      expect(find.text('Stealth'), findsOneWidget);
      expect(find.text('Regular'), findsOneWidget);

      // === Test 7: Navigate to Settings ===
      await tester.tap(find.text('Settings').first);
      await tester.pump(const Duration(seconds: 2));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.text('Settings'), findsWidgets);
      expect(find.text('Pool URL'), findsOneWidget);

      // === Test 8: Return to Dashboard ===
      await tester.tap(find.text('Dashboard').first);
      await tester.pump(const Duration(seconds: 2));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.text('Pool Hashrate'), findsOneWidget);
      expect(find.text('Pool Statistics'), findsOneWidget);
    });
  });
}
