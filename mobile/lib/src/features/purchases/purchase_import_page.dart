import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/api/api_exception.dart';
import '../suppliers/data/suppliers_api.dart';
import 'data/purchases_api.dart';

/// Imports a shared invoice link (`/f/<publicId>`) into a new purchase:
/// previews matched/unmatched lines, lets the user choose the supplier and
/// creates the purchase through `POST /api/purchases`.
class PurchaseImportPage extends ConsumerStatefulWidget {
  const PurchaseImportPage({super.key});

  @override
  ConsumerState<PurchaseImportPage> createState() =>
      _PurchaseImportPageState();
}

class _PurchaseImportPageState extends ConsumerState<PurchaseImportPage> {
  final _link = TextEditingController();
  final _notes = TextEditingController();
  ImportedInvoice? _invoice;
  String? _supplierId;
  String? _error;
  bool _loading = false;
  bool _saving = false;

  static final _money = NumberFormat.currency(
    locale: 'es_VE',
    symbol: r'$',
    decimalDigits: 2,
  );

  @override
  void dispose() {
    _link.dispose();
    _notes.dispose();
    super.dispose();
  }

  String? _matchedSupplierId(List<SupplierSummary> suppliers) {
    if (_supplierId != null) return _supplierId;
    final issuer = _invoice?.issuerName?.trim().toLowerCase();
    if (issuer == null || issuer.isEmpty) return null;
    for (final supplier in suppliers) {
      if (supplier.name.trim().toLowerCase() == issuer) return supplier.id;
    }
    return null;
  }

  Future<void> _search() async {
    final url = _link.text.trim();
    if (url.isEmpty) {
      setState(() => _error = 'Pegá el enlace de la factura.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final invoice =
          await ref.read(purchasesApiProvider).importInvoiceLink(url);
      if (!mounted) return;
      setState(() {
        _invoice = invoice;
        _supplierId = null;
        if (_notes.text.trim().isEmpty) {
          _notes.text =
              'Importado de factura ${invoice.saleNumber}'
              '${invoice.issuerName != null ? ' · ${invoice.issuerName}' : ''}';
        }
      });
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } catch (error) {
      setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _submit(List<SupplierSummary> suppliers) async {
    final invoice = _invoice;
    if (invoice == null || invoice.items.isEmpty) return;
    final supplierId = _matchedSupplierId(suppliers);
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final data = await ref.read(purchasesApiProvider).create({
        if (supplierId != null && supplierId.isNotEmpty)
          'supplierId': supplierId,
        if (_notes.text.trim().isNotEmpty) 'notes': _notes.text.trim(),
        'items': [
          for (final line in invoice.items)
            {
              if (line.productId != null) 'productId': line.productId,
              'productName': line.productName,
              'quantity': line.quantity,
              'unitCostUSD': line.unitCostUSD,
            },
        ],
      });
      if (!mounted) return;
      ref.invalidate(purchasesProvider);
      Navigator.of(context)
          .pop('${data['purchaseNumber'] ?? 'Compra registrada'}');
    } on ApiException catch (error) {
      setState(() => _error = error.message);
    } catch (error) {
      setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final suppliers = ref.watch(suppliersProvider(''));
    final supplierList = suppliers.valueOrNull?.items ?? const <SupplierSummary>[];
    final invoice = _invoice;
    final selectedSupplierId = _matchedSupplierId(supplierList);

    return Scaffold(
      appBar: AppBar(title: const Text('Importar factura')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text(
            'Pegá el enlace público de una factura Socius (/f/<id>). '
            'Se cargan los productos y cantidades de esa factura.',
          ),
          const SizedBox(height: 12),
          TextField(
            key: const Key('purchase-import-link'),
            controller: _link,
            keyboardType: TextInputType.url,
            decoration: const InputDecoration(
              labelText: 'Enlace de la factura',
              hintText: 'https://.../f/abc123',
              prefixIcon: Icon(Icons.link),
            ),
          ),
          const SizedBox(height: 8),
          FilledButton.icon(
            onPressed: _loading ? null : _search,
            icon: _loading
                ? const SizedBox(
                    height: 18,
                    width: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.download),
            label: const Text('Buscar factura'),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(
              _error!,
              style: TextStyle(color: theme.colorScheme.error),
            ),
          ],
          if (invoice != null) ...[
            const SizedBox(height: 16),
            Card(
              child: ListTile(
                leading: const Icon(Icons.receipt_long_outlined),
                title: Text(
                  invoice.saleNumber.isEmpty
                      ? 'Factura'
                      : 'Factura ${invoice.saleNumber}',
                ),
                subtitle: Text(
                  [
                    if (invoice.issuerName != null) invoice.issuerName!,
                    '${invoice.matchedCount} de ${invoice.items.length} en tu catálogo',
                  ].join(' · '),
                ),
                trailing: Text(
                  _money.format(invoice.totalUSD),
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ),
            ),
            const SizedBox(height: 12),
            suppliers.when(
              loading: () => const LinearProgressIndicator(minHeight: 2),
              error: (_, _) => const SizedBox.shrink(),
              data: (_) => DropdownButtonFormField<String?>(
                key: ValueKey('supplier-$selectedSupplierId'),
                initialValue: selectedSupplierId,
                isDense: true,
                decoration: const InputDecoration(labelText: 'Proveedor'),
                items: [
                  const DropdownMenuItem<String?>(
                    value: null,
                    child: Text('Sin proveedor'),
                  ),
                  for (final supplier in supplierList)
                    DropdownMenuItem<String?>(
                      value: supplier.id,
                      child: Text(supplier.name),
                    ),
                ],
                onChanged: (value) => setState(() => _supplierId = value),
              ),
            ),
            const SizedBox(height: 12),
            Text('Líneas importadas', style: theme.textTheme.titleMedium),
            const SizedBox(height: 6),
            Card(
              child: Column(
                children: [
                  for (final line in invoice.items)
                    ListTile(
                      dense: true,
                      title: Text(line.productName),
                      subtitle: Text(
                        '${_plain(line.quantity)} × ${_money.format(line.unitCostUSD)} · '
                        '${line.matched ? 'En catálogo' : 'Artículo libre'}',
                      ),
                      trailing: Text(
                        _money.format(line.quantity * line.unitCostUSD),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _notes,
              decoration: const InputDecoration(labelText: 'Nota (opcional)'),
            ),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed:
                  _saving || invoice.items.isEmpty ? null : () => _submit(supplierList),
              icon: _saving
                  ? const SizedBox(
                      height: 18,
                      width: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.save_outlined),
              label: const Text('Registrar compra'),
            ),
          ],
        ],
      ),
    );
  }

  static String _plain(double value) {
    if (value == value.roundToDouble()) return value.toStringAsFixed(0);
    return value.toStringAsFixed(2);
  }
}
