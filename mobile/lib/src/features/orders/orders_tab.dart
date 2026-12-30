import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' show NumberFormat;

import '../../shared/widgets/states.dart';
import 'data/orders_api.dart';
import 'order_detail_page.dart';
import 'order_status.dart';

final _money = NumberFormat.currency(
  locale: 'es_VE',
  symbol: r'$',
  decimalDigits: 2,
);

String _shortDate(DateTime? value) {
  if (value == null) return '';
  final local = value.toLocal();
  final d = local.day.toString().padLeft(2, '0');
  final m = local.month.toString().padLeft(2, '0');
  return '$d/$m/${local.year}';
}

/// Orders inbox (web parity, mobile layout): search, status filter, paginated
/// cards and a detail page with the same state machine as the backend.
class OrdersTab extends ConsumerStatefulWidget {
  const OrdersTab({super.key});

  @override
  ConsumerState<OrdersTab> createState() => _OrdersTabState();
}

class _OrdersTabState extends ConsumerState<OrdersTab> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _query = '';
  String? _status;
  int _page = 1;

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (!mounted) return;
      setState(() {
        _query = value.trim();
        _page = 1;
      });
    });
  }

  void _setStatus(String? status) {
    setState(() {
      _status = status;
      _page = 1;
    });
  }

  Future<void> _openDetail(OrderSummary order) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(builder: (_) => OrderDetailPage(orderId: order.id)),
    );
    if (mounted) ref.invalidate(ordersPageProvider);
  }

  @override
  Widget build(BuildContext context) {
    final query = OrdersQuery(q: _query, status: _status, page: _page);
    final orders = ref.watch(ordersPageProvider(query));
    final theme = Theme.of(context);
    final page = orders.valueOrNull;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: TextField(
            key: const Key('orders-search'),
            controller: _search,
            onChanged: _onSearchChanged,
            onSubmitted: (value) => setState(() {
              _query = value.trim();
              _page = 1;
            }),
            textInputAction: TextInputAction.search,
            decoration: const InputDecoration(
              hintText: 'Nº de pedido, cliente o teléfono',
              prefixIcon: Icon(Icons.search),
            ),
          ),
        ),
        SizedBox(
          height: 40,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            children: [
              _statusChip(null, 'Todos'),
              for (final entry in orderStatusLabels.entries)
                _statusChip(entry.key, entry.value),
            ],
          ),
        ),
        const SizedBox(height: 4),
        Expanded(
          child: orders.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (error, _) => ErrorRetry(
              message: '$error',
              onRetry: () => ref.invalidate(ordersPageProvider(query)),
            ),
            data: (page) => RefreshIndicator(
              onRefresh: () async =>
                  ref.invalidate(ordersPageProvider(query)),
              child: page.items.isEmpty
                  ? ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      children: const [
                        SizedBox(height: 48),
                        EmptyState(
                          message: 'Sin pedidos para esos filtros.',
                          icon: Icons.receipt_long_outlined,
                        ),
                      ],
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
                      itemCount: page.items.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (context, index) {
                        final order = page.items[index];
                        return _OrderCard(
                          order: order,
                          onTap: () => _openDetail(order),
                        );
                      },
                    ),
            ),
          ),
        ),
        if (page != null && page.totalPages > 1)
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 8, 4),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      'Página ${page.page} de ${page.totalPages} · '
                      '${page.total} pedido(s)',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: page.page > 1
                        ? () => setState(() => _page = page.page - 1)
                        : null,
                    child: const Text('Anterior'),
                  ),
                  TextButton(
                    onPressed: page.page < page.totalPages
                        ? () => setState(() => _page = page.page + 1)
                        : null,
                    child: const Text('Siguiente'),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }

  Widget _statusChip(String? status, String label) {
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: ChoiceChip(
        key: Key('orders-status-${status ?? 'all'}'),
        label: Text(label),
        selected: _status == status,
        showCheckmark: false,
        visualDensity: VisualDensity.compact,
        onSelected: (_) => _setStatus(status),
      ),
    );
  }
}

class _OrderCard extends StatelessWidget {
  const _OrderCard({required this.order, required this.onTap});

  final OrderSummary order;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final parts = [
      fulfillmentLabel(order.fulfillmentType),
      if (order.agencyName != null && order.agencyName!.isNotEmpty)
        order.agencyName!,
      if (order.createdAt != null) _shortDate(order.createdAt),
    ];
    return Card(
      margin: EdgeInsets.zero,
      child: ListTile(
        onTap: onTap,
        title: Text(
          order.orderNumber,
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            fontFeatures: [FontFeature.tabularFigures()],
          ),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const SizedBox(height: 2),
            Text(
              order.customerName,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 2),
            Text(
              parts.join(' · '),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
            ),
          ],
        ),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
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
      ),
    );
  }
}
