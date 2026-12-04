import 'package:flutter/material.dart';
import 'skeleton_loader.dart';

class SkeletonStatsCard extends StatelessWidget {
  const SkeletonStatsCard({super.key});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const SkeletonBox(width: 80, height: 28, borderRadius: 14),
                const SizedBox(width: 8),
                const SkeletonBox(width: 70, height: 28, borderRadius: 14),
              ],
            ),
            const SizedBox(height: 24),
            Wrap(
              spacing: 24,
              runSpacing: 16,
              children: List.generate(6, (index) => const SkeletonStatItem()),
            ),
          ],
        ),
      ),
    );
  }
}

class SkeletonStatItem extends StatelessWidget {
  const SkeletonStatItem({super.key});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 150,
      child: Row(
        children: [
          const SkeletonCircle(size: 20),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SkeletonBox(width: 80, height: 12),
              const SizedBox(height: 6),
              const SkeletonBox(width: 60, height: 16),
            ],
          ),
        ],
      ),
    );
  }
}

class SkeletonChart extends StatelessWidget {
  const SkeletonChart({super.key});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const SkeletonBox(width: 120, height: 20),
                const SkeletonBox(width: 180, height: 36, borderRadius: 18),
              ],
            ),
            const SizedBox(height: 24),
            const SkeletonBox(width: double.infinity, height: 200, borderRadius: 12),
          ],
        ),
      ),
    );
  }
}
