import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api.dart';
import '../theme.dart';
import 'legal_webview.dart';

/// What "Ask to join" does — usually: choose this society on the join form
/// the directory was opened from. Returns true when the directory and the
/// society's page should close, back to that form.
typedef AskToJoin = Future<bool> Function(BuildContext context, Society society);

/// Find a cooperative — the website's /cooperatives. The societies that chose
/// to be listed, ranked by how many of their members pay in; search, filter
/// by state and type, and open one to read about it or ask to join.
class FindCooperativeScreen extends StatefulWidget {
  const FindCooperativeScreen({
    super.key,
    required this.api,
    required this.onAskToJoin,
    this.memberOf = const {},
  });
  final Api api;
  final AskToJoin onAskToJoin;

  /// Societies this account already belongs to or has asked to join.
  final Set<int> memberOf;

  @override
  State<FindCooperativeScreen> createState() => _FindCooperativeScreenState();
}

const _sorts = {
  'active': 'Most active',
  'largest': 'Most members',
  'newest': 'Newest',
  'name': 'A–Z',
};

class _FindCooperativeScreenState extends State<FindCooperativeScreen> {
  final _search = TextEditingController();
  final _scroll = ScrollController();
  Timer? _debounce;
  String _query = '';
  String _state = '';
  String _type = '';
  String _sort = 'active';

  final List<DirectorySociety> _rows = [];
  // The top list: featured first, then the most active. Shown until the
  // member starts narrowing things down.
  List<DirectorySociety> _top = [];
  List<String> _states = [];
  List<String> _types = [];
  int _count = 0;
  int _page = 0;
  bool _loading = false;
  String? _error;
  // Each load carries the filters it was asked for; a reply to an older one
  // (the member kept typing) is dropped.
  int _generation = 0;

  bool get _filtered => _query.isNotEmpty || _state.isNotEmpty || _type.isNotEmpty;
  bool get _more => _rows.length < _count;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 400 &&
          _more &&
          !_loading) {
        _load();
      }
    });
    _load(reset: true);
    _loadTop();
  }

  Future<void> _loadTop() async {
    try {
      final top = await widget.api.directoryTop();
      if (mounted) setState(() => _top = top);
    } catch (_) {
      // The full list below still works; the strip just doesn't show.
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load({bool reset = false}) async {
    final generation = reset ? ++_generation : _generation;
    final page = reset ? 1 : _page + 1;
    setState(() {
      _loading = true;
      _error = null;
      if (reset) {
        _rows.clear();
        _count = 0;
      }
    });
    try {
      final r = await widget.api.directory(
          query: _query, state: _state, type: _type, sort: _sort, page: page);
      if (!mounted || generation != _generation) return;
      setState(() {
        _rows.addAll(r.results);
        _count = r.count;
        _page = page;
        _states = r.states;
        _types = r.types;
      });
    } catch (e) {
      if (mounted && generation == _generation) {
        setState(() => _error = errorMessage(
            e, 'Could not load cooperatives. Check your connection.'));
      }
    } finally {
      if (mounted && generation == _generation) {
        setState(() => _loading = false);
      }
    }
  }

  void _onSearch(String q) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (q.trim() == _query) return;
      _query = q.trim();
      _load(reset: true);
    });
  }

  Future<void> _pick(String title, List<String> options, String current,
      String allLabel, ValueChanged<String> onPicked,
      {bool capitalize = false}) async {
    final picked = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      backgroundColor: AppColors.card,
      builder: (context) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: Text(title,
                  style: const TextStyle(
                      color: AppColors.ink,
                      fontSize: 17,
                      fontWeight: FontWeight.w700)),
            ),
            for (final o in ['', ...options])
              ListTile(
                title: Text(o.isEmpty
                    ? allLabel
                    : capitalize
                        ? _capitalize(o)
                        : o),
                trailing: o.toLowerCase() == current.toLowerCase()
                    ? const Icon(Icons.check, color: AppColors.green)
                    : null,
                onTap: () => Navigator.pop(context, o),
              ),
          ],
        ),
      ),
    );
    if (picked != null && picked != current) {
      onPicked(picked);
      _load(reset: true);
    }
  }

  Future<void> _open(DirectorySociety s) async {
    final sent = await Navigator.of(context).push<bool>(MaterialPageRoute(
      builder: (_) => CooperativeDetailScreen(
        api: widget.api,
        slug: s.slug,
        onAskToJoin: widget.onAskToJoin,
        alreadyJoined: widget.memberOf.contains(s.id),
      ),
    ));
    if (sent == true && mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Find a cooperative'),
        backgroundColor: AppColors.card,
      ),
      body: RefreshIndicator(
        onRefresh: () => Future.wait([_load(reset: true), _loadTop()]),
        child: CustomScrollView(
          controller: _scroll,
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            SliverToBoxAdapter(child: _header()),
            if (_error != null && _rows.isEmpty)
              SliverFillRemaining(
                hasScrollBody: false,
                child: _message(Icons.cloud_off, _error!, action: 'Try again'),
              )
            else if (_rows.isEmpty && _loading)
              const SliverFillRemaining(
                hasScrollBody: false,
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_rows.isEmpty)
              SliverFillRemaining(
                hasScrollBody: false,
                child: _message(
                  Icons.travel_explore,
                  _filtered
                      ? 'No cooperatives match. Try another state or type.'
                      : 'No cooperatives are listed yet.',
                ),
              )
            else
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                sliver: SliverList.separated(
                  itemCount: _rows.length + (_more ? 1 : 0),
                  separatorBuilder: (_, __) => const SizedBox(height: 12),
                  itemBuilder: (context, i) {
                    if (i >= _rows.length) {
                      return const Padding(
                        padding: EdgeInsets.all(16),
                        child: Center(child: CircularProgressIndicator()),
                      );
                    }
                    final s = _rows[i];
                    return _SocietyCard(
                      society: s,
                      rank: null,
                      joined: widget.memberOf.contains(s.id),
                      onTap: () => _open(s),
                    );
                  },
                ),
              ),
            if (_rows.isNotEmpty && !_more)
              SliverToBoxAdapter(child: _footer()),
          ],
        ),
      ),
    );
  }

  Widget _header() {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'See how active each cooperative is and who can join, then send '
            'a request — an officer reviews it.',
            style: TextStyle(color: AppColors.muted, fontSize: 13, height: 1.4),
          ),
          if (!_filtered && _top.isNotEmpty) ...[
            const SizedBox(height: 16),
            const Text('Top cooperatives',
                style: TextStyle(
                    color: AppColors.ink,
                    fontSize: 17,
                    fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            SizedBox(
              height: 150,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _top.length,
                separatorBuilder: (_, __) => const SizedBox(width: 10),
                itemBuilder: (context, i) => _TopCard(
                  society: _top[i],
                  rank: i + 1,
                  onTap: () => _open(_top[i]),
                ),
              ),
            ),
            const SizedBox(height: 18),
            const Text('All cooperatives',
                style: TextStyle(
                    color: AppColors.ink,
                    fontSize: 17,
                    fontWeight: FontWeight.w700)),
          ],
          const SizedBox(height: 12),
          TextField(
            controller: _search,
            onChanged: _onSearch,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              hintText: 'Search by name',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: _search.text.isEmpty
                  ? null
                  : IconButton(
                      icon: const Icon(Icons.close),
                      onPressed: () {
                        _search.clear();
                        _onSearch('');
                        setState(() {});
                      },
                    ),
              filled: true,
              fillColor: AppColors.card,
              border: const OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 10),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _FilterChip(
                  label: _state.isEmpty ? 'All states' : _state,
                  active: _state.isNotEmpty,
                  onTap: () => _pick('State', _states, _state, 'All states',
                      (v) => _state = v),
                ),
                const SizedBox(width: 8),
                _FilterChip(
                  label: _type.isEmpty ? 'All types' : _capitalize(_type),
                  active: _type.isNotEmpty,
                  onTap: () => _pick('Type', _types, _type, 'All types',
                      (v) => _type = v,
                      capitalize: true),
                ),
                const SizedBox(width: 8),
                _FilterChip(
                  icon: Icons.sort,
                  label: _sorts[_sort]!,
                  active: false,
                  onTap: () async {
                    final picked = await showModalBottomSheet<String>(
                      context: context,
                      showDragHandle: true,
                      backgroundColor: AppColors.card,
                      builder: (context) => SafeArea(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            for (final e in _sorts.entries)
                              ListTile(
                                title: Text(e.value),
                                trailing: e.key == _sort
                                    ? const Icon(Icons.check,
                                        color: AppColors.green)
                                    : null,
                                onTap: () => Navigator.pop(context, e.key),
                              ),
                          ],
                        ),
                      ),
                    );
                    if (picked != null && picked != _sort) {
                      _sort = picked;
                      _load(reset: true);
                    }
                  },
                ),
              ],
            ),
          ),
          if (_count > 0 || _filtered) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: Text(
                    _loading && _rows.isEmpty
                        ? ''
                        : '$_count cooperative${_count == 1 ? '' : 's'}',
                    style:
                        const TextStyle(color: AppColors.muted, fontSize: 12),
                  ),
                ),
                if (_filtered)
                  TextButton(
                    onPressed: () {
                      _search.clear();
                      _query = '';
                      _state = '';
                      _type = '';
                      _load(reset: true);
                    },
                    child: const Text('Clear filters'),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _message(IconData icon, String text, {String? action}) => Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 40, color: AppColors.muted2),
            const SizedBox(height: 12),
            Text(text,
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.inkSoft, fontSize: 14)),
            if (action != null) ...[
              const SizedBox(height: 12),
              OutlinedButton(
                  onPressed: () => _load(reset: true), child: Text(action)),
            ],
          ],
        ),
      );

  Widget _footer() => const Padding(
        padding: EdgeInsets.fromLTRB(24, 4, 24, 32),
        child: Text(
          'Can’t see yours? Some cooperatives aren’t listed. If you know its '
          'name, search for it on the join form, or ask an officer for its '
          'invite link.',
          textAlign: TextAlign.center,
          style: TextStyle(color: AppColors.muted2, fontSize: 12, height: 1.4),
        ),
      );
}

String _capitalize(String s) =>
    s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.label,
    required this.active,
    required this.onTap,
    this.icon,
  });
  final String label;
  final bool active;
  final VoidCallback onTap;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: active ? AppColors.green50 : AppColors.card,
      shape: StadiumBorder(
          side: BorderSide(color: active ? AppColors.green : AppColors.line)),
      child: InkWell(
        customBorder: const StadiumBorder(),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon, size: 16, color: AppColors.inkSoft),
                const SizedBox(width: 4),
              ],
              Text(label,
                  style: TextStyle(
                      color: active ? AppColors.green : AppColors.inkSoft,
                      fontSize: 13,
                      fontWeight: FontWeight.w600)),
              const Icon(Icons.expand_more, size: 18, color: AppColors.muted2),
            ],
          ),
        ),
      ),
    );
  }
}

/// White or ink, whichever reads on the society's colour.
bool _isDark(Color c) => c.computeLuminance() < 0.4;

class _Logo extends StatelessWidget {
  const _Logo({required this.name, required this.logo, required this.color,
      this.size = 48});
  final String name;
  final String? logo;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) {
    final letter = Text(
      name.trim().isEmpty ? '?' : name.trim()[0].toUpperCase(),
      style: TextStyle(
          color: color, fontSize: size * 0.4, fontWeight: FontWeight.w700),
    );
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: AppColors.paper,
        borderRadius: BorderRadius.circular(size * 0.25),
        border: Border.all(color: AppColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      alignment: Alignment.center,
      child: logo == null
          ? letter
          : Padding(
              padding: EdgeInsets.all(size * 0.08),
              child: Image.network(logo!,
                  fit: BoxFit.contain, errorBuilder: (_, __, ___) => letter),
            ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill(this.text, {this.icon, this.highlight = false});
  final String text;
  final IconData? icon;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final fg = highlight ? AppColors.green : AppColors.inkSoft;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: highlight ? AppColors.green50 : AppColors.sand,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: fg),
            const SizedBox(width: 3),
          ],
          Text(text,
              style: TextStyle(
                  color: fg,
                  fontSize: 12,
                  fontWeight: highlight ? FontWeight.w600 : FontWeight.w400)),
        ],
      ),
    );
  }
}

class _SocietyCard extends StatelessWidget {
  const _SocietyCard({
    required this.society,
    required this.rank,
    required this.joined,
    required this.onTap,
  });
  final DirectorySociety society;
  final int? rank;
  final bool joined;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final s = society;
    final onBand = _isDark(s.color) ? AppColors.paper : AppColors.ink;
    return Material(
      color: AppColors.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(15),
        side: const BorderSide(color: AppColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                Container(height: 44, color: s.color),
                if (s.featured)
                  const Positioned(right: 10, top: 10, child: _FeaturedBadge())
                else if (rank != null)
                  Positioned(
                    right: 10,
                    top: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(
                        color: onBand.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.trending_up, size: 13, color: onBand),
                          const SizedBox(width: 3),
                          Text('Top $rank',
                              style: TextStyle(
                                  color: onBand,
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700)),
                        ],
                      ),
                    ),
                  ),
                Positioned(
                  left: 14,
                  bottom: -22,
                  child: _Logo(name: s.name, logo: s.logo, color: s.color,
                      size: 44),
                ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 30, 14, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Flexible(
                        child: Text(s.name,
                            style: const TextStyle(
                                color: AppColors.ink,
                                fontSize: 16,
                                fontWeight: FontWeight.w700)),
                      ),
                      if (s.verified) ...[
                        const SizedBox(width: 4),
                        const Padding(
                          padding: EdgeInsets.only(top: 2),
                          child: Icon(Icons.verified,
                              size: 17, color: AppColors.green),
                        ),
                      ],
                    ],
                  ),
                  if (s.summary.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(s.summary,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            color: AppColors.inkSoft, fontSize: 13, height: 1.35)),
                  ],
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      if (joined)
                        const _Pill('You’ve joined or asked',
                            icon: Icons.check, highlight: true)
                      else if (s.activity.isNotEmpty)
                        _Pill(s.activity, icon: Icons.bolt, highlight: true),
                      if (s.memberCount != null)
                        _Pill('${s.memberCount} members', icon: Icons.group),
                      if (s.place.isNotEmpty)
                        _Pill(s.place, icon: Icons.place_outlined),
                      if (s.coopType.isNotEmpty) _Pill(_capitalize(s.coopType)),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FeaturedBadge extends StatelessWidget {
  const _FeaturedBadge();

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(
          color: AppColors.gold,
          borderRadius: BorderRadius.circular(20),
        ),
        child: const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.star, size: 13, color: AppColors.ink),
            SizedBox(width: 3),
            Text('Featured',
                style: TextStyle(
                    color: AppColors.ink,
                    fontSize: 11,
                    fontWeight: FontWeight.w700)),
          ],
        ),
      );
}

/// A compact card for the top strip.
class _TopCard extends StatelessWidget {
  const _TopCard({
    required this.society,
    required this.rank,
    required this.onTap,
  });
  final DirectorySociety society;
  final int rank;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final s = society;
    final onBand = _isDark(s.color) ? AppColors.paper : AppColors.ink;
    final line = [
      if (s.activity.isNotEmpty) s.activity,
      if (s.memberCount != null) '${s.memberCount} members',
      if (s.place.isNotEmpty) s.place,
    ].join(' · ');
    return SizedBox(
      width: 220,
      child: Material(
        color: AppColors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(
              color: s.featured ? AppColors.gold : AppColors.line,
              width: s.featured ? 1.5 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                height: 34,
                color: s.color,
                padding: const EdgeInsets.symmetric(horizontal: 10),
                alignment: Alignment.centerRight,
                child: s.featured
                    ? const _FeaturedBadge()
                    : Text('#$rank',
                        style: TextStyle(
                            color: onBand,
                            fontSize: 12,
                            fontWeight: FontWeight.w700)),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        _Logo(name: s.name, logo: s.logo, color: s.color,
                            size: 32),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(s.name,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  color: AppColors.ink,
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                  height: 1.2)),
                        ),
                        if (s.verified)
                          const Icon(Icons.verified,
                              size: 15, color: AppColors.green),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(line.isEmpty ? s.summary : line,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            color: AppColors.muted, fontSize: 12, height: 1.3)),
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

// ── A society's page ────────────────────────────────────────────────────────
class CooperativeDetailScreen extends StatefulWidget {
  const CooperativeDetailScreen({
    super.key,
    required this.api,
    required this.slug,
    required this.onAskToJoin,
    this.alreadyJoined = false,
  });
  final Api api;
  final String slug;
  final AskToJoin onAskToJoin;
  final bool alreadyJoined;

  @override
  State<CooperativeDetailScreen> createState() =>
      _CooperativeDetailScreenState();
}

class _CooperativeDetailScreenState extends State<CooperativeDetailScreen> {
  late Future<SocietyProfile> _profile = widget.api.societyProfile(widget.slug);
  bool _asking = false;

  Future<void> _ask(SocietyProfile p) async {
    setState(() => _asking = true);
    try {
      final sent = await widget.onAskToJoin(context, p.society);
      if (sent && mounted) Navigator.of(context).pop(true);
    } finally {
      if (mounted) setState(() => _asking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<SocietyProfile>(
      future: _profile,
      builder: (context, snap) {
        final p = snap.data;
        return Scaffold(
          appBar: AppBar(
            backgroundColor: p?.color ?? AppColors.card,
            foregroundColor: p == null
                ? AppColors.ink
                : _isDark(p.color)
                    ? AppColors.paper
                    : AppColors.ink,
            elevation: 0,
          ),
          body: snap.connectionState != ConnectionState.done
              ? const Center(child: CircularProgressIndicator())
              : p == null
                  ? _notFound(snap.error)
                  : _body(p),
          bottomNavigationBar: p == null
              ? null
              : SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                    child: widget.alreadyJoined
                        ? const Text(
                            'You’re already a member, or your request is '
                            'waiting for an officer.',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: AppColors.muted))
                        : FilledButton.icon(
                            onPressed: _asking ? null : () => _ask(p),
                            icon: const Icon(Icons.group_add),
                            label: const Text('Ask to join',
                                style: TextStyle(fontWeight: FontWeight.w700)),
                          ),
                  ),
                ),
        );
      },
    );
  }

  Widget _notFound(Object? error) {
    final missing = error is ApiException && error.status == 404;
    return Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.travel_explore, size: 40, color: AppColors.muted2),
          const SizedBox(height: 12),
          Text(
            missing
                ? 'This cooperative’s page isn’t available.'
                : errorMessage(error, 'Could not load this cooperative.'),
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.inkSoft),
          ),
          if (!missing) ...[
            const SizedBox(height: 12),
            OutlinedButton(
              onPressed: () => setState(
                  () => _profile = widget.api.societyProfile(widget.slug)),
              child: const Text('Try again'),
            ),
          ],
        ],
      ),
    );
  }

  Widget _body(SocietyProfile p) {
    final dark = _isDark(p.color);
    final onBand = dark ? AppColors.paper : AppColors.ink;
    final chips = [
      if (p.coopType.isNotEmpty) (Icons.category_outlined, _capitalize(p.coopType)),
      if (p.place.isNotEmpty) (Icons.place_outlined, p.place),
      if (p.foundedYear != null) (Icons.history, 'Since ${p.foundedYear}'),
    ];
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        Container(
          color: p.color,
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _Logo(name: p.name, logo: p.logo, color: p.color, size: 64),
              const SizedBox(height: 14),
              Text(p.name,
                  style: TextStyle(
                      color: onBand,
                      fontSize: 24,
                      fontWeight: FontWeight.w700,
                      height: 1.2)),
              if (p.verified) ...[
                const SizedBox(height: 6),
                Row(children: [
                  Icon(Icons.verified, size: 16, color: onBand),
                  const SizedBox(width: 4),
                  Text('Verified',
                      style: TextStyle(
                          color: onBand,
                          fontSize: 12,
                          fontWeight: FontWeight.w700)),
                ]),
              ],
              if (p.tagline.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(p.tagline,
                    style: TextStyle(
                        color: onBand.withValues(alpha: 0.85),
                        fontSize: 15,
                        height: 1.4)),
              ],
              if (chips.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final (icon, text) in chips)
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: onBand.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(icon, size: 14, color: onBand),
                            const SizedBox(width: 4),
                            Text(text,
                                style: TextStyle(color: onBand, fontSize: 12)),
                          ],
                        ),
                      ),
                  ],
                ),
              ],
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              _Section(
                icon: Icons.info_outline,
                title: 'About',
                text: p.about,
                empty: 'The society hasn’t written about itself yet.',
              ),
              _Section(
                icon: Icons.how_to_reg_outlined,
                title: 'Who can join',
                text: p.eligibility,
                empty: 'Ask the society what it takes to become a member.',
              ),
              if (p.memberBenefits.trim().isNotEmpty)
                _Section(
                  icon: Icons.volunteer_activism_outlined,
                  title: 'What members get',
                  text: p.memberBenefits,
                ),
              if (p.savingsProducts.isNotEmpty || p.loanProducts.isNotEmpty)
                _Card(
                  icon: Icons.savings_outlined,
                  title: 'What the society offers',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (p.savingsProducts.isNotEmpty) ...[
                        const _Label('SAVINGS'),
                        for (final (name, desc) in p.savingsProducts)
                          _Product(name, desc),
                      ],
                      if (p.loanProducts.isNotEmpty) ...[
                        if (p.savingsProducts.isNotEmpty)
                          const SizedBox(height: 8),
                        const _Label('LOANS FOR MEMBERS'),
                        for (final (name, terms) in p.loanProducts)
                          _Product(name, terms),
                      ],
                    ],
                  ),
                ),
              _facts(p),
              _contact(p),
            ],
          ),
        ),
      ],
    );
  }

  Widget _facts(SocietyProfile p) {
    final rows = [
      if (p.memberCount != null) ('Members', '${p.memberCount}'),
      if (p.foundedYear != null) ('Founded', '${p.foundedYear}'),
      if (p.registrationNo.isNotEmpty) ('Registration no.', p.registrationNo),
    ];
    if (rows.isEmpty) return const SizedBox.shrink();
    return _Card(
      icon: Icons.insights_outlined,
      title: 'At a glance',
      child: Column(
        children: [
          for (final (label, value) in rows)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Row(
                children: [
                  Text(label,
                      style: const TextStyle(
                          color: AppColors.muted, fontSize: 13)),
                  const Spacer(),
                  Text(value,
                      style: const TextStyle(
                          color: AppColors.ink,
                          fontSize: 13,
                          fontWeight: FontWeight.w600)),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _contact(SocietyProfile p) {
    final items = [
      if (p.contactPhone.isNotEmpty) (Icons.call_outlined, p.contactPhone),
      if (p.contactEmail.isNotEmpty) (Icons.mail_outline, p.contactEmail),
      if (p.contactAddress.isNotEmpty) (Icons.place_outlined, p.contactAddress),
    ];
    if (items.isEmpty && p.website.isEmpty) return const SizedBox.shrink();
    return _Card(
      icon: Icons.contact_phone_outlined,
      title: 'Contact',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Copied rather than dialled: the app has no phone or mail
          // handler, and a copy works with whichever app the person uses.
          for (final (icon, text) in items)
            InkWell(
              onTap: () {
                Clipboard.setData(ClipboardData(text: text));
                ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('Copied $text')));
              },
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    Icon(icon, size: 18, color: AppColors.muted2),
                    const SizedBox(width: 10),
                    Expanded(
                        child: Text(text,
                            style: const TextStyle(
                                color: AppColors.inkSoft, fontSize: 14))),
                    const Icon(Icons.copy, size: 15, color: AppColors.muted2),
                  ],
                ),
              ),
            ),
          if (p.website.isNotEmpty)
            InkWell(
              onTap: () => Navigator.of(context).push(MaterialPageRoute(
                  builder: (_) =>
                      LegalWebView(url: p.website, title: p.name))),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    const Icon(Icons.language,
                        size: 18, color: AppColors.muted2),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                          p.website
                              .replaceFirst(RegExp(r'^https?://'), '')
                              .replaceFirst(RegExp(r'/$'), ''),
                          style: const TextStyle(
                              color: AppColors.green, fontSize: 14)),
                    ),
                    const Icon(Icons.open_in_new,
                        size: 15, color: AppColors.muted2),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _Card extends StatelessWidget {
  const _Card({required this.icon, required this.title, required this.child});
  final IconData icon;
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: AppColors.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Icon(icon, size: 19, color: AppColors.green),
            const SizedBox(width: 8),
            Expanded(
              child: Text(title,
                  style: const TextStyle(
                      color: AppColors.ink,
                      fontSize: 16,
                      fontWeight: FontWeight.w700)),
            ),
          ]),
          const SizedBox(height: 10),
          child,
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section(
      {required this.icon, required this.title, required this.text, this.empty});
  final IconData icon;
  final String title;
  final String text;
  final String? empty;

  @override
  Widget build(BuildContext context) {
    final paragraphs = text
        .split(RegExp(r'\n\s*\n'))
        .map((p) => p.trim())
        .where((p) => p.isNotEmpty)
        .toList();
    return _Card(
      icon: icon,
      title: title,
      child: paragraphs.isEmpty
          ? Text(empty ?? '',
              style: const TextStyle(color: AppColors.muted, fontSize: 13))
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final (i, p) in paragraphs.indexed)
                  Padding(
                    padding: EdgeInsets.only(top: i == 0 ? 0 : 10),
                    child: Text(p,
                        style: const TextStyle(
                            color: AppColors.inkSoft, fontSize: 14, height: 1.5)),
                  ),
              ],
            ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Text(text,
            style: const TextStyle(
                color: AppColors.muted,
                fontSize: 11,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.5)),
      );
}

class _Product extends StatelessWidget {
  const _Product(this.name, this.detail);
  final String name;
  final String detail;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 6),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(
          color: AppColors.paper,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: AppColors.line),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(name,
                style: const TextStyle(
                    color: AppColors.ink,
                    fontSize: 14,
                    fontWeight: FontWeight.w600)),
            if (detail.isNotEmpty)
              Text(detail,
                  style: const TextStyle(color: AppColors.muted, fontSize: 12)),
          ],
        ),
      );
}
