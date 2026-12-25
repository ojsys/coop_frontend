// The officer-only subscription notice: a free trial (a promotion included)
// and when it ends, or that the subscription has ended. Members see nothing.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cooperativeos_mobile/api.dart';
import 'package:cooperativeos_mobile/screens/subscription_notice.dart';

Membership _m({
  bool officer = true,
  String? status = 'trial',
  String? renewsOn = '2027-02-28',
  bool lapsed = false,
}) =>
    Membership(
      id: 1,
      cooperativeId: 1,
      cooperativeName: 'Imole',
      memberNo: 'M-001',
      roleSlug: officer ? 'secretary' : 'member',
      roleName: officer ? 'Secretary' : 'Member',
      shareCapital: 0,
      isOfficer: officer,
      planStatus: status,
      renewsOn: renewsOn,
      lapsed: lapsed,
    );

Future<void> _pump(WidgetTester tester, Membership m) => tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SubscriptionNotice(
              membership: m, today: DateTime(2027, 1, 1)),
        ),
      ),
    );

void main() {
  testWidgets('an officer sees the trial end date and days left',
      (tester) async {
    await _pump(tester, _m());
    expect(find.text('Free trial until 28 Feb 2027'), findsOneWidget);
    expect(find.textContaining('58 days left'), findsOneWidget);
  });

  testWidgets('the last week asks the officer to choose a plan',
      (tester) async {
    await _pump(tester, _m(renewsOn: '2027-01-02'));
    expect(find.textContaining('1 day left'), findsOneWidget);
    expect(find.textContaining('web console'), findsOneWidget);
  });

  testWidgets('a lapsed subscription says so', (tester) async {
    await _pump(tester, _m(status: 'past_due', lapsed: true));
    expect(find.text("Your society's subscription has ended"), findsOneWidget);
  });

  testWidgets('an ordinary member sees nothing', (tester) async {
    await _pump(tester, _m(officer: false));
    expect(find.byType(Text), findsNothing);
  });

  testWidgets('nothing shows for a paying society', (tester) async {
    await _pump(tester, _m(status: 'active'));
    expect(find.byType(Text), findsNothing);
  });

  test('the plan fields are read from /me/', () {
    final m = Membership.fromJson({
      'id': 1,
      'cooperative_id': 2,
      'cooperative_name': 'Imole',
      'member_no': 'M-1',
      'share_capital': '0',
      'is_officer': true,
      'plan': {
        'status': 'trial',
        'renews_on': '2027-02-28',
        'lapsed': false,
        'features': <String>[],
      },
    });
    expect(m.isOfficer, isTrue);
    expect(m.planStatus, 'trial');
    expect(m.renewsOn, '2027-02-28');
    expect(m.lapsed, isFalse);
  });
}
