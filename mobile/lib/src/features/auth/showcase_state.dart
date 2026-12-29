import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Whether the intro (Splash #1 → POS #2 → Security #3) was skipped or
/// completed in this app session. Kept in memory: cold starts begin at
/// Pantalla #1; later sign-outs go straight to login instead of replaying it.
final showcaseSeenProvider = StateProvider<bool>((ref) => false);
