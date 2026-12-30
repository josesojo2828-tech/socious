import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../shared/widgets/states.dart';
import 'data/purchases_api.dart';
import 'purchase_form_page.dart';
import 'purchase_detail_page.dart';
import 'purchase_import_page.dart';

class PurchasesPage extends ConsumerStatefulWidget {
  const PurchasesPage({super.key});

  @override
  ConsumerState<PurchasesPage> createState() => _PurchasesPageState();
}

class _PurchasesPageState extends ConsumerState<PurchasesPage> {
  final _search = TextEditingController();
  String _query = '';

  static final _money = NumberFormat.currency(
    locale: 'es_VE',
    symbol: r'$',
    decimalDigits: 2,
  );

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _openImport() async {
    final purchaseNumber = await Navigator.of(context).push<String>(
      MaterialPageRoute(builder: (_) => const PurchaseImportPage()),
    );
    if (!mounted || purchaseNumber == null) return;
    ref.invalidate(purchasesProvider);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Compra $purchaseNumber registrada.')),
    );
  }

  Future<void> _openCreate() async {
    final purchaseNumber = await Navigator.of(
      context,
    ).push<String>(MaterialPageRoute(builder: (_) => const PurchaseFormPage()));
    if (!mounted || purchaseNumber == null) return;
    ref.invalidate(purchasesProvider);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Compra $purchaseNumber registrada.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final purchases = ref.watch(purchasesProvider(_query));
    final theme = Theme.of(context);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: TextField(
            controller: _search,
            textInputAction: TextInputAction.search,
            onSubmitted: (value) => setState(() => _query = value.trim()),
            decoration: const InputDecoration(
              hintText: 'Número, proveedor o nota',
              prefixIcon: Icon(Icons.search),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: Wrap(
            alignment: WrapAlignment.end,
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton.tonalIcon(
                key: const Key('purchase-import-button'),
                onPressed: _openImport,
                style: FilledButton.styleFrom(
                  minimumSize: const Size(0, 48),
                ),
                icon: const Icon(Icons.link),
                label: const Text('Importar factura'),
              ),
              FilledButton.tonalIcon(
                key: const Key('purchase-create-button'),
                onPressed: _openCreate,
                style: FilledButton.styleFrom(
                  minimumSize: const Size(0, 48),
                ),
                icon: const Icon(Icons.add),
                label: const Text('Nueva'),
              ),
            ],
          ),
        ),
        Expanded(
          child: purchases.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (error, _) => ErrorRetry(
              message: '$error',
              onRetry: () => ref.invalidate(purchasesProvider(_query)),
            ),
            data: (page) {
              if (page.isEmpty) {
                return const EmptyState(
                  message: 'Todavía no hay compras registradas.',
                  icon: Icons.shopping_cart_outlined,
                );
              }

              return RefreshIndicator(
                onRefresh: () async =>
                    ref.invalidate(purchasesProvider(_query)),
                child: ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                  itemCount: page.items.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (context, index) {
                    final purchase = page.items[index];
                    final pending = purchase.isPending;
                    return Card(
                      child: ListTile(
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) =>
                                PurchaseDetailPage(purchaseId: purchase.id),
                          ),
                        ),
                        title: Text(purchase.purchaseNumber),
                        subtitle: Text(
                          [
                            if (purchase.supplierName != null)
                              purchase.supplierName!,
                            if (purchase.issueDate != null)
                              DateFormat(
                                'dd/MM/yyyy',
                              ).format(purchase.issueDate!),
                            '${purchase.itemsCount} línea(s)',
                          ].join(' · '),
                        ),
                        trailing: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(
                              _money.format(purchase.totalUSD),
                              style: const TextStyle(
                                fontWeight: FontWeight.w600,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              pending ? 'Por recibir' : purchase.status,
                              style: TextStyle(
                                fontSize: 11,
                                color: pending
                                    ? theme.colorScheme.secondary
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
      ],
    );
  }
}
