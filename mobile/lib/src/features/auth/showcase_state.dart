import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Whether the post-splash POS showcase already played in this app session.
/// Kept in memory: cold starts show splash #1 → showcase #2 → login; later
/// sign-outs go straight to login instead of replaying the intro.
final showcaseSeenProvider = StateProvider<bool>((ref) => false);
