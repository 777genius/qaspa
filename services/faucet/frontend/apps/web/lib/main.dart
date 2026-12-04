import 'package:flutter/material.dart';

void main() {
  runApp(const FaucetApp());
}

/// Placeholder Faucet application.
/// Will be replaced with full implementation in Iteration 8.
class FaucetApp extends StatelessWidget {
  const FaucetApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Qaspa Faucet',
      theme: ThemeData.dark(),
      home: const Scaffold(
        body: Center(
          child: Text('Qaspa Faucet - Coming Soon'),
        ),
      ),
    );
  }
}
