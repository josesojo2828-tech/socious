import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/widgets/states.dart';
import '../settings/data/settings_api.dart';
import 'data/inventory_api.dart';
import 'data/product_models.dart';
import 'inventory_tabs_common.dart';
import 'product_detail_page.dart';
import 'product_form_page.dart';

/// Materiales: raw materials the composite products consume when sold
/// (`GET /api/products/raw-materials`). Enabled by `inventory.useRawMaterials`.
class MaterialsTab extends ConsumerStatefulWidget {
  const MaterialsTab({super.key});

  @override
  ConsumerState<MaterialsTab> createState() => _MaterialsTabState();
}

class _MaterialsTabState extends ConsumerState<MaterialsTab> {
  final _search = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    final created = await Navigator.of(context).push<ProductSummary>(
      MaterialPageRoute(
        builder: (_) => const ProductFormPage(preset: ProductPreset.material),
      ),
    );
    if (created == null) return;
    ref.invalidate(rawMaterialsProvider);
    ref.invalidate(productsProvider);
    ref.invalidate(recipesProvider);
  }

  Future<void> _open(ProductSummary material) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => ProductDetailPage(productId: material.id),
      ),
    );
    if (mounted) {
      ref.invalidate(rawMaterialsProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(tenantSettingsProvider).valueOrNull;
    if (settings?.useRawMaterials != true) {
      return const DisabledInventorySection(
        icon: Icons.category_outlined,
        title: 'Materiales',
        message:
            'Esta sección está desactivada. Habilitala en Configuración → '
            'Inventario → Materia prima.',
      );
    }

    final materialsAsync = ref.watch(rawMaterialsProvider);
    final theme = Theme.of(context);

    return Scaffold(
      floatingActionButton: FloatingActionButton(
        tooltip: 'Nuevo material',
        onPressed: _create,
        child: const Icon(Icons.add),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: TextField(
              key: const Key('materials-search'),
              controller: _search,
              onChanged: (value) =>
                  setState(() => _query = value.trim().toLowerCase()),
              decoration: const InputDecoration(
                hintText: 'Buscar material por nombre o SKU',
                prefixIcon: Icon(Icons.search),
              ),
            ),
          ),
          Expanded(
            child: materialsAsync.when(
              loading: () =>
                  const Center(child: CircularProgressIndicator()),
              error: (error, _) => ErrorRetry(
                message: '$error',
                onRetry: () => ref.invalidate(rawMaterialsProvider),
              ),
              data: (materials) {
                final filtered = _query.isEmpty
                    ? materials
                    : materials
                          .where(
                            (material) =>
                                material.name.toLowerCase().contains(_query) ||
                                material.sku.toLowerCase().contains(_query),
                          )
                          .toList(growable: false);
                if (filtered.isEmpty) {
                  return ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: [
                      const SizedBox(height: 48),
                      EmptyState(
                        message: materials.isEmpty
                            ? 'Todavía no hay materiales: cargá el primero con '
                                  'el botón +.'
                            : 'Ningún material coincide con la búsqueda.',
                        icon: Icons.category_outlined,
                      ),
                    ],
                  );
                }
                return RefreshIndicator(
                  onRefresh: () async =>
                      ref.invalidate(rawMaterialsProvider),
                  child: ListView.separated(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
                    itemCount: filtered.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (context, index) {
                      final material = filtered[index];
                      final used = material.usedIn ?? 0;
                      final usedLabel = used > 0
                          ? 'Usado en $used: ${material.usedInNames.join(', ')}'
                          : 'Sin usar aún';
                      return Card(
                        margin: EdgeInsets.zero,
                        child: ListTile(
                          onTap: () => _open(material),
                          title: Text(
                            material.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          subtitle: Text(
                            [
                              if (material.sku.isNotEmpty) material.sku,
                              usedLabel,
                            ].join(' · '),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                          trailing: Text(
                            '${formatQuantity(material.stock)} ${material.unit}',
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
