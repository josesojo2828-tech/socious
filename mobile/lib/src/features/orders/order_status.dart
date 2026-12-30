import 'package:flutter/material.dart';

/// Order inbox helpers: labels, the same state machine the backend enforces
/// (`ROUTE_TRANSITIONS` in the webapp/backend) and the compact status badge.
const Map<String, String> orderStatusLabels = {
  'PENDING': 'Pendiente',
  'CONFIRMED': 'Confirmado',
  'PREPARING': 'En preparación',
  'DELIVERED': 'Entregado',
  'CANCELLED': 'Cancelado',
};

const Map<String, String> fulfillmentLabels = {
  'PICKUP': 'Retiro',
  'DELIVERY': 'Delivery',
  'SHIPPING': 'Envío',
};

const Map<String, List<String>> _transitions = {
  'PENDING': ['CONFIRMED', 'CANCELLED'],
  'CONFIRMED': ['PREPARING', 'CANCELLED'],
  'PREPARING': ['DELIVERED', 'CANCELLED'],
  'DELIVERED': [],
  'CANCELLED': [],
};

List<String> allowedOrderTransitions(String status) =>
    _transitions[status] ?? const [];

String orderStatusLabel(String status) => orderStatusLabels[status] ?? status;

String fulfillmentLabel(String fulfillmentType) =>
    fulfillmentLabels[fulfillmentType] ?? fulfillmentType;

/// PICKUP never goes out for dispatch (the backend refuses it too).
bool orderNeedsShipping(String fulfillmentType) => fulfillmentType != 'PICKUP';

Color _statusColor(String status) => switch (status) {
  'PENDING' => const Color(0xFFD97706),
  'CONFIRMED' => const Color(0xFF2563EB),
  'PREPARING' => const Color(0xFF4F46E5),
  'DELIVERED' => const Color(0xFF059669),
  'CANCELLED' => const Color(0xFF64748B),
  _ => const Color(0xFF64748B),
};

class OrderStatusBadge extends StatelessWidget {
  const OrderStatusBadge({super.key, required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final base = _statusColor(status);
    final foreground = isDark ? Color.lerp(base, Colors.white, 0.35)! : base;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: base.withValues(alpha: isDark ? 0.2 : 0.1),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: base.withValues(alpha: 0.3)),
      ),
      child: Text(
        orderStatusLabel(status),
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: foreground,
        ),
      ),
    );
  }
}
