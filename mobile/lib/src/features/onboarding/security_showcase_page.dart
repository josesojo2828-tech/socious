import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/app_theme.dart';
import '../auth/showcase_state.dart';
import 'showcase_shell.dart';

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
  const halfWidth = 0.045;
  final distance = (t - center).abs();
  if (distance >= halfWidth) return 0;
  return Curves.easeOut.transform(1 - distance / halfWidth);
}

/// "Pantalla #3": animated backup & security storyboard. The padlock closes
/// with a snap, a shockwave ring expands, then the three reassurance cards
/// slide in — all code-driven, no video or image assets.
class SecurityShowcasePage extends ConsumerStatefulWidget {
  const SecurityShowcasePage({super.key});

  @override
  ConsumerState<SecurityShowcasePage> createState() =>
      _SecurityShowcasePageState();
}

class _SecurityShowcasePageState extends ConsumerState<SecurityShowcasePage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 6800),
    )..forward();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _finishIntro() {
    unawaited(ref.read(introSeenProvider.notifier).markSeen());
    if (context.mounted) context.go('/login');
  }

  void _replayFromSplash() {
    if (context.mounted) context.go('/splash');
  }

  @override
  Widget build(BuildContext context) {
    return ShowcaseShell(
      eyebrow: 'RESPALDO Y SEGURIDAD',
      title: 'Tus datos, siempre seguros',
      subtitle:
          'Cada venta se respalda automáticamente y solo vos entrás a tu negocio.',
      continueLabel: 'Empezar',
      onSkip: _finishIntro,
      onRepeat: _replayFromSplash,
      onContinue: _finishIntro,
      child: SizedBox(
        width: 380,
        height: 540,
        child: AnimatedBuilder(
          animation: _controller,
          builder: (context, _) => _SecurityBoard(t: _controller.value),
        ),
      ),
    );
  }
}

class _SecurityBoard extends StatelessWidget {
  const _SecurityBoard({required this.t});

  final double t;

  @override
  Widget build(BuildContext context) {
    final appear = _interval(t, 0.02, 0.16);
    final lockProgress = _interval(t, 0.24, 0.38);
    final snapPulse = _tapPulse(t, 0.38);
    final checkPop = _interval(t, 0.37, 0.49, Curves.easeOutBack);
    final pillIn = _interval(t, 0.40, 0.52);
    final cloudIn = _interval(t, 0.18, 0.32, Curves.easeOutBack);
    final shieldIn = _interval(t, 0.46, 0.60, Curves.easeOutBack);

    return Opacity(
      opacity: appear,
      child: Stack(
        children: [
          Positioned.fill(
            child: CustomPaint(
              painter: _SecurityRingsPainter(t: t, lock: lockProgress),
            ),
          ),
          // Floating reassurance badges orbiting the lock.
          Positioned(
            left: 40,
            top: 86 + math.sin(t * math.pi * 5) * 3.5,
            child: Opacity(
              opacity: cloudIn.clamp(0.0, 1.0),
              child: Transform.scale(
                scale: 0.65 + 0.35 * cloudIn.clamp(0.0, 1.15),
                child: const _FloatingBadge(
                  icon: Icons.cloud_done_rounded,
                  color: Color(0xFF8FB3FF),
                ),
              ),
            ),
          ),
          Positioned(
            right: 38,
            top: 102 - math.sin(t * math.pi * 5) * 3.5,
            child: Opacity(
              opacity: shieldIn.clamp(0.0, 1.0),
              child: Transform.scale(
                scale: 0.65 + 0.35 * shieldIn.clamp(0.0, 1.15),
                child: const _FloatingBadge(
                  icon: Icons.shield_rounded,
                  color: Color(0xFF7AE0B8),
                ),
              ),
            ),
          ),
          // The animated padlock: shackle floats up while open, then snaps shut.
          Positioned(
            left: 80,
            top: 48,
            width: 220,
            height: 220,
            child: Transform.scale(
              scale: 1 + snapPulse * 0.05,
              child: CustomPaint(
                painter: _PadlockPainter(
                  lockProgress: lockProgress,
                  appear: _interval(t, 0.05, 0.22),
                ),
              ),
            ),
          ),
          // Green check badge popping on the lock corner.
          Positioned(
            left: 210,
            top: 102,
            child: Opacity(
              opacity: _interval(t, 0.37, 0.43).clamp(0.0, 1.0),
              child: Transform.scale(
                scale: 0.4 + 0.6 * checkPop.clamp(0.0, 1.2),
                child: Container(
                  width: 36,
                  height: 36,
                  decoration: const BoxDecoration(
                    color: Color(0xFF11A75C),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.check_rounded,
                    color: Colors.white,
                    size: 22,
                  ),
                ),
              ),
            ),
          ),
          // Status pill under the lock.
          Positioned(
            left: 0,
            right: 0,
            top: 294,
            child: Center(
              child: Opacity(
                opacity: pillIn.clamp(0.0, 1.0),
                child: Transform.translate(
                  offset: Offset(0, (1 - pillIn) * 8),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFF1B2B25),
                      borderRadius: BorderRadius.circular(99),
                      border: Border.all(
                        color: const Color(0xFF11A75C).withValues(alpha: 0.4),
                      ),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.verified_user_rounded,
                          color: Color(0xFF7AE0B8),
                          size: 13,
                        ),
                        SizedBox(width: 6),
                        Text(
                          'Protegido y respaldado',
                          style: TextStyle(
                            color: Color(0xFF9BE7C3),
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 0.2,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
          // Three reassurance rows on a cream card, like the other cards.
          Positioned(
            left: 16,
            right: 16,
            top: 348,
            bottom: 16,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: const Color(0xFFF8F7F3),
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: const Color(0xFFE4E0D7)),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.25),
                    blurRadius: 24,
                    offset: const Offset(0, 12),
                  ),
                ],
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  _SecurityFeatureRow(
                    icon: Icons.cloud_done_rounded,
                    tileColor: const Color(0xFFE3ECFB),
                    iconColor: const Color(0xFF3563C9),
                    title: 'Respaldo automático',
                    subtitle: 'Tus ventas y productos se guardan solos.',
                    appear: _interval(t, 0.30, 0.43),
                  ),
                  _SecurityFeatureRow(
                    icon: Icons.shield_rounded,
                    tileColor: const Color(0xFFE2F5EB),
                    iconColor: const Color(0xFF0E9F6E),
                    title: 'Acceso protegido',
                    subtitle: 'Solo vos y tu equipo entran con su cuenta.',
                    appear: _interval(t, 0.46, 0.59),
                  ),
                  _SecurityFeatureRow(
                    icon: Icons.sync_rounded,
                    tileColor: const Color(0xFFFDEADF),
                    iconColor: const Color(0xFFC24A10),
                    title: 'Siempre disponible',
                    subtitle: 'Tu información lista cuando la necesités.',
                    appear: _interval(t, 0.62, 0.75),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FloatingBadge extends StatelessWidget {
  const _FloatingBadge({required this.icon, required this.color});

  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 50,
      height: 50,
      decoration: BoxDecoration(
        color: const Color(0xFF2B2F37),
        borderRadius: BorderRadius.circular(17),
        border: Border.all(color: Colors.white.withValues(alpha: 0.10)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.30),
            blurRadius: 14,
            offset: const Offset(0, 7),
          ),
        ],
      ),
      child: Icon(icon, color: color, size: 24),
    );
  }
}

class _SecurityFeatureRow extends StatelessWidget {
  const _SecurityFeatureRow({
    required this.icon,
    required this.tileColor,
    required this.iconColor,
    required this.title,
    required this.subtitle,
    required this.appear,
  });

  final IconData icon;
  final Color tileColor;
  final Color iconColor;
  final String title;
  final String subtitle;
  final double appear;

  @override
  Widget build(BuildContext context) {
    final opacity = appear.clamp(0.0, 1.0);
    return Opacity(
      opacity: opacity,
      child: Transform.translate(
        offset: Offset((1 - opacity) * 12, 0),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: tileColor,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, color: iconColor, size: 20),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      color: Color(0xFF1B1F26),
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      height: 1.1,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Color(0xFF7B808A),
                      fontSize: 9.5,
                      fontWeight: FontWeight.w500,
                      height: 1.15,
                    ),
                  ),
                ],
              ),
            ),
            Opacity(
              opacity: _interval(appear, 0.45, 1.0).clamp(0.0, 1.0),
              child: const Icon(
                Icons.check_circle_rounded,
                color: Color(0xFF11A75C),
                size: 17,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SecurityRingsPainter extends CustomPainter {
  const _SecurityRingsPainter({required this.t, required this.lock});

  final double t;
  final double lock;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, 188);
    final appear = _interval(t, 0.02, 0.18);

    // Warm glow behind the padlock.
    final glowRadius = 150 * (0.82 + 0.18 * appear);
    final glowPaint = Paint()
      ..shader = RadialGradient(
        colors: [
          AppTheme.orange.withValues(alpha: 0.20 * appear),
          AppTheme.orange.withValues(alpha: 0),
        ],
      ).createShader(Rect.fromCircle(center: center, radius: glowRadius));
    canvas.drawCircle(center, glowRadius, glowPaint);

    // Concentric radar rings.
    for (final (radius, alpha, width) in const [
      (78.0, 0.12, 1.4),
      (120.0, 0.095, 1.2),
      (162.0, 0.07, 1.0),
    ]) {
      canvas.drawCircle(
        center,
        radius * (0.86 + 0.14 * appear),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = width
          ..color = Colors.white.withValues(alpha: alpha * appear),
      );
    }

    // Rotating dashed arcs around the vault.
    final rotation = t * math.pi * 3.2;
    _drawArc(
      canvas,
      center,
      128,
      0.62,
      22,
      rotation,
      AppTheme.orange.withValues(alpha: 0.60 * appear),
      2.3,
    );
    _drawArc(
      canvas,
      center,
      128,
      0.56,
      18,
      rotation + math.pi,
      const Color(0xFF8FA3FF).withValues(alpha: 0.42 * appear),
      2.0,
    );
    _drawArc(
      canvas,
      center,
      166,
      0.35,
      14,
      -rotation * 0.7,
      Colors.white.withValues(alpha: 0.25 * appear),
      1.6,
    );

    // Orbiting dots: data flowing around the lock.
    for (var i = 0; i < 7; i++) {
      final angle = rotation * 0.85 + i * (math.pi * 2 / 7);
      final orbit = i.isEven ? 128.0 : 166.0;
      final pulse = 0.55 + 0.45 * math.sin(t * math.pi * 12 + i).abs();
      final color = i == 0
          ? AppTheme.orange.withValues(alpha: 0.9 * appear)
          : Colors.white.withValues(alpha: 0.38 * appear * pulse);
      canvas.drawCircle(
        center + Offset(math.cos(angle), math.sin(angle)) * orbit,
        i == 0 ? 3.0 : 2.2,
        Paint()..color = color,
      );
    }

    // Shockwave when the padlock snaps shut.
    if (t >= 0.38) {
      final wave = _interval(t, 0.38, 0.60, Curves.easeOutCubic);
      if (wave < 1) {
        canvas.drawCircle(
          center,
          78 + 86 * wave,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2.2
            ..color = AppTheme.orange.withValues(alpha: (1 - wave) * 0.42),
        );
      }
    }
  }

  void _drawArc(
    Canvas canvas,
    Offset center,
    double radius,
    double start,
    double sweepDegrees,
    double rotation,
    Color color,
    double strokeWidth,
  ) {
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round
      ..color = color;
    final startAngle = rotation + start * math.pi;
    final sweep = sweepDegrees * math.pi / 180;
    canvas.drawArc(
      Rect.fromCircle(center: center, radius: radius),
      startAngle,
      sweep,
      false,
      paint,
    );
  }

  @override
  bool shouldRepaint(covariant _SecurityRingsPainter oldDelegate) =>
      oldDelegate.t != t || oldDelegate.lock != lock;
}

/// Draws the padlock itself: the shackle lifts while `lockProgress` is 0 and
/// drops into the cream body as it reaches 1 (closed / secured).
class _PadlockPainter extends CustomPainter {
  const _PadlockPainter({required this.lockProgress, required this.appear});

  final double lockProgress;
  final double appear;

  @override
  void paint(Canvas canvas, Size size) {
    if (appear <= 0) return;
    final centerX = size.width / 2;
    final openOffset = (1 - lockProgress) * 24;

    canvas.save();
    final scale = 0.85 + 0.15 * appear;
    canvas.translate(centerX, size.height / 2);
    canvas.scale(scale);
    canvas.translate(-centerX, -size.height / 2);

    // Sylhouette glow + soft floor shadow.
    final bodyRect = RRect.fromRectAndRadius(
      Rect.fromCenter(center: Offset(centerX, 148), width: 122, height: 92),
      const Radius.circular(24),
    );
    canvas.drawRRect(
      bodyRect.shift(const Offset(0, 12)),
      Paint()
        ..color = Colors.black.withValues(alpha: 0.35)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 16),
    );

    // Shackle (drawn behind the body).
    final shacklePaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 16
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..shader = const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xFFFFFFFF), Color(0xFFDCD7CC)],
      ).createShader(const Rect.fromLTWH(70, 48, 80, 80));

    final leftX = centerX - 31;
    final rightX = centerX + 31;
    final topY = 50 + openOffset;
    final legY = 106.0;
    final shacklePath = Path()
      ..moveTo(leftX, legY)
      ..lineTo(leftX, topY + 26)
      ..cubicTo(leftX, topY - 2, rightX, topY - 2, rightX, topY + 26)
      ..lineTo(rightX, legY);
    canvas.drawPath(shacklePath, shacklePaint);

    // Cream lock body with subtle gradient and border.
    final bodyPaint = Paint()
      ..shader = const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xFFFFF9F2), Color(0xFFE8E2D7)],
      ).createShader(bodyRect.outerRect);
    canvas.drawRRect(bodyRect, bodyPaint);
    canvas.drawRRect(
      bodyRect,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2
        ..color = Colors.white.withValues(alpha: 0.75),
    );

    // Small orange accent strip to tie it to the Socio palette.
    final accent = RRect.fromRectAndRadius(
      Rect.fromCenter(center: Offset(centerX, 117), width: 38, height: 5),
      const Radius.circular(3),
    );
    canvas.drawRRect(
      accent,
      Paint()..color = AppTheme.orange.withValues(alpha: 0.85),
    );

    // Keyhole.
    final keyholePaint = Paint()..color = AppTheme.indigo;
    canvas.drawCircle(const Offset(110, 148), 9.5, keyholePaint);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: const Offset(110 + 0, 163),
          width: 12,
          height: 25,
        ),
        const Radius.circular(6),
      ),
      keyholePaint,
    );

    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _PadlockPainter oldDelegate) =>
      oldDelegate.lockProgress != lockProgress || oldDelegate.appear != appear;
}
