import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/api/api_exception.dart';
import '../suppliers/data/suppliers_api.dart';
import '../inventory/data/inventory_api.dart';
import '../inventory/data/product_models.dart';
import 'data/purchases_api.dart';

class _DraftLine {
  _DraftLine({
    this.productId,
    required this.productName,
    required this.quantity,
    required this.unitCostUSD,
  });

  final String? productId;
  final String productName;
  final double quantity;
  final double unitCostUSD;
}

/// Manual purchase entry (web parity: `/dashboard/compras/nuevo`): supplier,
/// dates, lines with product picker and the payment method.
class PurchaseFormPage extends ConsumerStatefulWidget {
  const PurchaseFormPage({super.key});

  @override
  ConsumerState<PurchaseFormPage> createState() => _PurchaseFormPageState();
}

class _PurchaseFormPageState extends ConsumerState<PurchaseFormPage> {
  final _form = GlobalKey<FormState>();
  final _notes = TextEditingController();
  final _productName = TextEditingController();
  final _quantity = TextEditingController(text: '1');
  final _unitCost = TextEditingController();
  final _dueDate = TextEditingController();

  final List<_DraftLine> _lines = [];
  String? _supplierId;
  String _methodCode = 'CASH_USD';
  String _currency = 'USD';
  bool _saving = false;
  String? _error;

  static final _money = NumberFormat.currency(
    locale: 'es_VE',
    symbol: r'$',
    decimalDigits: 2,
  );

  @override
  void dispose() {
    _notes.dispose();
    _productName.dispose();
    _quantity.dispose();
    _unitCost.dispose();
    _dueDate.dispose();
    super.dispose();
  }

  double get _total =>
      _lines.fold(0, (sum, line) => sum + line.quantity * line.unitCostUSD);

  void _addLine({String? productId, String? name}) {
    final quantity = double.tryParse(
      _quantity.text.trim().replaceAll(',', '.'),
    );
    final unitCost = double.tryParse(
      _unitCost.text.trim().replaceAll(',', '.'),
    );
    if (quantity == null || quantity <= 0) {
      setState(() => _error = 'La cantidad debe ser mayor que cero.');
      return;
    }
    if (unitCost == null || unitCost < 0) {
      setState(() => _error = 'El costo unitario no puede ser negativo.');
      return;
    }
    final label = (name ?? _productName.text).trim();
    if (label.isEmpty) {
      setState(() => _error = 'Escribí el nombre del producto.');
      return;
    }
    setState(() {
      _lines.add(
        _DraftLine(
          productId: productId,
          productName: label,
          quantity: quantity,
          unitCostUSD: unitCost,
        ),
      );
      _productName.clear();
      _unitCost.clear();
      _quantity.text = '1';
      _error = null;
    });
  }

  Future<void> _pickProduct(ProductSummary product) async {
    setState(() {
      _productName.text = product.name;
      _unitCost.text = product.salePriceUSD.toStringAsFixed(2);
      _error = null;
    });
  }

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    if (_lines.isEmpty) {
      setState(() => _error = 'Agregá al menos un producto.');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref.read(purchasesApiProvider).create({
        if (_supplierId != null && _supplierId!.isNotEmpty)
          'supplierId': _supplierId,
        if (_dueDate.text.trim().isNotEmpty) 'dueDate': _dueDate.text.trim(),
        if (_notes.text.trim().isNotEmpty) 'notes': _notes.text.trim(),
        'items': [
          for (final line in _lines)
            {
              if (line.productId != null) 'productId': line.productId,
              'productName': line.productName,
              'quantity': line.quantity,
              'unitCostUSD': line.unitCostUSD,
            },
        ],
        'payments': [
          {
            'amountOriginal': _total,
            'currency': _currency,
            'paymentMethod': _methodCode,
          },
        ],
      });
      if (!mounted) return;
      ref.invalidate(purchasesProvider);
      Navigator.of(context).pop('Compra registrada');
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (error) {
      if (mounted) setState(() => _error = '$error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final suppliers = ref.watch(suppliersProvider(''));
    final supplierList =
        suppliers.valueOrNull?.items ?? const <SupplierSummary>[];
    final products = ref.watch(
      posProductsProvider(const CatalogFilter(query: '', kind: 'producto')),
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Nueva compra')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          children: [
            if (_error != null) ...[
              Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
              const SizedBox(height: 12),
            ],
            DropdownButtonFormField<String?>(
              initialValue: _supplierId,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Proveedor'),
              items: [
                const DropdownMenuItem<String?>(
                  value: null,
                  child: Text('Sin proveedor'),
                ),
                for (final supplier in supplierList)
                  DropdownMenuItem<String?>(
                    value: supplier.id,
                    child: Text(
                      supplier.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
              onChanged: (value) => setState(() => _supplierId = value),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _dueDate,
              decoration: const InputDecoration(
                labelText: 'Vencimiento (AAAA-MM-DD)',
                hintText: 'Opcional',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _notes,
              maxLines: 2,
              decoration: const InputDecoration(labelText: 'Notas'),
            ),
            const SizedBox(height: 20),
            Text(
              'Productos',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 8),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    TextField(
                      key: const Key('purchase-line-name'),
                      controller: _productName,
                      decoration: const InputDecoration(labelText: 'Producto'),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            key: const Key('purchase-line-quantity'),
                            controller: _quantity,
                            keyboardType: const TextInputType.numberWithOptions(
                              decimal: true,
                            ),
                            decoration: const InputDecoration(
                              labelText: 'Cantidad',
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: TextField(
                            key: const Key('purchase-line-cost'),
                            controller: _unitCost,
                            keyboardType: const TextInputType.numberWithOptions(
                              decimal: true,
                            ),
                            decoration: const InputDecoration(
                              labelText: 'Costo unit. USD',
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () => _addLine(),
                            icon: const Icon(Icons.add, size: 18),
                            label: const Text('Agregar'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    products.when(
                      loading: () =>
                          const LinearProgressIndicator(minHeight: 2),
                      error: (_, _) => const SizedBox.shrink(),
                      data: (page) => Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          for (final product in page.items.take(6))
                            ListTile(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              title: Text(product.name),
                              subtitle: Text(
                                _money.format(product.salePriceUSD),
                              ),
                              trailing: IconButton(
                                tooltip: 'Usar ${product.name}',
                                onPressed: () => _pickProduct(product),
                                icon: const Icon(
                                  Icons.arrow_downward,
                                  size: 18,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (_lines.isNotEmpty) ...[
              const SizedBox(height: 12),
              Card(
                child: Column(
                  children: [
                    for (var i = 0; i < _lines.length; i++)
                      ListTile(
                        dense: true,
                        title: Text(_lines[i].productName),
                        subtitle: Text(
                          '${_lines[i].quantity} × ${_money.format(_lines[i].unitCostUSD)}',
                        ),
                        trailing: IconButton(
                          tooltip: 'Quitar',
                          onPressed: () => setState(() => _lines.removeAt(i)),
                          icon: const Icon(Icons.close, size: 18),
                        ),
                      ),
                    const Divider(height: 1),
                    ListTile(
                      title: const Text('Total'),
                      trailing: Text(
                        _money.format(_total),
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 20),
            Text(
              'Pago',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _methodCode,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Método'),
                    items: const [
                      DropdownMenuItem(
                        value: 'CASH_USD',
                        child: Text('Efectivo USD'),
                      ),
                      DropdownMenuItem(
                        value: 'CASH_VES',
                        child: Text('Efectivo Bs'),
                      ),
                      DropdownMenuItem(
                        value: 'PAGO_MOVIL',
                        child: Text('Pago Móvil'),
                      ),
                      DropdownMenuItem(
                        value: 'TRANSFER',
                        child: Text('Transferencia'),
                      ),
                      DropdownMenuItem(value: 'ZELLE', child: Text('Zelle')),
                      DropdownMenuItem(
                        value: 'USDT_BINANCE',
                        child: Text('USDT (Binance)'),
                      ),
                    ],
                    onChanged: (value) {
                      if (value != null) setState(() => _methodCode = value);
                    },
                  ),
                ),
                const SizedBox(width: 12),
                SizedBox(
                  width: 110,
                  child: DropdownButtonFormField<String>(
                    initialValue: _currency,
                    decoration: const InputDecoration(labelText: 'Moneda'),
                    items: const [
                      DropdownMenuItem(value: 'USD', child: Text('USD')),
                      DropdownMenuItem(value: 'VES', child: Text('Bs')),
                      DropdownMenuItem(value: 'USDT', child: Text('USDT')),
                    ],
                    onChanged: (value) {
                      if (value != null) setState(() => _currency = value);
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 24),
            FilledButton(
              key: const Key('purchase-submit'),
              onPressed: _saving ? null : _submit,
              child: _saving
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Registrar compra'),
            ),
          ],
        ),
      ),
    );
  }
}
