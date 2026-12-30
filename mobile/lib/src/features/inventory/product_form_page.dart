import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_exception.dart';
import '../settings/data/settings_api.dart';
import '../suppliers/data/suppliers_api.dart';
import 'data/categories_api.dart';
import 'data/inventory_api.dart';
import 'data/product_draft.dart';
import 'data/product_models.dart';
import 'scan_page.dart';

const _statusOptions = <({String value, String label})>[
  (value: 'ACTIVE', label: 'Activo'),
  (value: 'INACTIVE', label: 'Inactivo'),
  (value: 'ON_SALE', label: 'En oferta'),
  (value: 'OUT_OF_STOCK', label: 'Sin stock'),
];

/// Which catalog opened the form: pre-seeds the type flags on create.
enum ProductPreset { standard, material, service }

class _ComponentEntry {
  _ComponentEntry({required this.componentId, required this.quantity});

  String componentId;
  final TextEditingController quantity;
}

class ProductFormPage extends ConsumerStatefulWidget {
  const ProductFormPage({
    super.key,
    this.initial,
    this.preset = ProductPreset.standard,
  });

  /// `null` creates; a product edits it with PATCH semantics.
  final ProductSummary? initial;
  final ProductPreset preset;

  @override
  ConsumerState<ProductFormPage> createState() => _ProductFormPageState();
}

class _ProductFormPageState extends ConsumerState<ProductFormPage> {
  final _form = GlobalKey<FormState>();
  late final TextEditingController _name;
  late final TextEditingController _sku;
  late final TextEditingController _barcode;
  late final TextEditingController _color;
  late final TextEditingController _description;
  late final TextEditingController _salePrice;
  late final TextEditingController _costPrice;
  late final TextEditingController _stock;
  late final TextEditingController _minStock;
  late final TextEditingController _taxRate;
  late final TextEditingController _wholesalePrice;
  late final TextEditingController _wholesaleMin;
  late final TextEditingController _duration;
  late String _unit;
  late String _status;
  late bool _isService;
  late bool _isPublic;
  late bool _madeToOrder;
  late bool _isRawMaterial;
  String? _categoryId;
  String? _supplierId;
  bool _saving = false;
  String? _error;
  final List<_ComponentEntry> _components = [];

  bool get _isEdit => widget.initial != null;

  @override
  void initState() {
    super.initState();
    final initial = widget.initial;
    _name = TextEditingController(text: initial?.name ?? '');
    _sku = TextEditingController(text: initial?.sku ?? '');
    _barcode = TextEditingController(text: initial?.barcode ?? '');
    _color = TextEditingController(text: initial?.color ?? '');
    _description = TextEditingController(text: initial?.description ?? '');
    _salePrice = TextEditingController(
      text: initial == null ? '' : _plain(initial.salePriceUSD),
    );
    _costPrice = TextEditingController(
      text: initial == null ? '' : _plain(initial.costPriceUSD),
    );
    _stock = TextEditingController(
      text: initial == null ? '' : _plain(initial.stock),
    );
    _minStock = TextEditingController(
      text: initial == null ? '' : _plain(initial.minStock),
    );
    _taxRate = TextEditingController(
      text: initial == null ? '' : _plain(initial.taxRate),
    );
    _wholesalePrice = TextEditingController(
      text: initial?.wholesalePriceUSD == null
          ? ''
          : _plain(initial!.wholesalePriceUSD!),
    );
    _wholesaleMin = TextEditingController(
      text: initial?.wholesaleMinQuantity == null
          ? ''
          : _plain(initial!.wholesaleMinQuantity!),
    );
    _duration = TextEditingController(
      text: '${initial?.durationMinutes ?? 30}',
    );
    _unit = initial?.unit ?? 'UND';
    _status = initial?.status ?? 'ACTIVE';
    _isService =
        initial?.isService ?? widget.preset == ProductPreset.service;
    _isPublic = initial?.isPublic ?? false;
    _madeToOrder = initial?.madeToOrder ?? false;
    _isRawMaterial =
        initial?.isRawMaterial ?? widget.preset == ProductPreset.material;
    _categoryId = initial?.categoryId;
    _supplierId = initial?.supplierId;
    for (final row in initial?.components ?? const <ProductComponentRow>[]) {
      _components.add(
        _ComponentEntry(
          componentId: row.componentId,
          quantity: TextEditingController(text: _plain(row.quantity)),
        ),
      );
    }
  }

  static String _plain(double value) {
    if (value == value.roundToDouble()) return value.toStringAsFixed(0);
    return value.toStringAsFixed(2);
  }

  @override
  void dispose() {
    for (final controller in [
      _name,
      _sku,
      _barcode,
      _color,
      _description,
      _salePrice,
      _costPrice,
      _stock,
      _minStock,
      _taxRate,
      _wholesalePrice,
      _wholesaleMin,
      _duration,
    ]) {
      controller.dispose();
    }
    for (final entry in _components) {
      entry.quantity.dispose();
    }
    super.dispose();
  }

  double? _number(TextEditingController controller) {
    final text = controller.text.trim();
    if (text.isEmpty) return null;
    return double.tryParse(text.replaceAll(',', '.'));
  }

  Color? _parseColor(String raw) {
    final text = raw.trim();
    if (!RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(text)) return null;
    return Color(int.parse('FF${text.substring(1)}', radix: 16));
  }

  Future<void> _scanBarcode() async {
    final code = await Navigator.of(
      context,
    ).push<String>(MaterialPageRoute(builder: (_) => const ScanPage()));
    if (!mounted || code == null) return;
    setState(() => _barcode.text = code);
  }

  String? _nonNegative(
    TextEditingController controller, {
    bool required = false,
    bool positive = false,
  }) {
    final raw = controller.text.trim();
    if (raw.isEmpty) return required ? 'Obligatorio.' : null;
    final value = _number(controller);
    if (value == null) return 'Número inválido.';
    if (positive && value <= 0) return 'Debe ser mayor que cero.';
    if (!positive && value < 0) return 'No puede ser negativo.';
    return null;
  }

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _error = null;
    });

    final duration = int.tryParse(_duration.text.trim()) ?? 30;
    final initialDuration = widget.initial?.durationMinutes ?? 30;
    final includeDuration =
        _isService && (duration != 30 || initialDuration != 30);

    // The recipe/BOM section only exists when the tenant enabled raw
    // materials; when hidden the PATCH must not touch the stored components.
    final includeComponents =
        ref.read(tenantSettingsProvider).valueOrNull?.useRawMaterials == true;
    final draftComponents = includeComponents
        ? [
            for (final entry in _components)
              ProductDraftComponent(
                componentId: entry.componentId,
                quantity: _number(entry.quantity) ?? 0,
              ),
          ]
        : null;

    final draft = ProductDraft(
      name: _name.text,
      sku: _sku.text,
      barcode: _barcode.text,
      color: _color.text,
      description: _description.text,
      unit: _unit,
      status: _status,
      salePriceUSD: _number(_salePrice) ?? 0,
      costPriceUSD: _number(_costPrice) ?? 0,
      taxRate: _number(_taxRate) ?? 0,
      minStock: _number(_minStock) ?? 0,
      stock: _number(_stock),
      wholesalePriceUSD: _number(_wholesalePrice),
      wholesaleMinQuantity: _number(_wholesaleMin),
      isService: _isService,
      isPublic: _isPublic,
      madeToOrder: _madeToOrder,
      isRawMaterial: _isRawMaterial,
      durationMinutes: includeDuration ? duration : null,
      categoryId: _categoryId,
      supplierId: _supplierId,
      components: draftComponents,
    );

    try {
      final api = ref.read(inventoryApiProvider);
      final saved = _isEdit
          ? await api.update(widget.initial!.id, draft.toJson(editing: true))
          : await api.create(draft.toJson(editing: false));
      ref.invalidate(rawMaterialsProvider);
      ref.invalidate(recipesProvider);
      if (mounted) Navigator.of(context).pop(saved);
    } on ApiException catch (error) {
      setState(() {
        _saving = false;
        _error = error.message;
      });
    } catch (error) {
      setState(() {
        _saving = false;
        _error = '$error';
      });
    }
  }

  Widget _sectionTitle(BuildContext context, String label) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 20, bottom: 8),
      child: Text(
        label.toUpperCase(),
        style: TextStyle(
          color: theme.colorScheme.primary,
          fontSize: 11,
          fontWeight: FontWeight.w800,
          letterSpacing: 1.4,
        ),
      ),
    );
  }

  Widget _switchTile({
    required String title,
    required String subtitle,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    return SwitchListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(title),
      subtitle: Text(subtitle),
      value: value,
      onChanged: onChanged,
    );
  }

  void _addComponent(List<ProductSummary> materials) {
    if (materials.isEmpty) return;
    setState(() {
      _components.add(
        _ComponentEntry(
          componentId: materials.first.id,
          quantity: TextEditingController(text: '1'),
        ),
      );
    });
  }

  Widget _componentRow(
    BuildContext context,
    int index,
    List<ProductSummary> materials,
  ) {
    final entry = _components[index];
    final options = [...materials];
    if (entry.componentId.isNotEmpty &&
        !options.any((material) => material.id == entry.componentId)) {
      // The stored component stays selectable even if the picker slice lacks it.
      final known = widget.initial?.components
          .where((row) => row.componentId == entry.componentId)
          .firstOrNull;
      options.insert(
        0,
        ProductSummary(
          id: entry.componentId,
          name: known?.componentName.isNotEmpty == true
              ? known!.componentName
              : 'Materia prima',
          sku: known?.sku ?? '',
          unit: known?.unit ?? 'UND',
          salePriceUSD: 0,
          stock: known?.stock ?? 0,
          taxRate: 0,
          minStock: 0,
          status: 'ACTIVE',
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: DropdownButtonFormField<String>(
              key: ObjectKey(entry),
              initialValue: entry.componentId.isEmpty
                  ? null
                  : entry.componentId,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Materia prima'),
              items: [
                for (final material in options)
                  DropdownMenuItem(
                    value: material.id,
                    child: Text(
                      material.sku.isEmpty
                          ? material.name
                          : '${material.name} (${material.sku})',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
              ],
              onChanged: (value) {
                if (value != null) setState(() => entry.componentId = value);
              },
            ),
          ),
          const SizedBox(width: 8),
          SizedBox(
            width: 92,
            child: TextFormField(
              key: ObjectKey(entry.quantity),
              controller: entry.quantity,
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
              decoration: const InputDecoration(labelText: 'Cantidad'),
              validator: (value) {
                final parsed = double.tryParse(
                  (value ?? '').trim().replaceAll(',', '.'),
                );
                if (parsed == null || parsed <= 0) return '> 0';
                return null;
              },
            ),
          ),
          IconButton(
            tooltip: 'Quitar componente',
            onPressed: () {
              final removed = _components[index];
              setState(() => _components.removeAt(index));
              WidgetsBinding.instance.addPostFrameCallback(
                (_) => removed.quantity.dispose(),
              );
            },
            icon: const Icon(Icons.delete_outline),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;

    final categoriesAsync = ref.watch(categoryOptionsProvider);
    final categoryOptions = [
      ...(categoriesAsync.valueOrNull ?? const <CategoryOption>[]),
    ];
    if (_categoryId != null &&
        !categoryOptions.any((option) => option.id == _categoryId)) {
      categoryOptions.insert(
        0,
        CategoryOption(
          id: _categoryId!,
          name: widget.initial?.categoryName ?? 'Categoría actual',
        ),
      );
    }

    final suppliersAsync = ref.watch(supplierOptionsProvider);
    final supplierOptions = [
      ...(suppliersAsync.valueOrNull ?? const <SupplierSummary>[]),
    ];
    if (_supplierId != null &&
        !supplierOptions.any((option) => option.id == _supplierId)) {
      supplierOptions.insert(
        0,
        SupplierSummary(
          id: _supplierId!,
          name: widget.initial?.supplierName ?? 'Proveedor actual',
        ),
      );
    }

    final unitsAsync = ref.watch(unitOptionsProvider);
    final unitOptions = <String>{
      ...(unitsAsync.valueOrNull ?? kDefaultProductUnits),
      _unit,
    }.toList();

    final settings = ref.watch(tenantSettingsProvider).valueOrNull;
    final showWholesale = settings?.wholesaler ?? false;
    final showRawMaterialToggle =
        settings?.useRawMaterials == true || _isRawMaterial;
    final showComponents = settings?.useRawMaterials == true;
    final showPublicToggle =
        settings == null || settings.hasCatalogOnline || _isPublic;
    final materials =
        ref.watch(rawMaterialsProvider).valueOrNull ??
        const <ProductSummary>[];

    final previewColor = _parseColor(_color.text);
    final materialPreset =
        (widget.initial?.isRawMaterial ?? false) ||
        widget.preset == ProductPreset.material;
    final salePriceRequired = !materialPreset || _isService;
    final appBarTitle = _isEdit
        ? 'Editar ${widget.initial!.isService ? 'servicio' : widget.initial!.isRawMaterial ? 'material' : 'producto'}'
        : switch (widget.preset) {
            ProductPreset.material => 'Nuevo material',
            ProductPreset.service => 'Nuevo servicio',
            ProductPreset.standard => 'Nuevo producto',
          };

    return Scaffold(
      appBar: AppBar(title: Text(appBarTitle)),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
          children: [
            _sectionTitle(context, 'Información'),
            TextFormField(
              key: const Key('product-name'),
              controller: _name,
              textCapitalization: TextCapitalization.sentences,
              maxLength: 200,
              decoration: const InputDecoration(
                labelText: 'Nombre *',
                counterText: '',
              ),
              validator: (value) => (value == null || value.trim().isEmpty)
                  ? 'El nombre es obligatorio.'
                  : null,
            ),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: TextFormField(
                    key: const Key('product-sku'),
                    controller: _sku,
                    maxLength: 60,
                    decoration: const InputDecoration(
                      labelText: 'SKU',
                      counterText: '',
                    ),
                    validator: (value) {
                      final text = (value ?? '').trim();
                      if (text.isEmpty) return null;
                      if (!RegExp(r'^[A-Za-z0-9._-]+$').hasMatch(text)) {
                        return 'Solo letras, números, . _ -';
                      }
                      return null;
                    },
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextFormField(
                    key: const Key('product-barcode'),
                    controller: _barcode,
                    maxLength: 60,
                    decoration: InputDecoration(
                      labelText: 'Código de barras',
                      counterText: '',
                      suffixIcon: IconButton(
                        tooltip: 'Escanear código',
                        onPressed: _scanBarcode,
                        icon: const Icon(Icons.qr_code_scanner_rounded),
                      ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextFormField(
              key: const Key('product-description'),
              controller: _description,
              maxLines: 3,
              maxLength: 2000,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                labelText: 'Descripción',
                alignLabelWithHint: true,
                counterText: '',
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                AnimatedBuilder(
                  animation: _color,
                  builder: (context, _) => Container(
                    width: 22,
                    height: 22,
                    decoration: BoxDecoration(
                      color: previewColor ?? scheme.surfaceContainerHighest,
                      shape: BoxShape.circle,
                      border: Border.all(color: scheme.outlineVariant),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: TextFormField(
                    key: const Key('product-color'),
                    controller: _color,
                    maxLength: 32,
                    decoration: const InputDecoration(
                      labelText: 'Color',
                      hintText: '#261a66 o Azul',
                      counterText: '',
                    ),
                  ),
                ),
              ],
            ),

            _sectionTitle(context, 'Precios e impuestos'),
            Row(
              children: [
                Expanded(
                  child: TextFormField(
                    key: const Key('product-sale-price'),
                    controller: _salePrice,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    decoration: InputDecoration(
                      labelText: salePriceRequired
                          ? 'Precio venta USD *'
                          : 'Precio venta USD',
                    ),
                    validator: (value) =>
                        _nonNegative(_salePrice, required: salePriceRequired),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextFormField(
                    key: const Key('product-cost-price'),
                    controller: _costPrice,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    decoration: const InputDecoration(labelText: 'Costo USD'),
                    validator: (value) => _nonNegative(_costPrice),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: TextFormField(
                    controller: _taxRate,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    decoration: const InputDecoration(labelText: 'IVA %'),
                    validator: (value) => _nonNegative(_taxRate),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _unit,
                    decoration: const InputDecoration(labelText: 'Unidad'),
                    items: [
                      for (final unit in unitOptions)
                        DropdownMenuItem(value: unit, child: Text(unit)),
                    ],
                    onChanged: (value) {
                      if (value != null) setState(() => _unit = value);
                    },
                  ),
                ),
              ],
            ),
            if (showWholesale) ...[
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextFormField(
                      controller: _wholesalePrice,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      decoration: const InputDecoration(
                        labelText: 'Precio mayoreo USD',
                      ),
                      validator: (value) => _nonNegative(_wholesalePrice),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: TextFormField(
                      controller: _wholesaleMin,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      decoration: const InputDecoration(
                        labelText: 'Mínimo mayoreo',
                      ),
                      validator: (value) =>
                          _nonNegative(_wholesaleMin, positive: true),
                    ),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _status,
              decoration: const InputDecoration(labelText: 'Estado'),
              items: [
                for (final option in _statusOptions)
                  DropdownMenuItem(
                    value: option.value,
                    child: Text(option.label),
                  ),
              ],
              onChanged: (value) {
                if (value != null) setState(() => _status = value);
              },
            ),

            _sectionTitle(context, 'Clasificación'),
            DropdownButtonFormField<String?>(
              initialValue: _categoryId,
              decoration: InputDecoration(
                labelText: 'Categoría',
                helperText: categoriesAsync.isLoading ? 'Cargando…' : null,
              ),
              items: [
                const DropdownMenuItem<String?>(
                  value: null,
                  child: Text('Sin categoría'),
                ),
                for (final option in categoryOptions)
                  DropdownMenuItem<String?>(
                    value: option.id,
                    child: Text(option.label),
                  ),
              ],
              onChanged: (value) => setState(() => _categoryId = value),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String?>(
              initialValue: _supplierId,
              decoration: InputDecoration(
                labelText: 'Proveedor',
                helperText: suppliersAsync.isLoading ? 'Cargando…' : null,
              ),
              items: [
                const DropdownMenuItem<String?>(
                  value: null,
                  child: Text('Sin proveedor'),
                ),
                for (final supplier in supplierOptions)
                  DropdownMenuItem<String?>(
                    value: supplier.id,
                    child: Text(supplier.name),
                  ),
              ],
              onChanged: (value) => setState(() => _supplierId = value),
            ),

            _sectionTitle(context, 'Tipo de producto'),
            _switchTile(
              title: 'Es un servicio',
              subtitle: 'No controla stock.',
              value: _isService,
              onChanged: (value) => setState(() => _isService = value),
            ),
            if (_isService)
              TextFormField(
                key: const Key('product-duration'),
                controller: _duration,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'Duración del servicio (min)',
                  helperText: 'Bloque que ocupa en la agenda y reservas.',
                ),
                validator: (value) {
                  final minutes = int.tryParse((value ?? '').trim());
                  if (minutes == null || minutes < 5 || minutes > 480) {
                    return 'Entre 5 y 480 minutos.';
                  }
                  return null;
                },
              ),
            if (!_isService)
              _switchTile(
                title: 'Bajo pedido',
                subtitle: 'Se puede vender aunque no haya stock.',
                value: _madeToOrder,
                onChanged: (value) => setState(() => _madeToOrder = value),
              ),
            if (showRawMaterialToggle)
              _switchTile(
                title: 'Materia prima',
                subtitle: 'Se puede usar como componente de otros productos.',
                value: _isRawMaterial,
                onChanged: (value) => setState(() => _isRawMaterial = value),
              ),
            if (showPublicToggle)
              _switchTile(
                title: 'Visible en la tienda',
                subtitle: 'Aparece en el catálogo público en línea.',
                value: _isPublic,
                onChanged: (value) => setState(() => _isPublic = value),
              ),

            if (showComponents) ...[
              _sectionTitle(context, 'Componentes (receta)'),
              Text(
                'Al vender este producto se descuentan del stock, uno por unidad '
                'vendida.',
                style: TextStyle(
                  fontSize: 12.5,
                  color: scheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 8),
              if (materials.isEmpty)
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: scheme.surfaceContainerHighest.withValues(
                      alpha: 0.5,
                    ),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    'No hay materiales cargados. Crealos en la pestaña '
                    'Materiales y volvé a editar este producto.',
                    style: TextStyle(
                      fontSize: 12.5,
                      color: scheme.onSurfaceVariant,
                    ),
                  ),
                )
              else ...[
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    key: const Key('product-add-component'),
                    onPressed: () => _addComponent(materials),
                    icon: const Icon(Icons.add, size: 18),
                    label: const Text('Agregar componente'),
                  ),
                ),
                if (_components.isEmpty)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text(
                      'Sin componentes: este producto se vende sin consumir '
                      'inventario.',
                      style: TextStyle(
                        fontSize: 12,
                        color: scheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                for (var i = 0; i < _components.length; i += 1)
                  _componentRow(context, i, materials),
              ],
            ],

            if (!_isService) ...[
              _sectionTitle(context, 'Inventario'),
              if (_isEdit) ...[
                TextFormField(
                  controller: _stock,
                  enabled: false,
                  decoration: const InputDecoration(
                    labelText: 'Stock actual',
                    helperText:
                        'El stock se modifica con movimientos de inventario.',
                  ),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _minStock,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(labelText: 'Stock mínimo'),
                  validator: (value) => _nonNegative(_minStock),
                ),
              ] else
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _stock,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Stock inicial',
                        ),
                        validator: (value) => _nonNegative(_stock),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _minStock,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Stock mínimo',
                        ),
                        validator: (value) => _nonNegative(_minStock),
                      ),
                    ),
                  ],
                ),
            ],

            if (_error != null) ...[
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: scheme.errorContainer,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  _error!,
                  style: TextStyle(
                    color: scheme.onErrorContainer,
                    fontSize: 13,
                  ),
                ),
              ),
            ],
            const SizedBox(height: 24),
            FilledButton(
              onPressed: _saving ? null : _submit,
              child: _saving
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Text(
                      _isEdit
                          ? 'Guardar cambios'
                          : switch (widget.preset) {
                              ProductPreset.material => 'Crear material',
                              ProductPreset.service => 'Crear servicio',
                              ProductPreset.standard => 'Crear producto',
                            },
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
