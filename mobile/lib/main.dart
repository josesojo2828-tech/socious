import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'src/app.dart';
import 'src/features/auth/showcase_state.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  var introSeen = false;
  try {
    introSeen = await IntroStorage().readSeen();
  } catch (_) {
    // Unavailable storage: fall back to the first-run intro.
  }
  runApp(
    ProviderScope(
      overrides: [introSeenInitialProvider.overrideWithValue(introSeen)],
      child: const SociusApp(),
    ),
  );
}
