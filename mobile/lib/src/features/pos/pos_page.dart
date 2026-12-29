import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/api/api_exception.dart';
import '../../core/config/app_config.dart';
import '../../core/exchange/rates.dart';
import '../../shared/widgets/states.dart';
import '../clients/client_form_page.dart';
import '../clients/data/clients_api.dart';
import '../inventory/data/inventory_api.dart';
import '../inventory/data/product_models.dart';
import '../inventory/product_form_page.dart';
import 'data/pos_api.dart';

class _CartLine {
  _CartLine(this.product, this.quantity);

  final ProductSummary product;
  double quantity;
}

const _kindLabels = <String, String>{
  'todos': 'Todos',
  'producto': 'Productos',
  'material': 'Materiales',
  'servicio': 'Servicios',
};

const _stockLabels = <String, String>{
  'todos': 'Todos',
  'con_stock': 'Con stock',
  'sin_stock': 'Sin stock',
  'bajo_pedido': 'Bajo pedido',
};

/// Point of sale: search, cart, totals and one collection. Registering the
/// sale is `POST /api/sales`; there is no online payment gateway.
class PosPage extends ConsumerStatefulWidget {
  const PosPage({super.key});

  @override
  ConsumerState<PosPage> createState() => _PosPageState();
}

class _PosPageState extends ConsumerState<PosPage> {
  final _search = TextEditingController();
  final _amount = TextEditingController();
  Timer? _debounce;
  String _query = '';
  String _kind = 'todos';
  String _stock = 'todos';
  final List<_CartLine> _cart = [];
  String? _methodCode;
  String? _clientId;
  bool _saving = false;

  static final _money = NumberFormat.currency(
    locale: 'es_VE',
    symbol: r'$',
    decimalDigits: 2,
  );

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _amount.dispose();
    super.dispose();
  }

  void _onChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), () {
      if (mounted) setState(() => _query = value.trim());
    });
  }

  double get _subtotal => _cart.fold(
    0,
    (sum, line) => sum + line.product.salePriceUSD * line.quantity,
  );

  double get _tax => _cart.fold(
    0,
    (sum, line) =>
        sum +
        line.product.salePriceUSD * line.quantity * line.product.taxRate / 100,
  );

  double get _total => _subtotal + _tax;

  void _add(ProductSummary product) {
    if (product.isOutOfStock) {
      _toast('"${product.name}" no tiene stock.');
      return;
    }
    final index = _cart.indexWhere((line) => line.product.id == product.id);
    setState(() {
      if (index >= 0) {
        _cart[index].quantity += 1;
      } else {
        _cart.add(_CartLine(product, 1));
      }
      _search.clear();
      _query = '';
    });
    _syncAmount();
  }

  void _changeQuantity(_CartLine line, double delta) {
    setState(() {
      line.quantity += delta;
      if (line.quantity <= 0) _cart.remove(line);
    });
    _syncAmount();
  }

  void _syncAmount() {
    final rates = ref.read(ratesProvider).valueOrNull;
    final options = ref.read(paymentOptionsProvider).valueOrNull;
    final method = _selectedMethod(options);
    if (method == null) return;

    final converted = _convert(_total, method.currency, rates);
    _amount.text = converted.toStringAsFixed(2);
  }

  PaymentOption? _selectedMethod(List<PaymentOption>? options) {
    if (options == null || options.isEmpty) return null;
    final code = _methodCode;
    if (code == null) return options.first;
    for (final option in options) {
      if (option.code == code) return option;
    }
    return options.first;
  }

  double _convert(double totalUSD, String currency, RatesSnapshot? rates) {
    if (currency == 'USD' || rates == null) return _round(totalUSD);
    if (currency == 'VES') return _round(totalUSD * rates.rateBcv);
    final usdt = rates.rateUsdt == 0 ? 1 : rates.rateUsdt;
    return _round(totalUSD * rates.rateBcv / usdt);
  }

  static double _round(double value) => (value * 100).roundToDouble() / 100;

  /// Create a product without leaving the sale; it lands straight in the cart.
  Future<void> _newProduct() async {
    final created = await Navigator.of(context).push<ProductSummary>(
      MaterialPageRoute(builder: (_) => const ProductFormPage()),
    );
    if (created == null) return;
    ref.invalidate(productsProvider);
    ref.invalidate(posProductsProvider);
    _add(created);
  }

  /// Create the customer and select it for this sale.
  Future<void> _newClient() async {
    final created = await Navigator.of(context).push<ClientSummary>(
      MaterialPageRoute(builder: (_) => const ClientFormPage()),
    );
    if (created == null) return;
    ref.invalidate(clientsProvider);
    setState(() => _clientId = created.id);
  }

  Future<void> _submit(PaymentOption method) async {
    if (_cart.isEmpty) {
      _toast('Agregá al menos un producto.');
      return;
    }

    final amount = double.tryParse(_amount.text.replaceAll(',', '.'));
    if (amount == null || amount <= 0) {
      _toast('Revisá el monto a cobrar.');
      return;
    }

    setState(() => _saving = true);
    try {
      final data = await ref.read(posApiProvider).createSale({
        'items': [
          for (final line in _cart)
            {
              'productId': line.product.id,
              'productName': line.product.name,
              'quantity': line.quantity,
              'unitPriceUSD': line.product.salePriceUSD,
              'taxRate': line.product.taxRate,
            },
        ],
        'payments': [
          {
            'amountOriginal': amount,
            'currency': method.currency,
            'paymentMethod': method.code,
          },
        ],
        if (_clientId != null) 'clientId': _clientId,
      });

      final saleNumber = '${data['saleNumber'] ?? ''}';
      final saleId = '${data['id'] ?? ''}';
      String? publicId = data['publicId'] as String?;
      var excelStored = false;
      if (saleId.isNotEmpty) {
        try {
          final excel = await ref
              .read(posApiProvider)
              .generateInvoiceExcel(saleId);
          publicId = (excel['publicId'] as String?) ?? publicId;
          excelStored = true;
        } catch (_) {
          // The sale exists; the public id from create may still work.
        }
      }
      final link = (publicId != null && publicId.isNotEmpty)
          ? '${AppConfig.publicBaseUrl}/f/$publicId'
          : null;
      if (!mounted) return;
      ref.invalidate(posProductsProvider);
      setState(() {
        _cart.clear();
        _clientId = null;
        _amount.clear();
      });
      await _showSaleDone(saleNumber, link, excelStored);
    } on ApiException catch (error) {
      _toast(error.message);
    } catch (error) {
      _toast('$error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _showSaleDone(
    String saleNumber,
    String? link,
    bool excelStored,
  ) async {
    if (!mounted) return;
    final theme = Theme.of(context);
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(
          saleNumber.isEmpty ? 'Venta registrada' : 'Factura $saleNumber',
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (link != null) ...[
                const Text('Enlace público de la factura:'),
                const SizedBox(height: 6),
                SelectableText(
                  link,
                  style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
                ),
                const SizedBox(height: 12),
                Text(
                  excelStored
                      ? 'Excel guardado en MinIO y disponible para descargar.'
                      : 'El enlace está disponible; el Excel no se pudo guardar ahora.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ] else
                const Text(
                  'No se pudo generar el enlace público de esta venta.',
                ),
            ],
          ),
        ),
        actions: [
          if (link != null)
            TextButton.icon(
              onPressed: () async {
                await Clipboard.setData(ClipboardData(text: link));
                _toast('Enlace copiado.');
              },
              icon: const Icon(Icons.copy, size: 18),
              label: const Text('Copiar enlace'),
            ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: const Text('Listo'),
          ),
        ],
      ),
    );
  }

  void _toast(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final options = ref.watch(paymentOptionsProvider);
    final clients = ref.watch(clientsProvider(''));
    final results = ref.watch(
      posProductsProvider(
        CatalogFilter(query: _query, kind: _kind, stock: _stock),
      ),
    );
    final method = _selectedMethod(options.valueOrNull);
    final theme = Theme.of(context);

    // Keep the collected amount in sync with the cart, the rates and the
    // method list (all three load asynchronously).
    ref.listen(ratesProvider, (_, _) => _syncAmount());
    ref.listen(paymentOptionsProvider, (_, _) => _syncAmount());

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: TextField(
            key: const Key('pos-search'),
            controller: _search,
            onChanged: _onChanged,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              hintText: 'Buscar producto para vender',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: IconButton(
                tooltip: 'Crear producto',
                onPressed: _newProduct,
                icon: const Icon(Icons.add_box_outlined),
              ),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final entry in _kindLabels.entries)
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: ChoiceChip(
                          label: Text(entry.value),
                          selected: _kind == entry.key,
                          showCheckmark: false,
                          visualDensity: VisualDensity.compact,
                          onSelected: (_) => setState(() => _kind = entry.key),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 6),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final entry in _stockLabels.entries)
                      Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: ChoiceChip(
                          label: Text(entry.value),
                          selected: _stock == entry.key,
                          showCheckmark: false,
                          visualDensity: VisualDensity.compact,
                          onSelected: (_) => setState(() => _stock = entry.key),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
        ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 240),
          child: results.when(
            loading: () => const LinearProgressIndicator(minHeight: 2),
            error: (error, _) => Padding(
              padding: const EdgeInsets.all(12),
              child: Text('$error'),
            ),
            data: (page) {
              if (page.isEmpty) {
                return const EmptyState(
                  message: 'No hay productos con esos filtros.',
                  icon: Icons.search_off,
                );
              }
              return ListView.builder(
                shrinkWrap: true,
                itemCount: page.items.length,
                itemBuilder: (context, index) {
                  final product = page.items[index];
                  final stock = product.isService
                      ? 'Servicio'
                      : product.madeToOrder
                      ? 'Bajo pedido'
                      : product.isOutOfStock
                      ? 'Sin stock'
                      : '${product.stock.toStringAsFixed(product.stock == product.stock.roundToDouble() ? 0 : 2)} ${product.unit}';
                  return ListTile(
                    dense: true,
                    leading: Icon(
                      product.isOutOfStock
                          ? Icons.remove_shopping_cart_outlined
                          : Icons.inventory_2_outlined,
                    ),
                    title: Text(product.name),
                    subtitle: Text(
                      '${_money.format(product.salePriceUSD)} · $stock',
                    ),
                    trailing: const Icon(Icons.add_circle_outline),
                    onTap: () => _add(product),
                  );
                },
              );
            },
          ),
        ),
        Expanded(
          child: _cart.isEmpty
              ? const EmptyState(
                  message: 'Carrito vacío. Buscá un producto para empezar.',
                  icon: Icons.shopping_basket_outlined,
                )
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                  itemCount: _cart.length,
                  separatorBuilder: (_, _) => const Divider(height: 1),
                  itemBuilder: (context, index) {
                    final line = _cart[index];
                    return ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(line.product.name),
                      subtitle: Text(
                        '${_money.format(line.product.salePriceUSD)} · '
                        '${_money.format(line.product.salePriceUSD * line.quantity)}',
                      ),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            onPressed: () => _changeQuantity(line, -1),
                            icon: const Icon(Icons.remove_circle_outline),
                          ),
                          Text(
                            _plain(line.quantity),
                            style: const TextStyle(
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),
                          ),
                          IconButton(
                            onPressed: () => _changeQuantity(line, 1),
                            icon: const Icon(Icons.add_circle_outline),
                          ),
                        ],
                      ),
                    );
                  },
                ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Total'),
                        Text(
                          _money.format(_total),
                          style: theme.textTheme.titleLarge?.copyWith(
                            fontWeight: FontWeight.w700,
                            fontFeatures: const [FontFeature.tabularFigures()],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    // The method label can be long ("Transferencia bancaria"),
                    // so it gets its own full-width row and the amount field
                    // sits below it.
                    options.when(
                      loading: () =>
                          const LinearProgressIndicator(minHeight: 2),
                      error: (error, _) => Text('$error'),
                      data: (list) => Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          DropdownButtonFormField<String>(
                            key: ValueKey(method?.code),
                            initialValue: method?.code,
                            isDense: true,
                            isExpanded: true,
                            decoration: const InputDecoration(
                              labelText: 'Cobro',
                            ),
                            items: [
                              for (final option in list)
                                DropdownMenuItem(
                                  value: option.code,
                                  child: Text(
                                    option.label,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                            ],
                            onChanged: (value) {
                              setState(() => _methodCode = value);
                              _syncAmount();
                            },
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: _amount,
                            keyboardType: const TextInputType.numberWithOptions(
                              decimal: true,
                            ),
                            decoration: InputDecoration(
                              labelText: 'Monto ${method?.currency ?? ''}',
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: clients.when(
                            loading: () => const SizedBox.shrink(),
                            error: (_, _) => const SizedBox.shrink(),
                            data: (page) => DropdownButtonFormField<String?>(
                              key: ValueKey(_clientId),
                              initialValue: _clientId,
                              isDense: true,
                              isExpanded: true,
                              decoration: const InputDecoration(
                                labelText: 'Cliente (opcional)',
                              ),
                              items: [
                                const DropdownMenuItem<String?>(
                                  value: null,
                                  child: Text('Sin cliente'),
                                ),
                                for (final client in page.items)
                                  DropdownMenuItem<String?>(
                                    value: client.id,
                                    child: Text(
                                      client.name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                              ],
                              onChanged: (value) =>
                                  setState(() => _clientId = value),
                            ),
                          ),
                        ),
                        IconButton(
                          tooltip: 'Crear cliente',
                          onPressed: _newClient,
                          icon: const Icon(Icons.person_add_alt_1),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    FilledButton.icon(
                      key: const Key('pos-submit'),
                      onPressed: (_saving || method == null)
                          ? null
                          : () => _submit(method),
                      icon: _saving
                          ? const SizedBox(
                              height: 18,
                              width: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.point_of_sale),
                      label: const Text('Cobrar y registrar'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  static String _plain(double value) {
    if (value == value.roundToDouble()) return value.toStringAsFixed(0);
    return value.toStringAsFixed(2);
  }
}
