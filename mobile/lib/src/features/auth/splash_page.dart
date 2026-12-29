import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../auth/auth_controller.dart';
import 'showcase_state.dart';

/// Pantalla #1 of the intro: branded collage of the three Socius verticals
/// (small businesses, salons, online stores) over a neutral radial-gray
/// vignette. It stays on screen until the user taps "Siguiente" (or "Saltar");
/// it is not a transient loading screen.
class SplashPage extends ConsumerStatefulWidget {
  const SplashPage({super.key});

  @override
  ConsumerState<SplashPage> createState() => _SplashPageState();
}

class _SplashPageState extends ConsumerState<SplashPage>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _fade;
  late final Animation<double> _scale;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 750),
    )..forward();
    final curve = CurvedAnimation(
      parent: _controller,
      curve: Curves.easeOutCubic,
    );
    _fade = curve;
    _scale = Tween<double>(begin: 0.95, end: 1).animate(curve);

    WidgetsBinding.instance.addPostFrameCallback((_) {
      // Runs in the background: a saved session goes straight home; without a
      // session the first screen stays right here waiting for "Siguiente".
      unawaited(ref.read(authControllerProvider.notifier).bootstrap());
    });
  }

  void _next() {
    if (context.mounted) context.go('/pos-showcase');
  }

  void _skip() {
    ref.read(showcaseSeenProvider.notifier).state = true;
    if (context.mounted) context.go('/login');
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF1A1C20),
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment(0, -0.05),
            radius: 0.95,
            colors: [Color(0xFF363940), Color(0xFF272A2F), Color(0xFF1A1C20)],
            stops: [0, 0.55, 1],
          ),
        ),
        child: Stack(
          fit: StackFit.expand,
          children: [
            // Feather-edged artwork blends into the radial gradient above on
            // any aspect ratio; it never crops the three cards.
            FadeTransition(
              opacity: _fade,
              child: ScaleTransition(
                scale: _scale,
                child: Image.asset(
                  'assets/brand/splash_socius_cards.png',
                  fit: BoxFit.contain,
                  alignment: Alignment.center,
                  semanticLabel:
                      'Pequeños negocios, salones y tiendas online con Socius',
                ),
              ),
            ),
            Positioned(
              top: 8,
              right: 8,
              child: SafeArea(
                bottom: false,
                child: TextButton(
                  onPressed: _skip,
                  style: TextButton.styleFrom(
                    foregroundColor: Colors.white.withValues(alpha: 0.68),
                    textStyle: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  child: const Text('Saltar'),
                ),
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 28,
              child: SafeArea(
                top: false,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Image.asset(
                          'assets/brand/socius_bombillo_white.png',
                          height: 22,
                          fit: BoxFit.contain,
                        ),
                        const SizedBox(width: 9),
                        Text(
                          'SOCIUS',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.92),
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 4.2,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    SizedBox(
                      width: 230,
                      child: FilledButton.icon(
                        key: const Key('splash-next'),
                        onPressed: _next,
                        icon: const Icon(Icons.arrow_forward_rounded, size: 19),
                        label: const Text('Siguiente'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
