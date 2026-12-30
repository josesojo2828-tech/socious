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
import '../dashboard/data/dashboard_api.dart';
import '../inventory/data/inventory_api.dart';
import '../inventory/data/product_models.dart';
import '../inventory/product_form_page.dart';
import 'data/pos_api.dart';

class _CartLine {
  _CartLine(this.product, this.quantity);

  final ProductSummary product;
  double quantity;
}

class _SaleOutcome {
  const _SaleOutcome({
    required this.saleNumber,
    required this.link,
    required this.excelStored,
  });

  final String saleNumber;
  final String? link;
  final bool excelStored;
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

final _money = NumberFormat.currency(
  locale: 'es_VE',
  symbol: r'$',
  decimalDigits: 2,
);

final _bs = NumberFormat.currency(
  locale: 'es_VE',
  symbol: 'Bs',
  decimalDigits: 2,
);

double _subtotalOf(List<_CartLine> cart) => cart.fold(
  0,
  (sum, line) => sum + line.product.salePriceUSD * line.quantity,
);

double _taxOf(List<_CartLine> cart) => cart.fold(
  0,
  (sum, line) =>
      sum + line.product.salePriceUSD * line.quantity * line.product.taxRate / 100,
);

double _totalOf(List<_CartLine> cart) => _subtotalOf(cart) + _taxOf(cart);

PaymentOption? _selectedMethod(List<PaymentOption>? options, String? code) {
  if (options == null || options.isEmpty) return null;
  if (code == null) return options.first;
  for (final option in options) {
    if (option.code == code) return option;
  }
  return options.first;
}

double _round(double value) => (value * 100).roundToDouble() / 100;

double _convertAmount(double totalUSD, String currency, RatesSnapshot? rates) {
  if (currency == 'USD' || rates == null) return _round(totalUSD);
  if (currency == 'VES') return _round(totalUSD * rates.rateBcv);
  final usdt = rates.rateUsdt == 0 ? 1 : rates.rateUsdt;
  return _round(totalUSD * rates.rateBcv / usdt);
}

String _plainQuantity(double value) {
  if (value == value.roundToDouble()) return value.toStringAsFixed(0);
  return value.toStringAsFixed(2);
}

/// Services and made-to-order items do not hold stock; everything else cannot
/// be sold past its available units.
bool _isStockLimited(ProductSummary product) =>
    !product.isService && !product.madeToOrder;

String _stockLimitMessage(ProductSummary product) =>
    'Solo hay ${_plainQuantity(product.stock)} ${product.unit} '
    'de ${product.name}.';

/// Point of sale: search and add products; the cart lives behind a bottom
/// summary bar that opens the checkout sheet (cart, client, payment). Registering
/// the sale is `POST /api/sales`; there is no online payment gateway.
class PosPage extends ConsumerStatefulWidget {
  const PosPage({super.key});

  @override
  ConsumerState<PosPage> createState() => _PosPageState();
}

class _PosPageState extends ConsumerState<PosPage> {
  final _search = TextEditingController();
  Timer? _debounce;
  String _query = '';
  String _kind = 'todos';
  String _stock = 'todos';
  final List<_CartLine> _cart = [];

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), () {
      if (mounted) setState(() => _query = value.trim());
    });
  }

  void _add(ProductSummary product) {
    if (product.isOutOfStock) {
      _toast('"${product.name}" no tiene stock.');
      return;
    }
    final index = _cart.indexWhere((line) => line.product.id == product.id);
    final inCart = index >= 0 ? _cart[index].quantity : 0.0;
    if (_isStockLimited(product) && inCart + 1 > product.stock) {
      _toast(_stockLimitMessage(product));
      return;
    }
    setState(() {
      if (index >= 0) {
        _cart[index].quantity += 1;
      } else {
        _cart.add(_CartLine(product, 1));
      }
      _search.clear();
      _query = '';
    });
  }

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

  /// Create the customer and hand it back to the checkout sheet.
  Future<ClientSummary?> _createClient() async {
    final created = await Navigator.of(context).push<ClientSummary>(
      MaterialPageRoute(builder: (_) => const ClientFormPage()),
    );
    if (created == null) return null;
    ref.invalidate(clientsProvider);
    return created;
  }

  Future<_SaleOutcome?> _submit(
    PaymentOption method,
    double amount,
    String? clientId,
  ) async {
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
        'clientId': ?clientId,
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
      if (!mounted) return null;
      ref.invalidate(posProductsProvider);
      ref.invalidate(dashboardProvider);
      setState(() => _cart.clear());
      return _SaleOutcome(
        saleNumber: saleNumber,
        link: link,
        excelStored: excelStored,
      );
    } on ApiException catch (error) {
      _toast(error.message);
      return null;
    } catch (error) {
      _toast('$error');
      return null;
    }
  }

  Future<void> _showSaleDone(_SaleOutcome outcome) async {
    if (!mounted) return;
    final theme = Theme.of(context);
    final saleNumber = outcome.saleNumber;
    final link = outcome.link;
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
                  outcome.excelStored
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

  Future<void> _openCart() async {
    final outcome = await showModalBottomSheet<_SaleOutcome>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => _SaleSheet(
        cart: _cart,
        onCartChanged: () {
          if (mounted) setState(() {});
        },
        onSubmit: _submit,
        onCreateClient: _createClient,
      ),
    );
    if (!mounted || outcome == null) return;
    await _showSaleDone(outcome);
  }

  void _toast(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final results = ref.watch(
      posProductsProvider(
        CatalogFilter(query: _query, kind: _kind, stock: _stock),
      ),
    );
    final rateBcv = ref.watch(ratesProvider).valueOrNull?.rateBcv;
    final total = _totalOf(_cart);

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
        Expanded(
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
        if (_cart.isNotEmpty)
          _TotalBar(
            total: total,
            rateBcv: rateBcv,
            onView: _openCart,
          ),
      ],
    );
  }
}

/// Compact summary while the cart has items: total in USD and BCV bolívares
/// plus the button that opens the checkout sheet.
class _TotalBar extends StatelessWidget {
  const _TotalBar({
    required this.total,
    required this.rateBcv,
    required this.onView,
  });

  final double total;
  final double? rateBcv;
  final VoidCallback onView;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final rate = rateBcv;
    final value = rate != null && rate > 0
        ? '${_money.format(total)} · ${_bs.format(total * rate)} BCV'
        : _money.format(total);

    return Material(
      color: theme.colorScheme.surfaceContainerHighest.withValues(alpha: 0.5),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'Total',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      value,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              FilledButton.icon(
                key: const Key('pos-view-cart'),
                style: FilledButton.styleFrom(
                  minimumSize: const Size(0, 48),
                ),
                onPressed: onView,
                icon: const Icon(Icons.receipt_long_outlined),
                label: const Text('Ver'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Checkout sheet: the full cart with quantity controls, totals, payment
/// method, amount, optional client and the submit button.
class _SaleSheet extends ConsumerStatefulWidget {
  const _SaleSheet({
    required this.cart,
    required this.onCartChanged,
    required this.onSubmit,
    required this.onCreateClient,
  });

  final List<_CartLine> cart;
  final VoidCallback onCartChanged;
  final Future<_SaleOutcome?> Function(
    PaymentOption method,
    double amount,
    String? clientId,
  )
  onSubmit;
  final Future<ClientSummary?> Function() onCreateClient;

  @override
  ConsumerState<_SaleSheet> createState() => _SaleSheetState();
}

class _SaleSheetState extends ConsumerState<_SaleSheet> {
  final _amount = TextEditingController();
  String? _methodCode;
  String? _clientId;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _syncAmount();
    });
  }

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  void _syncAmount() {
    final rates = ref.read(ratesProvider).valueOrNull;
    final options = ref.read(paymentOptionsProvider).valueOrNull;
    final method = _selectedMethod(options, _methodCode);
    if (method == null) return;
    final converted = _convertAmount(
      _totalOf(widget.cart),
      method.currency,
      rates,
    );
    _amount.text = converted.toStringAsFixed(2);
  }

  void _changeQuantity(_CartLine line, double delta) {
    if (delta > 0 &&
        _isStockLimited(line.product) &&
        line.quantity + delta > line.product.stock) {
      _toast(_stockLimitMessage(line.product));
      return;
    }
    setState(() {
      line.quantity += delta;
      if (line.quantity <= 0) widget.cart.remove(line);
    });
    widget.onCartChanged();
    _syncAmount();
    if (widget.cart.isEmpty && mounted) {
      Navigator.of(context).pop();
    }
  }

  Future<void> _createClient() async {
    final created = await widget.onCreateClient();
    if (created == null || !mounted) return;
    setState(() => _clientId = created.id);
  }

  void _toast(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _confirmClear() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('¿Vaciar el carrito?'),
        content: const Text('Se quitarán todos los productos de esta venta.'),
        actions: [
          TextButton(
            key: const Key('pos-clear-cancel'),
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            key: const Key('pos-clear-confirm'),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Vaciar'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    widget.cart.clear();
    widget.onCartChanged();
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _submitPressed(PaymentOption method) async {
    if (_saving) return;
    final amount = double.tryParse(_amount.text.replaceAll(',', '.'));
    if (amount == null || amount <= 0) {
      _toast('Revisá el monto a cobrar.');
      return;
    }
    setState(() => _saving = true);
    final outcome = await widget.onSubmit(method, amount, _clientId);
    if (!mounted) return;
    setState(() => _saving = false);
    if (outcome != null) Navigator.of(context).pop(outcome);
  }

  @override
  Widget build(BuildContext context) {
    final options = ref.watch(paymentOptionsProvider);
    final clients = ref.watch(clientsProvider(''));
    final rateBcv = ref.watch(ratesProvider).valueOrNull?.rateBcv;
    final theme = Theme.of(context);
    final method = _selectedMethod(options.valueOrNull, _methodCode);
    final total = _totalOf(widget.cart);

    ref.listen(ratesProvider, (_, _) => _syncAmount());
    ref.listen(paymentOptionsProvider, (_, _) => _syncAmount());

    final media = MediaQuery.of(context);
    final keyboard = media.viewInsets.bottom;
    final maxHeight = (media.size.height - keyboard) * 0.9;

    return Padding(
      padding: EdgeInsets.only(bottom: keyboard),
      child: SafeArea(
        top: false,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: maxHeight.clamp(240, 900)),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 4, 0),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            'Carrito',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(
                            '${widget.cart.fold<double>(0, (sum, line) => sum + line.quantity).toStringAsFixed(0)} u.',
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                    ),
                    TextButton.icon(
                      key: const Key('pos-clear-cart'),
                      onPressed: widget.cart.isEmpty ? null : _confirmClear,
                      icon: const Icon(Icons.delete_sweep_outlined, size: 18),
                      label: const Text('Vaciar'),
                    ),
                    IconButton(
                      tooltip: 'Cerrar',
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
              ),
              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (widget.cart.isEmpty)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 16),
                          child: Text('El carrito está vacío.'),
                        )
                      else
                        for (final line in widget.cart) _lineTile(line),
                      const Divider(),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text('Total'),
                          Text(
                            _money.format(total),
                            style: theme.textTheme.titleLarge?.copyWith(
                              fontWeight: FontWeight.w700,
                              fontFeatures: const [
                                FontFeature.tabularFigures(),
                              ],
                            ),
                          ),
                        ],
                      ),
                      if (rateBcv != null && rateBcv > 0) ...[
                        const SizedBox(height: 2),
                        Align(
                          alignment: Alignment.centerRight,
                          child: Text(
                            '${_bs.format(total * rateBcv)} BCV',
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 8),
                      options.when(
                        loading: () =>
                            const LinearProgressIndicator(minHeight: 2),
                        error: (error, _) => Text('$error'),
                        data: (list) => DropdownButtonFormField<String>(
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
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        key: const Key('pos-amount'),
                        controller: _amount,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: InputDecoration(
                          labelText: 'Monto ${method?.currency ?? ''}',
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
                            onPressed: _createClient,
                            icon: const Icon(Icons.person_add_alt_1),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      FilledButton.icon(
                        key: const Key('pos-submit'),
                        onPressed: (_saving || method == null)
                            ? null
                            : () => _submitPressed(method),
                        icon: _saving
                            ? const SizedBox(
                                height: 18,
                                width: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.point_of_sale),
                        label: const Text('Cobrar y registrar'),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _lineTile(_CartLine line) {
    final atStockLimit =
        _isStockLimited(line.product) &&
        line.quantity + 1 > line.product.stock;
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(line.product.name),
      subtitle: Text(
        '${_money.format(line.product.salePriceUSD)} · '
        '${_money.format(line.product.salePriceUSD * line.quantity)}'
        '${_isStockLimited(line.product) ? ' · stock ${_plainQuantity(line.product.stock)}' : ''}',
      ),
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          IconButton(
            onPressed: () => _changeQuantity(line, -1),
            icon: const Icon(Icons.remove_circle_outline),
          ),
          Text(
            _plainQuantity(line.quantity),
            style: const TextStyle(
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
          IconButton(
            key: const Key('pos-line-increase'),
            onPressed: atStockLimit
                ? null
                : () => _changeQuantity(line, 1),
            icon: const Icon(Icons.add_circle_outline),
          ),
        ],
      ),
    );
  }
}
