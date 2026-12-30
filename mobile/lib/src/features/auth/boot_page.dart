import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Shown only while the stored session is validated when the intro was
/// already seen, so the onboarding screens are never replayed on restart.
class BootPage extends StatelessWidget {
  const BootPage({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      backgroundColor: Color(0xFF1A1C20),
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image(
              image: AssetImage('assets/brand/socius_lockup_white.png'),
              height: 52,
              fit: BoxFit.contain,
            ),
            SizedBox(height: 28),
            SizedBox(
              width: 26,
              height: 26,
              child: CircularProgressIndicator(
                strokeWidth: 2.5,
                color: AppTheme.orange,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
