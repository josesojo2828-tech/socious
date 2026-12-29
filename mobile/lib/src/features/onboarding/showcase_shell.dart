import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Shared chrome for the post-splash intro screens (#2 POS, #3 security):
/// neutral radial vignette, editorial header, skip action and bottom controls.
class ShowcaseShell extends StatelessWidget {
  const ShowcaseShell({
    super.key,
    required this.eyebrow,
    required this.title,
    required this.subtitle,
    required this.continueLabel,
    required this.onSkip,
    required this.onRepeat,
    required this.onContinue,
    required this.child,
  });

  final String eyebrow;
  final String title;
  final String subtitle;
  final String continueLabel;
  final VoidCallback onSkip;
  final VoidCallback onRepeat;
  final VoidCallback onContinue;
  final Widget child;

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
        child: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 10, 10, 0),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            eyebrow,
                            style: TextStyle(
                              color: AppTheme.orange.withValues(alpha: 0.95),
                              fontSize: 10.5,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 2.1,
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            title,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 24,
                              fontWeight: FontWeight.w700,
                              letterSpacing: -0.4,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            subtitle,
                            style: TextStyle(
                              color: Colors.white.withValues(alpha: 0.66),
                              fontSize: 12.5,
                              height: 1.35,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ],
                      ),
                    ),
                    TextButton(
                      onPressed: onSkip,
                      style: TextButton.styleFrom(
                        foregroundColor: Colors.white.withValues(alpha: 0.72),
                        textStyle: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      child: const Text('Saltar'),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
                  child: Center(
                    child: FittedBox(fit: BoxFit.contain, child: child),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 2, 20, 12),
                child: Row(
                  children: [
                    OutlinedButton.icon(
                      onPressed: onRepeat,
                      icon: const Icon(Icons.replay_rounded, size: 18),
                      label: const Text('Repetir'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: Colors.white,
                        side: BorderSide(
                          color: Colors.white.withValues(alpha: 0.24),
                        ),
                        minimumSize: const Size(0, 48),
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: onContinue,
                        icon: const Icon(Icons.arrow_forward_rounded, size: 19),
                        label: Text(continueLabel),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
