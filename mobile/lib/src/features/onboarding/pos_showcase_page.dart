import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/app_theme.dart';
import '../auth/showcase_state.dart';
import 'showcase_shell.dart';

/// Demo BCV rate used by the animated POS storyboard.
const double _kBcvRate = 73.50;

class _DemoProduct {
  const _DemoProduct({
    required this.name,
    required this.priceUsd,
    required this.icon,
    required this.tileColor,
    required this.iconColor,
  });

  final String name;
  final double priceUsd;
  final IconData icon;
  final Color tileColor;
  final Color iconColor;
}

const _products = <_DemoProduct>[
  _DemoProduct(
    name: 'Café molido',
    priceUsd: 4.50,
    icon: Icons.coffee_rounded,
    tileColor: Color(0xFFF3E1D5),
    iconColor: Color(0xFF8B4A2B),
  ),
  _DemoProduct(
    name: 'Queso blanco',
    priceUsd: 5.80,
    icon: Icons.breakfast_dining_rounded,
    tileColor: Color(0xFFFBF0C9),
    iconColor: Color(0xFFB07A19),
  ),
  _DemoProduct(
    name: 'Harina PAN',
    priceUsd: 1.20,
    icon: Icons.rice_bowl_rounded,
    tileColor: Color(0xFFE3ECFB),
    iconColor: Color(0xFF3563C9),
  ),
  _DemoProduct(
    name: 'Jabón azul',
    priceUsd: 2.00,
    icon: Icons.soap_rounded,
    tileColor: Color(0xFFE7E9FB),
    iconColor: Color(0xFF5361B7),
  ),
];

String _decimal(double value, [int digits = 2]) =>
    value.toStringAsFixed(digits).replaceAll('.', ',');

String _usd(double value) => '\$${_decimal(value)}';
String _bs(double value) => 'Bs ${_decimal(value)}';

/// Smooth 0..1 interpolation over a window of the master timeline.
double _interval(
  double t,
  double start,
  double end, [
  Curve curve = Curves.easeOutCubic,
]) {
  if (t <= start) return 0;
  if (t >= end) return 1;
  return curve.transform((t - start) / (end - start));
}

double _tapPulse(double t, double center) {
  const halfWidth = 0.032;
  final distance = (t - center).abs();
  if (distance >= halfWidth) return 0;
  return Curves.easeOut.transform(1 - distance / halfWidth);
}

double _cursorPulse(double t) {
  var pulse = 0.0;
  for (final center in const [0.13, 0.23, 0.33, 0.38, 0.52]) {
    pulse = math.max(pulse, _tapPulse(t, center));
  }
  return pulse;
}

double _totalForTimeline(double t) {
  if (t < 0.13) return 0;
  if (t < 0.23) return 4.50;
  if (t < 0.33) return 10.30;
  if (t < 0.38) return 11.50;
  final progress = _interval(t, 0.38, 0.48);
  return 11.50 + 1.20 * progress;
}

int _harinaQty(double t) => t >= 0.38 ? 2 : (t >= 0.33 ? 1 : 0);

int _unitsCount(double t) {
  var units = 0;
  if (t >= 0.13) units += 1;
  if (t >= 0.23) units += 1;
  units += _harinaQty(t);
  return units;
}

Offset _cursorPosition(double t) {
  const start = Offset(334, 107);
  const cafe = Offset(100.5, 107);
  const queso = Offset(279.5, 107);
  const harina = Offset(100.5, 203);
  const cobrar = Offset(190, 500);

  if (t < 0.12) {
    return Offset.lerp(start, cafe, _interval(t, 0.03, 0.12))!;
  }
  if (t < 0.16) return cafe;
  if (t < 0.23) {
    return Offset.lerp(cafe, queso, _interval(t, 0.16, 0.23))!;
  }
  if (t < 0.25) return queso;
  if (t < 0.32) {
    return Offset.lerp(queso, harina, _interval(t, 0.25, 0.32))!;
  }
  if (t < 0.43) return harina;
  return Offset.lerp(harina, cobrar, _interval(t, 0.43, 0.51))!;
}

/// "Pantalla #2": a fully code-driven POS storyboard. No video/assets: it
/// animates selecting products, adding them to the sale and converting the
/// total to USDT, BCV and Bolívares, then closes the sale.
class PosShowcasePage extends ConsumerStatefulWidget {
  const PosShowcasePage({super.key});

  @override
  ConsumerState<PosShowcasePage> createState() => _PosShowcasePageState();
}

class _PosShowcasePageState extends ConsumerState<PosShowcasePage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 8500),
    )..forward();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _skipIntro() {
    unawaited(ref.read(introSeenProvider.notifier).markSeen());
    if (context.mounted) context.go('/login');
  }

  void _continueToSecurity() {
    if (context.mounted) context.go('/security-showcase');
  }

  void _replayFromSplash() {
    if (context.mounted) context.go('/splash');
  }

  @override
  Widget build(BuildContext context) {
    return ShowcaseShell(
      eyebrow: 'PUNTO DE VENTA',
      title: 'Cobrá en segundos',
      subtitle: 'Elegí productos y mirá el total en USDT, BCV y Bolívares.',
      continueLabel: 'Siguiente',
      onSkip: _skipIntro,
      onRepeat: _replayFromSplash,
      onContinue: _continueToSecurity,
      child: SizedBox(
        width: 380,
        height: 560,
        child: AnimatedBuilder(
          animation: _controller,
          builder: (context, _) => _PosBoard(t: _controller.value),
        ),
      ),
    );
  }
}

class _PosBoard extends StatelessWidget {
  const _PosBoard({required this.t});

  final double t;

  @override
  Widget build(BuildContext context) {
    final entrance = _interval(t, 0, 0.06);
    final cafeSelected = t >= 0.13;
    final quesoSelected = t >= 0.23;
    final harinaSelected = t >= 0.33;
    final harinaQty = _harinaQty(t);
    final paid = t >= 0.52;
    final total = _totalForTimeline(t);

    return Opacity(
      opacity: entrance,
      child: Transform.scale(
        scale: 0.96 + 0.04 * entrance,
        child: Container(
          width: 380,
          height: 560,
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: const Color(0xFFF8F7F3),
            borderRadius: BorderRadius.circular(30),
            border: Border.all(color: const Color(0xFFE4E0D7)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.45),
                blurRadius: 38,
                offset: const Offset(0, 20),
              ),
            ],
          ),
          child: Stack(
            children: [
              Positioned(
                left: 16,
                right: 16,
                top: 16,
                height: 38,
                child: _BoardHeader(t: t),
              ),
              for (var i = 0; i < _products.length; i++)
                Positioned(
                  left: i.isEven ? 16 : 195,
                  top: i < 2 ? 62 : 158,
                  width: 169,
                  height: 86,
                  child: _ProductCard(
                    product: _products[i],
                    selected: switch (i) {
                      0 => cafeSelected,
                      1 => quesoSelected,
                      2 => harinaSelected,
                      _ => false,
                    },
                    qty: i == 2
                        ? harinaQty
                        : (switch (i) {
                            0 => cafeSelected ? 1 : 0,
                            1 => quesoSelected ? 1 : 0,
                            _ => 0,
                          }),
                    appear: _interval(t, 0.015 + i * 0.008, 0.055 + i * 0.008),
                    pulse: switch (i) {
                      0 => _tapPulse(t, 0.13),
                      1 => _tapPulse(t, 0.23),
                      2 => math.max(_tapPulse(t, 0.33), _tapPulse(t, 0.38)),
                      _ => 0,
                    },
                  ),
                ),
              Positioned(
                left: 16,
                right: 16,
                top: 256,
                bottom: 16,
                child: _CartPanel(t: t, totalUsd: total, paid: paid),
              ),
              if (t >= 0.03 && t <= 0.57)
                _TapCursor(
                  position: _cursorPosition(t),
                  opacity:
                      _interval(t, 0.03, 0.055) *
                      (1 - _interval(t, 0.535, 0.57)),
                  pulse: _cursorPulse(t),
                ),
              if (t >= 0.54) _SuccessOverlay(t: t),
            ],
          ),
        ),
      ),
    );
  }
}

class _BoardHeader extends StatelessWidget {
  const _BoardHeader({required this.t});

  final double t;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 34,
          height: 34,
          decoration: BoxDecoration(
            color: AppTheme.indigo,
            borderRadius: BorderRadius.circular(11),
          ),
          child: const Icon(
            Icons.storefront_rounded,
            color: AppTheme.orange,
            size: 19,
          ),
        ),
        const SizedBox(width: 9),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Text(
              'Caja abierta',
              style: TextStyle(
                color: Color(0xFF1B1F26),
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 2),
            Row(
              children: [
                Container(
                  width: 6,
                  height: 6,
                  decoration: const BoxDecoration(
                    color: Color(0xFF12A150),
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 4),
                const Text(
                  'Turno #1 · POS',
                  style: TextStyle(
                    color: Color(0xFF7B808A),
                    fontSize: 10,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ],
        ),
        const Spacer(),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
          decoration: BoxDecoration(
            color: AppTheme.indigo.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(99),
          ),
          child: const Text(
            'VENTA',
            style: TextStyle(
              color: AppTheme.indigo,
              fontSize: 9,
              fontWeight: FontWeight.w800,
              letterSpacing: 1.2,
            ),
          ),
        ),
      ],
    );
  }
}

class _ProductCard extends StatelessWidget {
  const _ProductCard({
    required this.product,
    required this.selected,
    required this.qty,
    required this.appear,
    required this.pulse,
  });

  final _DemoProduct product;
  final bool selected;
  final int qty;
  final double appear;
  final double pulse;

  @override
  Widget build(BuildContext context) {
    final bsPrice = product.priceUsd * _kBcvRate;
    return Opacity(
      opacity: appear,
      child: Transform.translate(
        offset: Offset(0, (1 - appear) * 8),
        child: Transform.scale(
          scale: 1 + pulse * 0.035,
          child: Container(
            decoration: BoxDecoration(
              color: selected ? const Color(0xFFFFF6F0) : Colors.white,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(
                color: selected ? AppTheme.orange : const Color(0xFFE8E4DC),
                width: selected ? 1.6 : 1,
              ),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: selected ? 0.08 : 0.04),
                  blurRadius: selected ? 14 : 8,
                  offset: const Offset(0, 5),
                ),
              ],
            ),
            child: Stack(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(10, 10, 10, 10),
                  child: Row(
                    children: [
                      Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(
                              color: product.tileColor,
                              borderRadius: BorderRadius.circular(13),
                            ),
                            child: Icon(
                              product.icon,
                              color: product.iconColor,
                              size: 23,
                            ),
                          ),
                          if (qty > 1)
                            Positioned(
                              right: -5,
                              bottom: -4,
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 5,
                                  vertical: 1.5,
                                ),
                                decoration: BoxDecoration(
                                  color: AppTheme.orange,
                                  borderRadius: BorderRadius.circular(99),
                                  border: Border.all(
                                    color: Colors.white,
                                    width: 1.5,
                                  ),
                                ),
                                child: Text(
                                  '×$qty',
                                  style: const TextStyle(
                                    color: AppTheme.ink,
                                    fontSize: 8.5,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              product.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: Color(0xFF1B1F26),
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                height: 1.1,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              _usd(product.priceUsd),
                              style: const TextStyle(
                                color: AppTheme.indigo,
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                                height: 1.1,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              _bs(bsPrice),
                              style: const TextStyle(
                                color: Color(0xFF8A8F99),
                                fontSize: 9,
                                fontWeight: FontWeight.w600,
                                height: 1.1,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                if (selected)
                  Positioned(
                    top: 7,
                    right: 7,
                    child: Container(
                      width: 17,
                      height: 17,
                      decoration: const BoxDecoration(
                        color: AppTheme.orange,
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.check_rounded,
                        color: AppTheme.ink,
                        size: 12,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _CartPanel extends StatelessWidget {
  const _CartPanel({
    required this.t,
    required this.totalUsd,
    required this.paid,
  });

  final double t;
  final double totalUsd;
  final bool paid;

  @override
  Widget build(BuildContext context) {
    final totalBs = totalUsd * _kBcvRate;
    final harinaQty = _harinaQty(t);
    final units = _unitsCount(t);
    final buttonPress = _tapPulse(t, 0.52);
    final green = const Color(0xFF11A75C);

    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: BoxDecoration(
        color: const Color(0xFF221D3B),
        borderRadius: BorderRadius.circular(22),
        boxShadow: [
          BoxShadow(
            color: AppTheme.indigo.withValues(alpha: 0.25),
            blurRadius: 16,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Text(
                'Venta',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(width: 7),
              Container(
                width: 19,
                height: 19,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.12),
                  shape: BoxShape.circle,
                ),
                child: Text(
                  '$units',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 9.5,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const Spacer(),
              Text(
                units > 0
                    ? '$units ${units == 1 ? 'ítem' : 'ítems'}'
                    : 'Ticket nuevo',
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.5),
                  fontSize: 10,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
          const SizedBox(height: 7),
          SizedBox(
            height: 56,
            child: Column(
              children: [
                _CartLine(
                  label: '1× Café molido',
                  price: 4.50,
                  appear: _interval(t, 0.13, 0.17),
                ),
                _CartLine(
                  label: '1× Queso blanco',
                  price: 5.80,
                  appear: _interval(t, 0.23, 0.27),
                ),
                _CartLine(
                  label: harinaQty >= 2 ? '2× Harina PAN' : '1× Harina PAN',
                  price: harinaQty >= 2 ? 2.40 : 1.20,
                  appear: _interval(t, 0.33, 0.37),
                ),
              ],
            ),
          ),
          const SizedBox(height: 5),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'TOTAL',
                    style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.5),
                      fontSize: 8.5,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 1.2,
                    ),
                  ),
                  const SizedBox(height: 1),
                  Text(
                    _usd(totalUsd),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 25,
                      fontWeight: FontWeight.w800,
                      height: 1.05,
                    ),
                  ),
                ],
              ),
              const Spacer(),
              Text(
                'Tasa BCV ${_decimal(_kBcvRate)}',
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.52),
                  fontSize: 9.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: _CurrencyBox(
                  label: 'USDT',
                  value: _decimal(totalUsd),
                  hint: 'equivalente',
                  highlight: const Color(0xFF7AE0B8),
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _CurrencyBox(
                  label: 'BCV',
                  value: '${_decimal(_kBcvRate)} Bs/\$',
                  hint: 'tasa oficial',
                  highlight: const Color(0xFF9FB6FF),
                ),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: _CurrencyBox(
                  label: 'Bolívares',
                  value: _bs(totalBs),
                  hint: 'al cambio BCV',
                  highlight: const Color(0xFFF5C46C),
                ),
              ),
            ],
          ),
          const Spacer(),
          AnimatedContainer(
            duration: const Duration(milliseconds: 220),
            height: 42,
            transform: Matrix4.translationValues(0, 1.5 * buttonPress, 0),
            decoration: BoxDecoration(
              color: paid ? green : AppTheme.orange,
              borderRadius: BorderRadius.circular(14),
              boxShadow: [
                BoxShadow(
                  color: (paid ? green : AppTheme.orange).withValues(
                    alpha: 0.32,
                  ),
                  blurRadius: 12,
                  offset: const Offset(0, 5),
                ),
              ],
            ),
            alignment: Alignment.center,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(
                  paid
                      ? Icons.check_circle_rounded
                      : Icons.shopping_cart_checkout_rounded,
                  color: AppTheme.ink,
                  size: 18,
                ),
                const SizedBox(width: 7),
                Text(
                  paid ? 'Venta registrada' : 'Cobrar ${_usd(totalUsd)}',
                  style: const TextStyle(
                    color: AppTheme.ink,
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CartLine extends StatelessWidget {
  const _CartLine({
    required this.label,
    required this.price,
    required this.appear,
  });

  final String label;
  final double price;
  final double appear;

  @override
  Widget build(BuildContext context) {
    if (appear <= 0) {
      return const SizedBox(height: 18);
    }
    return Opacity(
      opacity: appear,
      child: Transform.translate(
        offset: Offset((1 - appear) * -10, 0),
        child: SizedBox(
          height: 18,
          child: Row(
            children: [
              Expanded(
                child: Text(
                  label,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.86),
                    fontSize: 11,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
              Text(
                _usd(price),
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CurrencyBox extends StatelessWidget {
  const _CurrencyBox({
    required this.label,
    required this.value,
    required this.hint,
    required this.highlight,
  });

  final String label;
  final String value;
  final String hint;
  final Color highlight;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 48,
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.07),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.white.withValues(alpha: 0.09)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            label,
            style: TextStyle(
              color: highlight,
              fontSize: 8.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.5,
              height: 1.1,
            ),
          ),
          const SizedBox(height: 2),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(
              value,
              maxLines: 1,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 11.5,
                fontWeight: FontWeight.w800,
                height: 1.1,
              ),
            ),
          ),
          Text(
            hint,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.42),
              fontSize: 7.5,
              fontWeight: FontWeight.w500,
              height: 1.2,
            ),
          ),
        ],
      ),
    );
  }
}

class _TapCursor extends StatelessWidget {
  const _TapCursor({
    required this.position,
    required this.opacity,
    required this.pulse,
  });

  final Offset position;
  final double opacity;
  final double pulse;

  @override
  Widget build(BuildContext context) {
    if (opacity <= 0) return const SizedBox.shrink();
    return Positioned(
      left: position.dx - 22,
      top: position.dy - 22,
      child: Opacity(
        opacity: opacity.clamp(0.0, 1.0),
        child: SizedBox(
          width: 44,
          height: 44,
          child: Stack(
            alignment: Alignment.center,
            children: [
              if (pulse > 0)
                Container(
                  width: 34 + 14 * pulse,
                  height: 34 + 14 * pulse,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: AppTheme.orange.withValues(alpha: 0.18 * pulse),
                    border: Border.all(
                      color: AppTheme.orange.withValues(alpha: 0.65 * pulse),
                      width: 1.5,
                    ),
                  ),
                ),
              Transform.scale(
                scale: 1 + pulse * 0.18,
                child: Container(
                  width: 26,
                  height: 26,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.94),
                    border: Border.all(
                      color: AppTheme.orange.withValues(alpha: 0.9),
                      width: 1.4,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.25),
                        blurRadius: 10,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  alignment: Alignment.center,
                  child: Container(
                    width: 9,
                    height: 9,
                    decoration: const BoxDecoration(
                      color: AppTheme.orange,
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SuccessOverlay extends StatelessWidget {
  const _SuccessOverlay({required this.t});

  final double t;

  @override
  Widget build(BuildContext context) {
    final fade = _interval(t, 0.54, 0.63);
    final pop = _interval(t, 0.54, 0.68, Curves.easeOutBack);
    final check = _interval(t, 0.57, 0.68, Curves.easeOutBack);

    return Positioned.fill(
      child: Container(
        color: const Color(0xFF15131F).withValues(alpha: 0.42 * fade),
        alignment: Alignment.center,
        child: Opacity(
          opacity: fade,
          child: Transform.scale(
            scale: 0.86 + 0.14 * pop,
            child: Container(
              width: 255,
              padding: const EdgeInsets.fromLTRB(18, 18, 18, 16),
              decoration: BoxDecoration(
                color: const Color(0xFFFCFBF8),
                borderRadius: BorderRadius.circular(24),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.28),
                    blurRadius: 28,
                    offset: const Offset(0, 14),
                  ),
                ],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Transform.scale(
                    scale: 0.6 + 0.4 * check,
                    child: Container(
                      width: 58,
                      height: 58,
                      decoration: const BoxDecoration(
                        color: Color(0xFF11A75C),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.check_rounded,
                        color: Colors.white,
                        size: 34,
                      ),
                    ),
                  ),
                  const SizedBox(height: 11),
                  const Text(
                    '¡Venta registrada!',
                    style: TextStyle(
                      color: Color(0xFF1B1F26),
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 3),
                  const Text(
                    'Venta #0001 · Caja abierta',
                    style: TextStyle(
                      color: Color(0xFF7B808A),
                      fontSize: 10.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 11),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: AppTheme.indigo.withValues(alpha: 0.06),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Column(
                      children: [
                        const Text(
                          '\$12,70',
                          style: TextStyle(
                            color: AppTheme.indigo,
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                            height: 1.05,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '12,70 USDT  ·  ${_bs(12.70 * _kBcvRate)}',
                          style: const TextStyle(
                            color: Color(0xFF4B4F5A),
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'Tasa BCV 73,50 Bs/\$',
                          style: TextStyle(
                            color: Color(0xFF8A8F99),
                            fontSize: 9.5,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
