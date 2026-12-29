import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/app_theme.dart';
import '../auth/auth_controller.dart';
import 'showcase_state.dart';

/// How long the splash stays on screen even when there is no saved session,
/// so a cold start never jumps straight to login before the first paint.
const Duration kSplashMinimumDuration = Duration(milliseconds: 1800);

/// First frame: branded collage of the three Socius verticals (small
/// businesses, salons, online stores) over a neutral radial-gray vignette,
/// shown while the stored session is validated.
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
      unawaited(_bootstrapAfterSplash());
    });
  }

  Future<void> _bootstrapAfterSplash() async {
    await Future<void>.delayed(kSplashMinimumDuration);
    if (!mounted) return;
    await ref.read(authControllerProvider.notifier).bootstrap();
    if (!mounted) return;

    final status = ref.read(authControllerProvider).status;
    if (status == AuthStatus.authenticated) {
      context.go('/home');
      return;
    }
    if (status == AuthStatus.unauthenticated) {
      final seen = ref.read(showcaseSeenProvider);
      context.go(seen ? '/login' : '/pos-showcase');
    }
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
              left: 0,
              right: 0,
              bottom: 34,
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
                    const SizedBox(
                      width: 22,
                      height: 22,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.2,
                        color: AppTheme.orange,
                        backgroundColor: Color(0x26FFFFFF),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      'Cargando tu sesión…',
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.72),
                        fontSize: 12.5,
                        fontWeight: FontWeight.w500,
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
