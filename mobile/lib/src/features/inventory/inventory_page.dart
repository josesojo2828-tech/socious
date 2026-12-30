import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../orders/orders_tab.dart';
import '../settings/data/settings_api.dart';
import 'data/inventory_api.dart';
import 'data/product_models.dart';
import 'materials_tab.dart';
import 'product_detail_page.dart';
import 'product_form_page.dart';
import 'recipes_tab.dart';
import 'scan_page.dart';
import 'services_tab.dart';

/// Inventory tab host: Productos plus the feature-gated catalogs. Materiales
/// and Recetas only exist when `inventory.useRawMaterials` is on, Servicios
/// when `inventory.useServices` is on and Pedidos only with the ORDERS module;
/// disabled features are hidden, not shown as empty tabs. Tabs are built
/// lazily on first visit.
class InventoryPage extends ConsumerStatefulWidget {
  const InventoryPage({super.key});

  @override
  ConsumerState<InventoryPage> createState() => _InventoryPageState();
}

class _InventoryPageState extends ConsumerState<InventoryPage> {
  String _selectedKey = 'productos';
  final Set<String> _visitedKeys = {'productos'};

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(tenantSettingsProvider).valueOrNull;
    final useRawMaterials = settings?.useRawMaterials ?? false;
    final useServices = settings?.useServices ?? false;
    final hasOrders = settings?.planModules.contains('ORDERS') ?? false;

    final tabs = <({String key, String label, IconData icon})>[
      (key: 'productos', label: 'Productos', icon: Icons.inventory_2_outlined),
      if (useRawMaterials)
        (
          key: 'materiales',
          label: 'Materiales',
          icon: Icons.category_outlined,
        ),
      if (useServices)
        (key: 'servicios', label: 'Servicios', icon: Icons.handyman_outlined),
      if (useRawMaterials)
        (key: 'recetas', label: 'Recetas', icon: Icons.menu_book_outlined),
      if (hasOrders)
        (key: 'pedidos', label: 'Pedidos', icon: Icons.receipt_long_outlined),
    ];
    final selectedIndex = tabs.indexWhere((tab) => tab.key == _selectedKey);
    final index = selectedIndex < 0 ? 0 : selectedIndex;

    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
          child: Row(
            children: [
              for (final tab in tabs)
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    key: Key('inventory-tab-${tab.key}'),
                    label: Text(tab.label),
                    avatar: Icon(tab.icon, size: 17),
                    showCheckmark: false,
                    selected: tab.key == tabs[index].key,
                    onSelected: (_) => setState(() {
                      _selectedKey = tab.key;
                      _visitedKeys.add(tab.key);
                    }),
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: IndexedStack(
            index: index,
            children: [
              for (final tab in tabs)
                if (_visitedKeys.contains(tab.key))
                  _bodyFor(tab.key)
                else
                  const SizedBox.shrink(),
            ],
          ),
        ),
      ],
    );
  }

  Widget _bodyFor(String key) => switch (key) {
    'materiales' => const MaterialsTab(),
    'servicios' => const ServicesTab(),
    'recetas' => const RecipesTab(),
    'pedidos' => const OrdersTab(),
    _ => const _ProductsTab(),
  };
}

/// Product list with keyboard and barcode search.
///
/// The server matches name, SKU and barcode with the same `q`, so scanning is
/// just another way to fill the search box.
class _ProductsTab extends ConsumerStatefulWidget {
  const _ProductsTab();

  @override
  ConsumerState<_ProductsTab> createState() => _ProductsTabState();
}

class _ProductsTabState extends ConsumerState<_ProductsTab> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _query = '';

  static final _money = NumberFormat.currency(
    locale: 'es_VE',
    symbol: r'$',
    decimalDigits: 2,
  );

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (!mounted) return;
      setState(() => _query = value.trim());
    });
  }

  Future<void> _create() async {
    final created = await Navigator.of(context).push<ProductSummary>(
      MaterialPageRoute(builder: (_) => const ProductFormPage()),
    );
    if (created != null) ref.invalidate(productsProvider);
  }

  Future<void> _scan() async {
    final code = await Navigator.of(
      context,
    ).push<String>(MaterialPageRoute(builder: (_) => const ScanPage()));
    if (code == null) return;

    _debounce?.cancel();
    _search.text = code;
    setState(() => _query = code);
  }

  @override
  Widget build(BuildContext context) {
    final products = ref.watch(productsProvider(_query));
    final theme = Theme.of(context);

    return Scaffold(
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    key: const Key('inventory-search'),
                    controller: _search,
                    onChanged: _onChanged,
                    onSubmitted: (value) =>
                        setState(() => _query = value.trim()),
                    textInputAction: TextInputAction.search,
                    decoration: const InputDecoration(
                      hintText: 'Nombre, SKU o código de barras',
                      prefixIcon: Icon(Icons.search),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filledTonal(
                  tooltip: 'Escanear código',
                  onPressed: _scan,
                  icon: const Icon(Icons.qr_code_scanner),
                ),
              ],
            ),
          ),
          Expanded(
            child: products.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, _) => _ErrorState(
                message: '$error',
                onRetry: () => ref.invalidate(productsProvider(_query)),
              ),
              data: (page) {
                if (page.isEmpty) {
                  return _EmptyState(hasQuery: _query.isNotEmpty);
                }

                return RefreshIndicator(
                  onRefresh: () async =>
                      ref.invalidate(productsProvider(_query)),
                  child: ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
                    itemCount: page.items.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (context, index) {
                      final product = page.items[index];
                      return Card(
                        child: ListTile(
                          onTap: () => Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  ProductDetailPage(productId: product.id),
                            ),
                          ),
                          leading: _ProductAvatar(product: product),
                          title: Text(
                            product.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          subtitle: Text(
                            [
                              if (product.sku.isNotEmpty) product.sku,
                              if (product.categoryName != null)
                                product.categoryName!,
                            ].join(' · '),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          trailing: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text(
                                _money.format(product.salePriceUSD),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                  fontFeatures: [FontFeature.tabularFigures()],
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                product.isService
                                    ? 'Servicio'
                                    : '${_trim(product.stock)} ${product.unit}',
                                style: TextStyle(
                                  fontSize: 11,
                                  color: product.isLowStock
                                      ? theme.colorScheme.error
                                      : theme.colorScheme.onSurfaceVariant,
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
          _FooterHint(total: products.valueOrNull?.total),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        tooltip: 'Nuevo producto',
        onPressed: _create,
        child: const Icon(Icons.add),
      ),
    );
  }

  static String _trim(double value) {
    if (value == value.roundToDouble()) return value.toStringAsFixed(0);
    return value.toStringAsFixed(2);
  }
}

class _FooterHint extends StatelessWidget {
  const _FooterHint({this.total});

  final int? total;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: Text(
          total == null ? 'Cargando catálogo…' : '$total producto(s)',
          style: theme.textTheme.bodySmall?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      ),
    );
  }
}

class _ProductAvatar extends StatelessWidget {
  const _ProductAvatar({required this.product});

  final ProductSummary product;

  @override
  Widget build(BuildContext context) {
    if (!product.hasRenderableImage) {
      return CircleAvatar(
        backgroundColor: Theme.of(context).colorScheme.surfaceContainerHighest,
        child: const Icon(Icons.inventory_2_outlined, size: 20),
      );
    }

    return CircleAvatar(backgroundImage: NetworkImage(product.imageUrl!));
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.hasQuery});

  final bool hasQuery;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.search_off, size: 40),
            const SizedBox(height: 12),
            Text(
              hasQuery
                  ? 'Nada coincide con tu búsqueda.'
                  : 'Todavía no hay productos cargados.',
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.cloud_off,
              size: 40,
              color: Theme.of(context).colorScheme.error,
            ),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 16),
            OutlinedButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: const Text('Reintentar'),
            ),
          ],
        ),
      ),
    );
  }
}
