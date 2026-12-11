import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:cooperativeos_mobile/api.dart';
import 'package:cooperativeos_mobile/screens/join_screen.dart';
import 'package:cooperativeos_mobile/theme.dart';

Map<String, dynamic> _card(int id, String name, String slug,
        {String activity = '', int? members, bool featured = false}) =>
    {
      'id': id, 'name': name, 'slug': slug, 'country': 'NG',
      'state': 'Lagos', 'lga': '', 'logo': null, 'brand_color': '#0b4f3a',
      'coop_type': 'multipurpose', 'tagline': '', 'summary': 'A society.',
      'founded_year': null, 'verified': true, 'member_count': members,
      'activity': activity, 'featured': featured,
    };

void main() {
  testWidgets('browse, filter, open a society and choose it on the join form',
      (tester) async {
    final asked = <Map<String, String>>[];
    final server = MockClient((req) async {
      if (req.url.path.endsWith('/public/directory/top/')) {
        return http.Response(
            jsonEncode({
              'results': [
                _card(9, 'Paid Society', 'paid', featured: true),
                _card(7, 'Imole Cooperative', 'imole',
                    activity: 'Very active', members: 40),
              ],
            }),
            200);
      }
      if (req.url.path.endsWith('/public/directory/')) {
        asked.add(req.url.queryParameters);
        final lagosOnly = req.url.queryParameters['state'] == 'Lagos';
        return http.Response(
            jsonEncode({
              'count': lagosOnly ? 1 : 2,
              'page_size': 12,
              'results': [
                _card(7, 'Imole Cooperative', 'imole',
                    activity: 'Very active', members: 40),
                if (!lagosOnly) _card(8, 'Aba Traders', 'aba'),
              ],
              'facets': {'states': ['Abia', 'Lagos'], 'types': ['multipurpose']},
            }),
            200);
      }
      if (req.url.path.endsWith('/public/societies/imole/')) {
        return http.Response(
            jsonEncode({
              ..._card(7, 'Imole Cooperative', 'imole'),
              'registration_no': '', 'tagline': 'Savings for traders',
              'about': 'We started in a market.',
              'eligibility': 'Trade in Lagos.', 'member_benefits': '',
              'website': '', 'contact_email': 'hi@imole.test',
              'contact_phone': '', 'contact_address': '',
              'products': {
                'loans': [
                  {'name': 'Quick Loan', 'interest_rate': '10.00',
                   'max_term_months': 6}
                ],
                'savings': [],
              },
            }),
            200);
      }
      return http.Response('{}', 404);
    });

    tester.view.physicalSize = const Size(1170, 3000);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);

    await http.runWithClient(() async {
      await tester.pumpWidget(MaterialApp(
          theme: buildTheme(),
          home: JoinScreen(api: Api('http://test/api/v1'))));

      await tester.tap(find.text('Not sure? Browse cooperatives'));
      await tester.pumpAndSettle();

      // The top list leads: featured first, then ranked by activity.
      expect(find.text('Find a cooperative'), findsOneWidget);
      expect(find.text('Top cooperatives'), findsOneWidget);
      expect(find.text('Paid Society'), findsOneWidget);
      expect(find.text('Featured'), findsOneWidget);
      expect(find.text('#2'), findsOneWidget);
      expect(find.text('Very active · 40 members · Lagos'), findsOneWidget);
      // Then the full list.
      expect(find.text('All cooperatives'), findsOneWidget);
      expect(find.text('Aba Traders'), findsOneWidget);
      expect(asked.first['sort'], 'active');

      // Filter by state.
      await tester.tap(find.text('All states'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Lagos').last);
      await tester.pumpAndSettle();
      expect(asked.last['state'], 'Lagos');
      expect(find.text('Aba Traders'), findsNothing);
      // Filtering hides the top list.
      expect(find.text('Top cooperatives'), findsNothing);

      // The society's page.
      await tester.tap(find.text('Imole Cooperative'));
      await tester.pumpAndSettle();
      expect(find.text('Savings for traders'), findsOneWidget);
      expect(find.text('Trade in Lagos.'), findsOneWidget);
      expect(find.text('10% flat · up to 6 months'), findsOneWidget);

      // Ask to join: back on the join form with the society chosen.
      await tester.tap(find.text('Ask to join'));
      await tester.pumpAndSettle();
      expect(find.text('Find a cooperative'), findsNothing);
      expect(find.widgetWithText(TextField, 'Full name'), findsOneWidget);
      expect(find.textContaining('Imole Cooperative'), findsWidgets);
    }, () => server);
  });
}
