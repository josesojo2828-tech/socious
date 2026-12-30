import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api/api_exception.dart';
import '../../core/theme/theme_controller.dart';
import '../../shared/widgets/states.dart';
import 'data/settings_api.dart';

/// The switches a merchant actually changes from the phone.
class SettingsPage extends ConsumerStatefulWidget {
  const SettingsPage({super.key});

  @override
  ConsumerState<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends ConsumerState<SettingsPage> {
  bool _saving = false;

  Future<void> _patch(Map<String, dynamic> patch) async {
    setState(() => _saving = true);
    try {
      await ref.read(settingsApiProvider).update(patch);
      ref.invalidate(tenantSettingsProvider);
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.message)),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(tenantSettingsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Configuración'),
        bottom: _saving
            ? const PreferredSize(
                preferredSize: Size.fromHeight(2),
                child: LinearProgressIndicator(minHeight: 2),
              )
            : null,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const _SectionTitle('Apariencia'),
          const _AppearanceCard(),
          const SizedBox(height: 16),
          ...settings.when(
            loading: () => const [
              Padding(
                padding: EdgeInsets.symmetric(vertical: 32),
                child: Center(child: CircularProgressIndicator()),
              ),
            ],
            error: (error, _) => [
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 24),
                child: ErrorRetry(
                  message: '$error',
                  onRetry: () => ref.invalidate(tenantSettingsProvider),
                ),
              ),
            ],
            data: (value) => [
              const _SectionTitle('Caja'),
              Card(
                child: SwitchListTile(
                  title: const Text('Control de turnos'),
                  subtitle: const Text(
                    'La venta se ata a un turno de caja abierto.',
                  ),
                  value: value.shiftControl,
                  onChanged: (next) =>
                      _patch({'cash': {'shiftControl': next}}),
                ),
              ),
              const SizedBox(height: 16),
              const _SectionTitle('Monedas visibles'),
              Card(
                child: Column(
                  children: [
                    SwitchListTile(
                      title: const Text('USD'),
                      value: value.showUSD,
                      onChanged: (next) =>
                          _patch({'currencies': {'showUSD': next}}),
                    ),
                    SwitchListTile(
                      title: const Text('Bs (VES)'),
                      value: value.showVES,
                      onChanged: (next) =>
                          _patch({'currencies': {'showVES': next}}),
                    ),
                    SwitchListTile(
                      title: const Text('USDT'),
                      value: value.showUSDT,
                      onChanged: (next) =>
                          _patch({'currencies': {'showUSDT': next}}),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              const _SectionTitle('Inventario'),
              Card(
                child: Column(
                  children: [
                    SwitchListTile(
                      title: const Text('Materia prima (BOM)'),
                      subtitle: const Text(
                        'Productos compuestos y componentes.',
                      ),
                      value: value.useRawMaterials,
                      onChanged: (next) =>
                          _patch({'inventory': {'useRawMaterials': next}}),
                    ),
                    SwitchListTile(
                      title: const Text('Servicios'),
                      subtitle: const Text(
                        'El negocio vende servicios además de productos.',
                      ),
                      value: value.useServices,
                      onChanged: (next) =>
                          _patch({'inventory': {'useServices': next}}),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              Text(
                'Los cambios se guardan al instante.',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Device-local appearance: light, dark or follow the system.
class _AppearanceCard extends ConsumerWidget {
  const _AppearanceCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mode = ref.watch(themeControllerProvider);
    final theme = Theme.of(context);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Tema de la app', style: theme.textTheme.titleSmall),
            const SizedBox(height: 4),
            Text(
              'Elegí claro, oscuro o dejá que siga el sistema.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _modeChip(
                  ref,
                  mode,
                  ThemeMode.light,
                  'Claro',
                  Icons.light_mode_outlined,
                ),
                _modeChip(
                  ref,
                  mode,
                  ThemeMode.dark,
                  'Oscuro',
                  Icons.dark_mode_outlined,
                ),
                _modeChip(
                  ref,
                  mode,
                  ThemeMode.system,
                  'Sistema',
                  Icons.brightness_auto_outlined,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _modeChip(
    WidgetRef ref,
    ThemeMode current,
    ThemeMode value,
    String label,
    IconData icon,
  ) {
    return ChoiceChip(
      key: Key('theme-mode-${themeModeName(value)}'),
      label: Text(label),
      avatar: Icon(icon, size: 18),
      showCheckmark: false,
      selected: current == value,
      onSelected: (_) =>
          ref.read(themeControllerProvider.notifier).setMode(value),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8, left: 4),
      child: Text(
        text,
        style: Theme.of(context).textTheme.titleSmall?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
      ),
    );
  }
}
