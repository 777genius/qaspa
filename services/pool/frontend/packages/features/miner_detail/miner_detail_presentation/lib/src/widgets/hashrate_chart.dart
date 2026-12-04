import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_mobx/flutter_mobx.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:intl/intl.dart';
import 'package:pool_domain/pool_domain.dart';
import '../stores/miner_detail_store.dart';

class HashrateChart extends StatelessWidget {
  final MinerDetailStore store;

  const HashrateChart({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            HashrateChartHeader(store: store),
            const SizedBox(height: 16),
            Observer(
              builder: (_) {
                if (store.isLoadingHistory) {
                  return const SizedBox(
                    height: 200,
                    child: Center(child: CircularProgressIndicator()),
                  );
                }

                final history = store.hashrateHistory;
                if (history == null || history.dataPoints.isEmpty) {
                  return const SizedBox(
                    height: 200,
                    child: Center(child: Text('No data available')),
                  );
                }

                return SizedBox(
                  height: 200,
                  child: HashrateLineChart(history: history),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class HashrateChartHeader extends StatelessWidget {
  final MinerDetailStore store;

  const HashrateChartHeader({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text('Hashrate History', style: Theme.of(context).textTheme.titleMedium),
        Observer(
          builder: (_) => SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: '1h', label: Text('1h')),
              ButtonSegment(value: '24h', label: Text('24h')),
              ButtonSegment(value: '7d', label: Text('7d')),
              ButtonSegment(value: '30d', label: Text('30d')),
            ],
            selected: {store.selectedPeriod},
            onSelectionChanged: (value) {
              HapticFeedback.selectionClick();
              store.loadHashrateHistory(value.first);
            },
          ),
        ),
      ],
    );
  }
}

class HashrateLineChart extends StatelessWidget {
  final HashrateHistory history;

  const HashrateLineChart({super.key, required this.history});

  @override
  Widget build(BuildContext context) {
    final spots = history.dataPoints.asMap().entries.map((entry) {
      return FlSpot(entry.key.toDouble(), entry.value.hashrate);
    }).toList();

    if (spots.isEmpty) {
      return const Center(child: Text('No data'));
    }

    return LineChart(
      LineChartData(
        gridData: const FlGridData(show: true, drawVerticalLine: false),
        titlesData: FlTitlesData(
          leftTitles: AxisTitles(
            sideTitles: SideTitles(
              showTitles: true,
              reservedSize: 60,
              getTitlesWidget: (value, meta) {
                return Text(
                  Hashrate(value).format(),
                  style: const TextStyle(fontSize: 10),
                );
              },
            ),
          ),
          bottomTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
          rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
          topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
        ),
        borderData: FlBorderData(show: false),
        lineTouchData: LineTouchData(
          enabled: true,
          touchCallback: (event, response) {
            if (event is FlTapUpEvent && response?.lineBarSpots != null) {
              HapticFeedback.lightImpact();
            }
          },
          touchTooltipData: LineTouchTooltipData(
            getTooltipColor: (_) => Theme.of(context).colorScheme.surfaceContainerHighest,
            tooltipRoundedRadius: 8,
            tooltipPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            getTooltipItems: (touchedSpots) {
              return touchedSpots.map((spot) {
                final pointIndex = spot.spotIndex;
                if (pointIndex >= history.dataPoints.length) return null;
                final point = history.dataPoints[pointIndex];
                return LineTooltipItem(
                  '${Hashrate(spot.y).format()}\n${_formatTime(point.timestamp)}',
                  TextStyle(
                    color: Theme.of(context).colorScheme.onSurface,
                    fontWeight: FontWeight.w500,
                    fontSize: 12,
                  ),
                );
              }).toList();
            },
          ),
          handleBuiltInTouches: true,
          getTouchedSpotIndicator: (barData, spotIndexes) {
            return spotIndexes.map((index) {
              return TouchedSpotIndicatorData(
                const FlLine(color: Colors.transparent),
                FlDotData(
                  show: true,
                  getDotPainter: (spot, percent, barData, index) {
                    return FlDotCirclePainter(
                      radius: 6,
                      color: Theme.of(context).colorScheme.primary,
                      strokeWidth: 2,
                      strokeColor: Theme.of(context).colorScheme.surface,
                    );
                  },
                ),
              );
            }).toList();
          },
        ),
        lineBarsData: [
          LineChartBarData(
            spots: spots,
            isCurved: true,
            color: Theme.of(context).colorScheme.primary,
            barWidth: 2,
            dotData: const FlDotData(show: false),
            belowBarData: BarAreaData(
              show: true,
              color: Theme.of(context).colorScheme.primary.withAlpha(25),
            ),
          ),
        ],
      ),
    );
  }

  String _formatTime(String timestamp) {
    try {
      final date = DateTime.parse(timestamp);
      return DateFormat('MMM d, HH:mm').format(date);
    } catch (e) {
      return timestamp;
    }
  }
}
