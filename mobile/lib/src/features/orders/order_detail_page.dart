import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' show NumberFormat;

import '../../core/api/api_exception.dart';
import '../../shared/widgets/states.dart';
import '../dashboard/data/dashboard_api.dart';
import 'data/orders_api.dart';
import 'order_status.dart';

final _money = NumberFormat.currency(
  locale: 'es_VE',
  symbol: r'$',
  decimalDigits: 2,
);

String _formatDate(DateTime? value) {
  if (value == null) return '—';
  final local = value.toLocal();
  final d = local.day.toString().padLeft(2, '0');
  final m = local.month.toString().padLeft(2, '0');
  return '$d/$m/${local.year}';
}

String _plainQty(double value) {
  if (value == value.roundToDouble()) return value.toStringAsFixed(0);
  return value.toStringAsFixed(2);
}

/// One order: contact, items, state machine, convert-to-sale and dispatch.
class OrderDetailPage extends ConsumerStatefulWidget {
  const OrderDetailPage({super.key, required this.orderId});

  final String orderId;

  @override
  ConsumerState<OrderDetailPage> createState() => _OrderDetailPageState();
}

class _OrderDetailPageState extends ConsumerState<OrderDetailPage> {
  final _tracking = TextEditingController();
  DateTime _shipDate = DateTime.now();
  bool _busy = false;

  @override
  void dispose() {
    _tracking.dispose();
    super.dispose();
  }

  void _toast(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _run(Future<String?> Function() action) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final message = await action();
      if (!mounted) return;
      if (message != null && message.isNotEmpty) _toast(message);
      ref.invalidate(orderDetailProvider(widget.orderId));
      ref.invalidate(ordersPageProvider);
      ref.invalidate(dashboardProvider);
    } on ApiException catch (error) {
      _toast(error.message);
    } catch (error) {
      _toast('$error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changeStatus(OrderSummary order, String status) {
    return _run(() async {
      await ref.read(ordersApiProvider).updateStatus(order.id, status);
      return '${order.orderNumber} → ${orderStatusLabel(status)}.';
    });
  }

  Future<void> _convert(OrderSummary order) {
    return _run(() async {
      final saleNumber = await ref.read(ordersApiProvider).convert(order.id);
      return saleNumber == null || saleNumber.isEmpty
          ? '${order.orderNumber} convertido en venta.'
          : '${order.orderNumber} → venta $saleNumber.';
    });
  }

  Future<void> _ship(OrderSummary order) {
    return _run(() async {
      await ref
          .read(ordersApiProvider)
          .ship(order.id, trackingNumber: _tracking.text, shippedAt: _shipDate);
      return '${order.orderNumber} marcado como despachado.';
    });
  }

  Future<void> _pickShipDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _shipDate,
      firstDate: DateTime(2020),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (picked != null && mounted) setState(() => _shipDate = picked);
  }

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(orderDetailProvider(widget.orderId));
    final order = detail.valueOrNull;

    return Scaffold(
      appBar: AppBar(
        title: Text(order?.orderNumber ?? 'Pedido'),
        bottom: _busy
            ? const PreferredSize(
                preferredSize: Size.fromHeight(2),
                child: LinearProgressIndicator(minHeight: 2),
              )
            : null,
      ),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => ErrorRetry(
          message: '$error',
          onRetry: () => ref.invalidate(orderDetailProvider(widget.orderId)),
        ),
        data: (order) => _body(order),
      ),
    );
  }

  Widget _body(OrderSummary order) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final transitions = allowedOrderTransitions(order.status);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          margin: EdgeInsets.zero,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        order.orderNumber,
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w700,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(order.customerName),
                      const SizedBox(height: 2),
                      Text(
                        order.customerAddress?.isNotEmpty == true
                            ? order.customerAddress!
                            : 'Sin dirección cargada',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                OrderStatusBadge(status: order.status),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        _Section(
          title: 'Contacto',
          child: Column(
            children: [
              _InfoRow(label: 'Correo', value: order.customerEmail ?? '—'),
              _InfoRow(label: 'Teléfono', value: order.customerPhone ?? '—'),
              _InfoRow(
                label: 'Coordinación',
                value: order.coordination.isEmpty
                    ? '—'
                    : order.coordination[0].toUpperCase() +
                          order.coordination.substring(1),
              ),
              _InfoRow(label: 'Entrega', value: fulfillmentLabel(order.fulfillmentType)),
              if (order.agencyName != null && order.agencyName!.isNotEmpty)
                _InfoRow(label: 'Agencia', value: order.agencyName!),
              _InfoRow(label: 'Creado', value: _formatDate(order.createdAt)),
              _InfoRow(label: 'Total', value: _money.format(order.totalUSD)),
              if (order.saleNumber != null && order.saleNumber!.isNotEmpty)
                _InfoRow(label: 'Venta generada', value: order.saleNumber!),
            ],
          ),
        ),
        const SizedBox(height: 12),
        _Section(
          title: 'Artículos',
          child: order.items.isEmpty
              ? Text(
                  'Sin artículos.',
                  style: TextStyle(color: scheme.onSurfaceVariant),
                )
              : Column(
                  children: [
                    for (final item in order.items)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                '${_plainQty(item.quantity)} × ${item.productName}',
                                style: const TextStyle(fontSize: 13),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              _money.format(item.totalUSD),
                              style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w600,
                                fontFeatures: [
                                  FontFeature.tabularFigures(),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
        ),
        if (order.notes != null && order.notes!.trim().isNotEmpty) ...[
          const SizedBox(height: 12),
          _Section(
            title: 'Notas',
            child: Text(order.notes!.trim()),
          ),
        ],
        const SizedBox(height: 12),
        _Section(
          title: 'Avanzar',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (transitions.isEmpty)
                Text(
                  'Sin acciones disponibles.',
                  style: TextStyle(color: scheme.onSurfaceVariant),
                )
              else
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final status in transitions)
                      OutlinedButton(
                        key: Key('order-status-$status'),
                        onPressed: _busy
                            ? null
                            : () => _changeStatus(order, status),
                        style: status == 'CANCELLED'
                            ? OutlinedButton.styleFrom(
                                foregroundColor: scheme.error,
                                side: BorderSide(
                                  color: scheme.error.withValues(alpha: 0.4),
                                ),
                              )
                            : null,
                        child: Text(orderStatusLabel(status)),
                      ),
                  ],
                ),
              if (order.saleId == null && order.status != 'CANCELLED') ...[
                const SizedBox(height: 12),
                FilledButton.icon(
                  key: const Key('order-convert'),
                  onPressed: _busy ? null : () => _convert(order),
                  icon: const Icon(Icons.inventory_2_outlined),
                  label: const Text('Convertir en venta'),
                ),
              ],
              if (orderNeedsShipping(order.fulfillmentType)) ...[
                const SizedBox(height: 12),
                const Divider(height: 1),
                const SizedBox(height: 12),
                if (order.shippedAt != null)
                  Row(
                    children: [
                      const Icon(
                        Icons.check_circle_outline,
                        size: 16,
                        color: Color(0xFF059669),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          'Despachado el ${_formatDate(order.shippedAt)}'
                          '${order.trackingNumber != null && order.trackingNumber!.isNotEmpty ? ' · ${order.trackingNumber}' : ''}',
                          style: const TextStyle(fontSize: 12.5),
                        ),
                      ),
                    ],
                  )
                else if (order.status == 'PENDING' ||
                    order.status == 'CANCELLED')
                  Text(
                    'Confirmá el pedido antes de despacharlo.',
                    style: TextStyle(
                      fontSize: 12.5,
                      color: scheme.onSurfaceVariant,
                    ),
                  )
                else ...[
                  TextField(
                    key: const Key('order-tracking'),
                    controller: _tracking,
                    decoration: const InputDecoration(
                      labelText: 'Nº de seguimiento (opcional)',
                      prefixIcon: Icon(Icons.local_shipping_outlined),
                    ),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    key: const Key('order-ship-date'),
                    onPressed: _pickShipDate,
                    icon: const Icon(Icons.event_outlined),
                    label: Text('Fecha de envío: ${_formatDate(_shipDate)}'),
                  ),
                  const SizedBox(height: 8),
                  FilledButton.icon(
                    key: const Key('order-ship'),
                    onPressed: _busy ? null : () => _ship(order),
                    icon: const Icon(Icons.local_shipping_outlined),
                    label: const Text('Despachar'),
                  ),
                ],
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              title.toUpperCase(),
              style: theme.textTheme.bodySmall?.copyWith(
                letterSpacing: 1.0,
                fontWeight: FontWeight.w700,
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 8),
            child,
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 104,
            child: Text(
              label,
              style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant),
            ),
          ),
          Expanded(
            child: Text(value, style: const TextStyle(fontSize: 13)),
          ),
        ],
      ),
    );
  }
}
