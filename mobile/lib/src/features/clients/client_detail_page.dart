import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/api/api_exception.dart';
import '../../shared/widgets/states.dart';
import 'client_form_page.dart';
import 'data/clients_api.dart';

/// Client detail: identity, credit line, outstanding balance and the payments
/// applied to the open sales (web parity: `/dashboard/clientes` detail card).
class ClientDetailPage extends ConsumerStatefulWidget {
  const ClientDetailPage({super.key, required this.clientId});

  final String clientId;

  @override
  ConsumerState<ClientDetailPage> createState() => _ClientDetailPageState();
}

class _ClientDetailPageState extends ConsumerState<ClientDetailPage> {
  final _amount = TextEditingController();
  final _reference = TextEditingController();
  String _methodCode = 'CASH_USD';
  bool _saving = false;
  String? _error;

  static final _money = NumberFormat.currency(
    locale: 'es_VE',
    symbol: r'$',
    decimalDigits: 2,
  );

  @override
  void dispose() {
    _amount.dispose();
    _reference.dispose();
    super.dispose();
  }

  Future<void> _edit(ClientSummary client) async {
    final saved = await Navigator.of(context).push<ClientSummary>(
      MaterialPageRoute(builder: (_) => ClientFormPage(initial: client)),
    );
    if (saved != null && mounted) {
      ref.invalidate(clientProvider(widget.clientId));
      ref.invalidate(clientsProvider);
    }
  }

  Future<void> _pay(ClientBalance balance) async {
    final amount = double.tryParse(_amount.text.trim().replaceAll(',', '.'));
    if (amount == null || amount <= 0) {
      setState(() => _error = 'Escribí un monto mayor que cero.');
      return;
    }
    if (amount > balance.outstandingUSD + 0.001) {
      setState(() => _error = 'El monto supera el saldo pendiente.');
      return;
    }

    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref
          .read(clientsApiProvider)
          .applyPayment(
            widget.clientId,
            amountUSD: amount,
            methodCode: _methodCode,
          );
      if (!mounted) return;
      _amount.clear();
      _reference.clear();
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Abono registrado.')));
      ref.invalidate(clientProvider(widget.clientId));
      ref.invalidate(clientsProvider);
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
    final client = ref.watch(clientProvider(widget.clientId));
    final balance = ref.watch(clientBalanceProvider(widget.clientId));
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: Text(client.valueOrNull?.name ?? 'Cliente'),
        actions: [
          if (client.valueOrNull != null)
            IconButton(
              tooltip: 'Editar cliente',
              onPressed: () => _edit(client.valueOrNull!),
              icon: const Icon(Icons.edit_outlined),
            ),
        ],
      ),
      body: client.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => ErrorRetry(
          message: '$error',
          onRetry: () => ref.invalidate(clientProvider(widget.clientId)),
        ),
        data: (item) => ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          children: [
            Row(
              children: [
                CircleAvatar(
                  radius: 26,
                  child: Text(
                    item.name.trim().isEmpty
                        ? '?'
                        : item.name.trim()[0].toUpperCase(),
                    style: const TextStyle(fontSize: 20),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.name,
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        [
                          if (item.taxId?.isNotEmpty ?? false) item.taxId!,
                          if (item.phone?.isNotEmpty ?? false) item.phone!,
                          if (item.email?.isNotEmpty ?? false) item.email!,
                        ].join(' · '),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            balance.when(
              loading: () => const LinearProgressIndicator(minHeight: 2),
              error: (error, _) => Text('$error'),
              data: (data) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Card(
                    child: Column(
                      children: [
                        _Row(
                          label: 'Saldo pendiente',
                          value: _money.format(data.outstandingUSD),
                          emphasis: !data.isSettled,
                        ),
                        _Row(
                          label: 'Límite de crédito',
                          value: _money.format(data.creditLimitUSD),
                        ),
                        _Row(
                          label: 'Crédito disponible',
                          value: _money.format(data.availableCreditUSD),
                        ),
                        if (data.totalPaidUSD > 0)
                          _Row(
                            label: 'Total abonado',
                            value: _money.format(data.totalPaidUSD),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (!data.isSettled) ...[
                    Text(
                      'Registrar abono',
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
                            if (_error != null) ...[
                              Text(
                                _error!,
                                style: TextStyle(
                                  color: theme.colorScheme.error,
                                  fontSize: 13,
                                ),
                              ),
                              const SizedBox(height: 8),
                            ],
                            TextField(
                              key: const Key('client-payment-amount'),
                              controller: _amount,
                              keyboardType:
                                  const TextInputType.numberWithOptions(
                                    decimal: true,
                                  ),
                              decoration: const InputDecoration(
                                labelText: 'Monto USD *',
                              ),
                            ),
                            const SizedBox(height: 12),
                            DropdownButtonFormField<String>(
                              initialValue: _methodCode,
                              isExpanded: true,
                              decoration: const InputDecoration(
                                labelText: 'Método',
                              ),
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
                                DropdownMenuItem(
                                  value: 'ZELLE',
                                  child: Text('Zelle'),
                                ),
                                DropdownMenuItem(
                                  value: 'USDT_BINANCE',
                                  child: Text('USDT (Binance)'),
                                ),
                              ],
                              onChanged: (value) {
                                if (value != null) {
                                  setState(() => _methodCode = value);
                                }
                              },
                            ),
                            const SizedBox(height: 12),
                            TextField(
                              controller: _reference,
                              decoration: const InputDecoration(
                                labelText: 'Referencia (opcional)',
                              ),
                            ),
                            const SizedBox(height: 12),
                            FilledButton(
                              key: const Key('client-payment-submit'),
                              onPressed: _saving ? null : () => _pay(data),
                              child: _saving
                                  ? const SizedBox(
                                      height: 18,
                                      width: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : const Text('Registrar abono'),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                  if (data.payments.isNotEmpty) ...[
                    const SizedBox(height: 20),
                    Text(
                      'Abonos registrados',
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Card(
                      child: Column(
                        children: [
                          for (final payment in data.payments)
                            ListTile(
                              dense: true,
                              title: Text(
                                _money.format(payment.amountUSD),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              subtitle: Text(
                                [
                                  if (payment.methodCode != null)
                                    payment.methodCode!,
                                  if (payment.reference != null &&
                                      payment.reference!.isNotEmpty)
                                    payment.reference!,
                                ].join(' · '),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 16),
            Card(
              child: Column(
                children: [
                  if (item.city?.isNotEmpty ?? false)
                    _Row(label: 'Ciudad', value: item.city!),
                  if (item.state?.isNotEmpty ?? false)
                    _Row(label: 'Estado', value: item.state!),
                  if (item.address?.isNotEmpty ?? false)
                    _Row(label: 'Dirección', value: item.address!),
                  if (item.notes?.isNotEmpty ?? false)
                    _Row(label: 'Notas', value: item.notes!),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.label, required this.value, this.emphasis = false});

  final String label;
  final String value;
  final bool emphasis;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListTile(
      dense: true,
      title: Text(label),
      trailing: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 220),
        child: Text(
          value,
          textAlign: TextAlign.end,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            fontWeight: FontWeight.w600,
            color: emphasis ? theme.colorScheme.error : null,
          ),
        ),
      ),
    );
  }
}
