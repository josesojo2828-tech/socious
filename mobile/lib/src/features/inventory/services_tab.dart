import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' show NumberFormat;

import '../../shared/widgets/states.dart';
import '../settings/data/settings_api.dart';
import 'data/inventory_api.dart';
import 'data/product_models.dart';
import 'inventory_tabs_common.dart';
import 'product_detail_page.dart';
import 'product_form_page.dart';

final _money = NumberFormat.currency(
  locale: 'es_VE',
  symbol: r'$',
  decimalDigits: 2,
);

/// Servicios: products flagged `isService` (no stock). Enabled by
/// `inventory.useServices`.
class ServicesTab extends ConsumerStatefulWidget {
  const ServicesTab({super.key});

  @override
  ConsumerState<ServicesTab> createState() => _ServicesTabState();
}

class _ServicesTabState extends ConsumerState<ServicesTab> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _query = '';

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (mounted) setState(() => _query = value.trim());
    });
  }

  Future<void> _create() async {
    final created = await Navigator.of(context).push<ProductSummary>(
      MaterialPageRoute(
        builder: (_) => const ProductFormPage(preset: ProductPreset.service),
      ),
    );
    if (created == null) return;
    ref.invalidate(servicesProvider);
    ref.invalidate(productsProvider);
    ref.invalidate(recipesProvider);
  }

  Future<void> _open(ProductSummary service) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => ProductDetailPage(productId: service.id),
      ),
    );
    if (mounted) {
      ref.invalidate(servicesProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(tenantSettingsProvider).valueOrNull;
    if (settings?.useServices != true) {
      return const DisabledInventorySection(
        icon: Icons.handyman_outlined,
        title: 'Servicios',
        message:
            'Esta sección está desactivada. Habilitala en Configuración → '
            'Inventario → Servicios.',
      );
    }

    final services = ref.watch(servicesProvider(_query));
    final theme = Theme.of(context);

    return Scaffold(
      floatingActionButton: FloatingActionButton(
        tooltip: 'Nuevo servicio',
        onPressed: _create,
        child: const Icon(Icons.add),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: TextField(
              key: const Key('services-search'),
              controller: _search,
              onChanged: _onChanged,
              textInputAction: TextInputAction.search,
              decoration: const InputDecoration(
                hintText: 'Buscar servicio por nombre o SKU',
                prefixIcon: Icon(Icons.search),
              ),
            ),
          ),
          Expanded(
            child: services.when(
              loading: () =>
                  const Center(child: CircularProgressIndicator()),
              error: (error, _) => ErrorRetry(
                message: '$error',
                onRetry: () => ref.invalidate(servicesProvider(_query)),
              ),
              data: (page) {
                if (page.isEmpty) {
                  return ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: [
                      const SizedBox(height: 48),
                      EmptyState(
                        message: _query.isEmpty
                            ? 'Todavía no hay servicios cargados.'
                            : 'Nada coincide con tu búsqueda.',
                        icon: Icons.handyman_outlined,
                      ),
                    ],
                  );
                }
                return RefreshIndicator(
                  onRefresh: () async =>
                      ref.invalidate(servicesProvider(_query)),
                  child: ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
                    itemCount: page.items.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (context, index) {
                      final service = page.items[index];
                      return Card(
                        margin: EdgeInsets.zero,
                        child: ListTile(
                          onTap: () => _open(service),
                          title: Text(
                            service.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          subtitle: Text(
                            [
                              if (service.sku.isNotEmpty) service.sku,
                              '${service.durationMinutes} min',
                            ].join(' · '),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          trailing: Text(
                            _money.format(service.salePriceUSD),
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                              fontFeatures: const [
                                FontFeature.tabularFigures(),
                              ],
                              color: theme.colorScheme.onSurface,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
