import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' show NumberFormat;

import '../../shared/widgets/states.dart';
import '../orders/data/orders_api.dart';
import '../orders/order_status.dart';
import 'dashboard_metrics.dart';
import 'data/dashboard_api.dart';

final _money = NumberFormat.currency(
  locale: 'es_VE',
  symbol: r'$',
  decimalDigits: 2,
);

/// Chart colour shared with the web heat grid (indigo), lightened for dark
/// surfaces so the cells stay readable on graphite.
Color _chartColor(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark
    ? const Color(0xFF818CF8)
    : const Color(0xFF4F46E5);

class DashboardPage extends ConsumerStatefulWidget {
  const DashboardPage({super.key});

  @override
  ConsumerState<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends ConsumerState<DashboardPage> {
  bool _lineView = false;

  @override
  Widget build(BuildContext context) {
    final dashboard = ref.watch(dashboardProvider);

    return dashboard.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) => ErrorRetry(
        message: '$error',
        onRetry: () => ref.invalidate(dashboardProvider),
      ),
      data: (data) => RefreshIndicator(
        onRefresh: () async => ref.invalidate(dashboardProvider),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
          children: [
            _KpiGrid(data: data),
            const SizedBox(height: 16),
            _SalesChartCard(
              heat: data.heat,
              lineView: _lineView,
              onViewChanged: (line) => setState(() => _lineView = line),
            ),
            const SizedBox(height: 16),
            _ReceivablesCard(items: data.receivables),
            const SizedBox(height: 12),
            _PayablesCard(items: data.payables),
            if (data.hasOrders) ...[
              const SizedBox(height: 12),
              _OrdersCard(orders: data.recentOrders),
            ],
          ],
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// KPIs
// ---------------------------------------------------------------------------

enum _KpiTone { neutral, incoming, outgoing }

class _Kpi {
  const _Kpi({
    required this.label,
    required this.value,
    required this.sub,
    this.deltaPct,
    this.hero = false,
    this.tone = _KpiTone.neutral,
  });

  final String label;
  final String value;
  final String sub;
  final double? deltaPct;
  final bool hero;
  final _KpiTone tone;
}

String _plural(int count, String singular, String plural) =>
    '$count $singular${count == 1 ? '' : plural}';

class _KpiGrid extends StatelessWidget {
  const _KpiGrid({required this.data});

  final DashboardData data;

  @override
  Widget build(BuildContext context) {
    final kpis = <_Kpi>[
      _Kpi(
        label: 'Ventas hoy',
        value: _money.format(data.todayUSD),
        sub:
            '${_plural(data.todayCount, 'venta', 's')} · vs ayer',
        deltaPct: data.deltaPct,
        hero: true,
      ),
      _Kpi(
        label: 'Cuentas por cobrar',
        value: _money.format(data.receivableTotal),
        sub:
            '${_plural(data.receivables.length, 'factura', 's')} abierta${data.receivables.length == 1 ? '' : 's'}',
        tone: _KpiTone.incoming,
      ),
      _Kpi(
        label: 'Cuentas por pagar',
        value: _money.format(data.payableTotal),
        sub:
            '${_plural(data.payables.length, 'factura', 's')} pendiente${data.payables.length == 1 ? '' : 's'}',
        tone: _KpiTone.outgoing,
      ),
      if (data.hasOrders)
        _Kpi(
          label: 'Pedidos pendientes',
          value: '${data.pendingOrders}',
          sub: 'En la bandeja',
        ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        const gap = 12.0;
        final width = (constraints.maxWidth - gap) / 2;
        return Wrap(
          spacing: gap,
          runSpacing: gap,
          children: [
            for (final kpi in kpis)
              SizedBox(width: width, child: _KpiCard(kpi: kpi)),
          ],
        );
      },
    );
  }
}

class _KpiCard extends StatelessWidget {
  const _KpiCard({required this.kpi});

  final _Kpi kpi;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final isDark = theme.brightness == Brightness.dark;
    final hero = kpi.hero;
    final background = hero ? scheme.secondary : scheme.surface;
    final muted = hero
        ? scheme.onSecondary.withValues(alpha: 0.72)
        : scheme.onSurfaceVariant;

    final valueColor = hero
        ? scheme.onSecondary
        : switch (kpi.tone) {
            _KpiTone.incoming =>
              isDark ? const Color(0xFF34D399) : const Color(0xFF128454),
            _KpiTone.outgoing =>
              isDark ? const Color(0xFFFB7185) : const Color(0xFFC63749),
            _KpiTone.neutral => scheme.onSurface,
          };

    final delta = kpi.deltaPct;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
        border: hero ? null : Border.all(color: scheme.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            kpi.label.toUpperCase(),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 10,
              letterSpacing: 1.0,
              fontWeight: FontWeight.w700,
              color: muted,
            ),
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Flexible(
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Text(
                    kpi.value,
                    maxLines: 1,
                    style: TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                      height: 1.05,
                      color: valueColor,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
              ),
              if (delta != null) ...[
                const SizedBox(width: 6),
                Padding(
                  padding: const EdgeInsets.only(bottom: 1),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        delta >= 0
                            ? Icons.trending_up_rounded
                            : Icons.trending_down_rounded,
                        size: 13,
                        color: hero
                            ? (delta >= 0
                                  ? const Color(0xFF6EE7B7)
                                  : const Color(0xFFFDA4AF))
                            : (delta >= 0
                                  ? (isDark
                                        ? const Color(0xFF34D399)
                                        : const Color(0xFF128454))
                                  : (isDark
                                        ? const Color(0xFFFB7185)
                                        : const Color(0xFFC63749))),
                      ),
                      Text(
                        '${delta >= 0 ? '+' : ''}${delta.toStringAsFixed(1)}%',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          fontFeatures: const [FontFeature.tabularFigures()],
                          color: hero
                              ? (delta >= 0
                                    ? const Color(0xFF6EE7B7)
                                    : const Color(0xFFFDA4AF))
                              : (delta >= 0
                                    ? (isDark
                                          ? const Color(0xFF34D399)
                                          : const Color(0xFF128454))
                                    : (isDark
                                          ? const Color(0xFFFB7185)
                                          : const Color(0xFFC63749))),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 6),
          Text(
            kpi.sub,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 11, color: muted),
          ),
        ],
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Sales chart (grid ↔ line)
// ---------------------------------------------------------------------------

class _SalesChartCard extends StatelessWidget {
  const _SalesChartCard({
    required this.heat,
    required this.lineView,
    required this.onViewChanged,
  });

  final WeekHeat heat;
  final bool lineView;
  final ValueChanged<bool> onViewChanged;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    return Card(
      margin: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 10, 8),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Ventas por día',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'últimas 4 semanas',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                _ChartViewToggle(
                  lineView: lineView,
                  onChanged: onViewChanged,
                ),
              ],
            ),
          ),
          Divider(
            height: 1,
            color: scheme.outlineVariant.withValues(alpha: 0.5),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: lineView
                ? _SalesLineChart(
                    values: heat.series,
                    weekLabels: heat.labels,
                  )
                : _SalesHeatGrid(heat: heat),
          ),
        ],
      ),
    );
  }
}

class _ChartViewToggle extends StatelessWidget {
  const _ChartViewToggle({required this.lineView, required this.onChanged});

  final bool lineView;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: scheme.outlineVariant),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _toggle(
            context,
            key: const Key('sales-view-grid'),
            icon: Icons.grid_view_rounded,
            tooltip: 'Cuadritos',
            selected: !lineView,
            onTap: () => onChanged(false),
          ),
          _toggle(
            context,
            key: const Key('sales-view-line'),
            icon: Icons.show_chart_rounded,
            tooltip: 'Gráfico lineal',
            selected: lineView,
            onTap: () => onChanged(true),
          ),
        ],
      ),
    );
  }

  Widget _toggle(
    BuildContext context, {
    required Key key,
    required IconData icon,
    required String tooltip,
    required bool selected,
    required VoidCallback onTap,
  }) {
    final scheme = Theme.of(context).colorScheme;
    return IconButton(
      key: key,
      tooltip: tooltip,
      onPressed: onTap,
      icon: Icon(icon, size: 18),
      style: IconButton.styleFrom(
        minimumSize: const Size(36, 36),
        padding: const EdgeInsets.all(6),
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        backgroundColor: selected ? scheme.secondary : Colors.transparent,
        foregroundColor: selected
            ? scheme.onSecondary
            : scheme.onSurfaceVariant,
      ),
    );
  }
}

class _SalesHeatGrid extends StatelessWidget {
  const _SalesHeatGrid({required this.heat});

  final WeekHeat heat;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final muted = scheme.onSurfaceVariant;
    final chartColor = _chartColor(context);

    return Column(
      key: const Key('sales-heat-grid'),
      children: [
        Row(
          children: [
            const SizedBox(width: 40),
            for (final weekday in heat.weekdays)
              Expanded(
                child: Center(
                  child: Text(
                    weekday,
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w600,
                      color: muted,
                    ),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 4),
        for (var w = 0; w < heat.cells.length; w += 1)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Row(
              children: [
                SizedBox(
                  width: 40,
                  child: Align(
                    alignment: Alignment.centerRight,
                    child: Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: Text(
                        heat.labels[w],
                        style: TextStyle(
                          fontSize: 10,
                          color: muted,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ),
                  ),
                ),
                for (var d = 0; d < 7; d += 1)
                  Expanded(
                    child: Padding(
                      padding: EdgeInsets.only(left: d == 0 ? 0 : 3),
                      child: _HeatCell(
                        value: heat.cells[w][d],
                        max: heat.max,
                        color: chartColor,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        const SizedBox(height: 14),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'VENTAS',
              style: TextStyle(
                fontSize: 10,
                letterSpacing: 1.0,
                fontWeight: FontWeight.w700,
                color: muted,
              ),
            ),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  '0',
                  style: TextStyle(fontSize: 10, color: muted),
                ),
                const SizedBox(width: 6),
                for (final opacity in const [0.08, 0.25, 0.45, 0.68, 0.9])
                  Container(
                    width: 14,
                    height: 12,
                    color: chartColor.withValues(alpha: opacity),
                  ),
                const SizedBox(width: 6),
                Text(
                  '${heat.max}',
                  style: TextStyle(fontSize: 10, color: muted),
                ),
              ],
            ),
          ],
        ),
      ],
    );
  }
}

class _HeatCell extends StatelessWidget {
  const _HeatCell({
    required this.value,
    required this.max,
    required this.color,
  });

  final int? value;
  final int max;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final count = value;
    if (count == null) {
      return Container(
        height: 34,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(4),
          border: Border.all(
            color: scheme.outlineVariant.withValues(alpha: 0.7),
          ),
        ),
      );
    }
    final ratio = count / max;
    final opacity = count == 0 ? 0.04 : 0.18 + ratio * 0.74;
    final onDark = count > 0 && ratio > 0.55;
    return Container(
      height: 34,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: color.withValues(alpha: opacity.clamp(0.0, 1.0)),
        borderRadius: BorderRadius.circular(4),
      ),
      child: Text(
        '$count',
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          fontFeatures: const [FontFeature.tabularFigures()],
          color: onDark
              ? Colors.white.withValues(alpha: 0.95)
              : scheme.onSurfaceVariant,
        ),
      ),
    );
  }
}

class _SalesLineChart extends StatelessWidget {
  const _SalesLineChart({required this.values, required this.weekLabels});

  final List<int> values;
  final List<String> weekLabels;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    if (values.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 24),
        child: Text(
          'Sin datos de ventas.',
          textAlign: TextAlign.center,
          style: TextStyle(color: scheme.onSurfaceVariant),
        ),
      );
    }
    return Column(
      key: const Key('sales-line-chart'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          height: 190,
          child: CustomPaint(
            painter: _SalesLinePainter(
              values: values,
              lineColor: _chartColor(context),
              gridColor: scheme.outlineVariant,
              labelColor: scheme.onSurfaceVariant,
            ),
          ),
        ),
        if (weekLabels.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 4, left: 20, right: 8),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                for (final label in weekLabels)
                  Text(
                    label.toUpperCase(),
                    style: TextStyle(
                      fontSize: 10,
                      letterSpacing: 1.0,
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}

class _SalesLinePainter extends CustomPainter {
  const _SalesLinePainter({
    required this.values,
    required this.lineColor,
    required this.gridColor,
    required this.labelColor,
  });

  final List<int> values;
  final Color lineColor;
  final Color gridColor;
  final Color labelColor;

  @override
  void paint(Canvas canvas, Size size) {
    const left = 28.0;
    const right = 12.0;
    const top = 14.0;
    const bottom = 26.0;
    final plotW = size.width - left - right;
    final plotH = size.height - top - bottom;
    var maxValue = 1;
    for (final value in values) {
      if (value > maxValue) maxValue = value;
    }

    final stepX = values.length > 1 ? plotW / (values.length - 1) : 0.0;
    final points = <Offset>[];
    for (var i = 0; i < values.length; i += 1) {
      final x = values.length == 1 ? left + plotW / 2 : left + i * stepX;
      final y = top + (1 - values[i] / maxValue) * plotH;
      points.add(Offset(x, y));
    }

    // Horizontal grid lines + y labels (max, half, 0).
    final gridValues = <num>{
      maxValue,
      (maxValue / 2).round(),
      0,
    }.toList();
    final gridPaint = Paint()
      ..color = gridColor.withValues(alpha: 0.7)
      ..strokeWidth = 1;
    for (final gridValue in gridValues) {
      final y = top + (1 - gridValue / maxValue) * plotH;
      canvas.drawLine(Offset(left, y), Offset(size.width - right, y), gridPaint);
      final tp = TextPainter(
        text: TextSpan(
          text: '$gridValue',
          style: TextStyle(
            fontSize: 9,
            color: labelColor,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(left - 6 - tp.width, y - tp.height / 2));
    }

    if (points.isEmpty) return;

    // Area fill under the line.
    final area = Path()..moveTo(points.first.dx, points.first.dy);
    for (final point in points.skip(1)) {
      area.lineTo(point.dx, point.dy);
    }
    area
      ..lineTo(points.last.dx, top + plotH)
      ..lineTo(points.first.dx, top + plotH)
      ..close();
    final areaPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [
          lineColor.withValues(alpha: 0.28),
          lineColor.withValues(alpha: 0.0),
        ],
      ).createShader(Rect.fromLTWH(0, 0, size.width, size.height));
    canvas.drawPath(area, areaPaint);

    // Line.
    final line = Path()..moveTo(points.first.dx, points.first.dy);
    for (final point in points.skip(1)) {
      line.lineTo(point.dx, point.dy);
    }
    canvas.drawPath(
      line,
      Paint()
        ..color = lineColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.2
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );

    // Points.
    for (var i = 0; i < points.length; i += 1) {
      if (values[i] > 0) {
        canvas.drawCircle(
          points[i],
          3,
          Paint()..color = lineColor,
        );
      } else {
        canvas.drawCircle(
          points[i],
          2,
          Paint()
            ..color = lineColor
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.2,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_SalesLinePainter oldDelegate) =>
      !listEquals(oldDelegate.values, values) ||
      oldDelegate.lineColor != lineColor ||
      oldDelegate.gridColor != gridColor ||
      oldDelegate.labelColor != labelColor;
}

// ---------------------------------------------------------------------------
// Tables: receivables, payables, orders
// ---------------------------------------------------------------------------

class _TableCard extends StatelessWidget {
  const _TableCard({
    required this.title,
    required this.note,
    required this.emptyMessage,
    required this.rows,
  });

  final String title;
  final String note;
  final String emptyMessage;
  final List<Widget> rows;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    return Card(
      margin: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    title,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                Text(
                  note,
                  style: TextStyle(
                    fontSize: 10,
                    letterSpacing: 0.6,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          Divider(
            height: 1,
            color: scheme.outlineVariant.withValues(alpha: 0.5),
          ),
          if (rows.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 22),
              child: Center(
                child: Text(
                  emptyMessage,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ),
            )
          else
            for (var i = 0; i < rows.length; i += 1) ...[
              if (i > 0)
                Divider(
                  height: 1,
                  indent: 16,
                  endIndent: 16,
                  color: scheme.outlineVariant.withValues(alpha: 0.35),
                ),
              rows[i],
            ],
        ],
      ),
    );
  }
}

class _ReceivablesCard extends StatelessWidget {
  const _ReceivablesCard({required this.items});

  final List<ReceivableItem> items;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final overdueColor = isDark
        ? const Color(0xFFFB7185)
        : const Color(0xFFC63749);
    return _TableCard(
      title: 'Cuentas por cobrar',
      note: 'más recientes',
      emptyMessage: 'Todo cobrado: no hay cuentas abiertas.',
      rows: [
        for (final item in items.take(5))
          _TableRow(
            code: item.saleNumber,
            name: item.clientName ?? 'Sin cliente',
            amount: _money.format(item.totalUSD),
            detail: item.daysOverdue > 0 ? '${item.daysOverdue}d' : 'al día',
            detailColor: item.daysOverdue > 0 ? overdueColor : null,
          ),
      ],
    );
  }
}

class _PayablesCard extends StatelessWidget {
  const _PayablesCard({required this.items});

  final List<PayableItem> items;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final overdueColor = isDark
        ? const Color(0xFFFB7185)
        : const Color(0xFFC63749);
    return _TableCard(
      title: 'Cuentas por pagar',
      note: 'proveedores · recientes',
      emptyMessage: 'Sin deudas con proveedores.',
      rows: [
        for (final item in items.take(5))
          _TableRow(
            code: item.purchaseNumber,
            name: item.supplierName ?? 'Sin proveedor',
            amount: _money.format(item.totalUSD),
            detail: item.daysOverdue > 0 ? '${item.daysOverdue}d' : 'al día',
            detailColor: item.daysOverdue > 0 ? overdueColor : null,
          ),
      ],
    );
  }
}

class _OrdersCard extends StatelessWidget {
  const _OrdersCard({required this.orders});

  final List<OrderSummary> orders;

  @override
  Widget build(BuildContext context) {
    return _TableCard(
      title: 'Pedidos',
      note: 'recientes',
      emptyMessage: 'Sin pedidos todavía.',
      rows: [
        for (final order in orders.take(5))
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        order.orderNumber,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        order.customerName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12.5,
                          color: Theme.of(
                            context,
                          ).colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    OrderStatusBadge(status: order.status),
                    const SizedBox(height: 4),
                    Text(
                      _money.format(order.totalUSD),
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class _TableRow extends StatelessWidget {
  const _TableRow({
    required this.code,
    required this.name,
    required this.amount,
    required this.detail,
    this.detailColor,
  });

  final String code;
  final String name;
  final String amount;
  final String detail;
  final Color? detailColor;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  code,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 12.5,
                    color: scheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                amount,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
              const SizedBox(height: 2),
              Text(
                detail,
                style: TextStyle(
                  fontSize: 11,
                  color: detailColor ?? scheme.onSurfaceVariant,
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
