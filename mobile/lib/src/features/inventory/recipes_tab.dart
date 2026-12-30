import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/widgets/states.dart';
import '../settings/data/settings_api.dart';
import 'data/inventory_api.dart';
import 'data/product_models.dart';
import 'inventory_tabs_common.dart';
import 'product_detail_page.dart';
import 'product_form_page.dart';

/// Recetas: composite products (a product or service with a BOM). They are
/// created/edited from the product form's "Componentes (receta)" section.
class RecipesTab extends ConsumerStatefulWidget {
  const RecipesTab({super.key});

  @override
  ConsumerState<RecipesTab> createState() => _RecipesTabState();
}

class _RecipesTabState extends ConsumerState<RecipesTab> {
  final _search = TextEditingController();
  String _query = '';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    final created = await Navigator.of(context).push<ProductSummary>(
      MaterialPageRoute(builder: (_) => const ProductFormPage()),
    );
    if (created == null) return;
    ref.invalidate(recipesProvider);
    ref.invalidate(productsProvider);
    ref.invalidate(rawMaterialsProvider);
  }

  Future<void> _open(ProductSummary recipe) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => ProductDetailPage(productId: recipe.id),
      ),
    );
    if (mounted) {
      ref.invalidate(recipesProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(tenantSettingsProvider).valueOrNull;
    if (settings?.useRawMaterials != true) {
      return const DisabledInventorySection(
        icon: Icons.menu_book_outlined,
        title: 'Recetas',
        message:
            'Las recetas descuentan materia prima. Habilitala en '
            'Configuración → Inventario → Materia prima.',
      );
    }

    final recipesAsync = ref.watch(recipesProvider);
    final theme = Theme.of(context);

    return Scaffold(
      floatingActionButton: FloatingActionButton(
        tooltip: 'Nueva receta',
        onPressed: _create,
        child: const Icon(Icons.add),
      ),
      body: recipesAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => ErrorRetry(
          message: '$error',
          onRetry: () => ref.invalidate(recipesProvider),
        ),
        data: (recipes) {
          final query = _query.toLowerCase();
          final filtered = query.isEmpty
              ? recipes
              : recipes
                    .where(
                      (recipe) =>
                          recipe.name.toLowerCase().contains(query) ||
                          recipe.sku.toLowerCase().contains(query),
                    )
                    .toList(growable: false);
          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                child: TextField(
                  key: const Key('recipes-search'),
                  controller: _search,
                  onChanged: (value) =>
                      setState(() => _query = value.trim()),
                  decoration: const InputDecoration(
                    hintText: 'Buscar receta por nombre o SKU',
                    prefixIcon: Icon(Icons.search),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: Text(
                  'Una receta es un producto o servicio con componentes '
                  '(materia prima + cantidad). Se arman en la sección '
                  '«Componentes (receta)» del formulario.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
              Expanded(
                child: filtered.isEmpty
                    ? ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        children: [
                          const SizedBox(height: 32),
                          EmptyState(
                            message: recipes.isEmpty
                                ? 'No hay recetas todavía. Abrí un producto o '
                                      'servicio y agregá sus componentes.'
                                : 'Ninguna receta coincide con la búsqueda.',
                            icon: Icons.menu_book_outlined,
                          ),
                        ],
                      )
                    : RefreshIndicator(
                        onRefresh: () async =>
                            ref.invalidate(recipesProvider),
                        child: ListView.separated(
                          padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
                          itemCount: filtered.length,
                          separatorBuilder: (_, _) => const SizedBox(height: 8),
                          itemBuilder: (context, index) {
                            final recipe = filtered[index];
                            return Card(
                              margin: EdgeInsets.zero,
                              child: ListTile(
                                onTap: () => _open(recipe),
                                title: Text(
                                  recipe.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                subtitle: Text(
                                  [
                                    recipe.isService ? 'Servicio' : 'Producto',
                                    if (recipe.sku.isNotEmpty) recipe.sku,
                                  ].join(' · '),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                trailing: const Icon(
                                  Icons.chevron_right,
                                ),
                              ),
                            );
                          },
                        ),
                      ),
              ),
            ],
          );
        },
      ),
    );
  }
}
