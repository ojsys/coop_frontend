import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api.dart';
import '../theme.dart';

/// Tells an officer where their society's subscription stands: a free trial
/// (including one a platform promotion extended) and when it ends, or that it
/// has ended. Mirrors the line under the society name in the web console.
///
/// Ordinary members never see it: the society pays, not them, and renewing
/// happens in the web console. Nothing shows for a paying society.
class SubscriptionNotice extends StatelessWidget {
  const SubscriptionNotice({
    super.key,
    required this.membership,
    this.today,
    this.padding = EdgeInsets.zero,
  });

  final Membership? membership;

  /// For tests; defaults to the device's date.
  final DateTime? today;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final m = membership;
    if (m == null || !m.isOfficer) return const SizedBox.shrink();

    final String title;
    final String body;
    final bool urgent;
    if (m.lapsed) {
      title = m.planStatus == 'trial'
          ? 'Your free trial has ended'
          : "Your society's subscription has ended";
      body = 'Renew it in the web console to unlock officer actions again.';
      urgent = true;
    } else if (m.planStatus == 'trial' && m.renewsOn != null) {
      final end = DateTime.tryParse(m.renewsOn!);
      if (end == null) return const SizedBox.shrink();
      final now = today ?? DateTime.now();
      final days = DateTime(end.year, end.month, end.day)
          .difference(DateTime(now.year, now.month, now.day))
          .inDays;
      title = 'Free trial until ${DateFormat('d MMM yyyy').format(end)}';
      urgent = days <= 7;
      final left = days == 1 ? '1 day left' : '$days days left';
      body = urgent
          ? '$left. Choose a plan in the web console before it ends.'
          : '$left. No subscription payment is due until then.';
    } else {
      return const SizedBox.shrink();
    }

    final tone = urgent ? AppColors.goldDeep : AppColors.green;
    return Padding(
      padding: padding,
      child: Container(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        decoration: BoxDecoration(
          color: urgent ? const Color(0xFFFBF1DC) : AppColors.green50,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: tone.withValues(alpha: 0.25)),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(urgent ? Icons.schedule : Icons.celebration_outlined,
                size: 20, color: tone),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title,
                      style: TextStyle(
                          color: tone,
                          fontSize: 14,
                          fontWeight: FontWeight.w700)),
                  const SizedBox(height: 2),
                  Text(body,
                      style: const TextStyle(
                          color: AppColors.inkSoft, fontSize: 13, height: 1.35)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
