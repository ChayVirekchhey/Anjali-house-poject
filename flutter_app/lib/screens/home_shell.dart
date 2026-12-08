import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../theme/app_theme.dart';
import 'academic_screens.dart';
import 'calendar_community_screens.dart';

class HomeShell extends StatefulWidget {
  final AppController app;
  const HomeShell({super.key, required this.app});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tabIndex = 0;
  Map<String, dynamic>? _overview;

  @override
  void initState() {
    super.initState();
    _loadOverview();
  }

  Future<void> _loadOverview() async {
    try {
      final res = await widget.app.api.get('/dashboard/overview');
      if (mounted) setState(() => _overview = Map<String, dynamic>.from(res['data'] as Map));
    } catch (_) {
      // ignore
    }
  }

  void _push(Widget screen) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen)).then((_) => _loadOverview());
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    final pages = [
      _buildHomeTab(app),
      StudentsScreen(app: app),
      CalendarScreen(app: app),
      SettingsScreen(app: app),
    ];

    return Scaffold(
      body: pages[_tabIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.home_outlined), selectedIcon: const Icon(Icons.home), label: app.tr('home')),
          NavigationDestination(icon: const Icon(Icons.people_outline), selectedIcon: const Icon(Icons.people), label: app.tr('students')),
          NavigationDestination(icon: const Icon(Icons.calendar_month_outlined), selectedIcon: const Icon(Icons.calendar_month), label: app.tr('calendar')),
          NavigationDestination(icon: const Icon(Icons.settings_outlined), selectedIcon: const Icon(Icons.settings), label: app.tr('settings')),
        ],
      ),
    );
  }

  Widget _buildHomeTab(AppController app) {
    final user = app.user ?? {};
    final news = (_overview?['latestNews'] as List?) ?? [];
    final events = (_overview?['upcomingEvents'] as List?) ?? [];

    final menuItems = [
      (app.tr('register'), Icons.person_add_alt_1, AnjaliColors.accentBlue, () => _push(StudentRegistrationScreen(app: app))),
      (app.tr('students'), Icons.groups, AnjaliColors.primaryGreen, () => _push(StudentsScreen(app: app))),
      (app.tr('news'), Icons.newspaper, Colors.amber.shade700, () => _push(NewsScreen(app: app))),
      (app.tr('events'), Icons.event, Colors.purple, () => _push(CalendarScreen(app: app))),
      (app.tr('location'), Icons.location_on, const Color(0xFFE11D48), () => _push(LocationScreen(app: app))),
      (app.tr('gallery'), Icons.photo_library, Colors.lightBlue, () => _push(GalleryScreen(app: app))),
      (app.tr('qa'), Icons.help_outline, Colors.indigo, () => _push(QaScreen(app: app))),
      (app.tr('contact'), Icons.mail_outline, Colors.teal, () => _push(ContactScreen(app: app))),
      (app.tr('aboutUs'), Icons.info_outline, Colors.blueGrey, () => _push(AboutUsScreen(app: app))),
    ];

    return SafeArea(
      child: RefreshIndicator(
        onRefresh: _loadOverview,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Blue Profile Header & 4 KPI Grid
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AnjaliColors.accentBlue,
                borderRadius: BorderRadius.circular(20),
              ),
              child: Column(
                children: [
                  Row(
                    children: [
                      CircleAvatar(
                        radius: 22,
                        backgroundColor: Colors.white,
                        child: Padding(
                          padding: const EdgeInsets.all(4),
                          child: Image.asset('assets/images/anjali_logo.webp'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              user['full_name']?.toString() ?? 'Anjali User',
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15),
                            ),
                            Text(
                              '${user['role']} · ${app.tr('appName')}',
                              style: const TextStyle(color: Color(0xFFDBEAFE), fontSize: 12),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        onPressed: () => _push(NotificationsScreen(app: app)),
                        icon: const Icon(Icons.notifications_none, color: Colors.white),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  GridView.count(
                    crossAxisCount: 2,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    crossAxisSpacing: 10,
                    mainAxisSpacing: 10,
                    childAspectRatio: 2.1,
                    children: [
                      _kpiTile(app.tr('totalStudents'), '${_overview?['totalStudents'] ?? 0}', AnjaliColors.accentBlue),
                      _kpiTile(app.tr('totalTeachers'), '${_overview?['totalTeachers'] ?? 0}', AnjaliColors.primaryGreen),
                      _kpiTile(app.tr('totalClasses'), '${_overview?['totalClasses'] ?? 0}', Colors.amber.shade700),
                      _kpiTile(app.tr('absencesToday'), '${_overview?['absencesToday'] ?? 0}', Colors.purple),
                    ],
                  ),
                ],
              ),
            ),

            const SizedBox(height: 20),
            Text(app.tr('mainMenu'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
            const SizedBox(height: 10),
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: menuItems.length,
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 3,
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
                childAspectRatio: 1.05,
              ),
              itemBuilder: (context, idx) {
                final item = menuItems[idx];
                return InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: item.$4,
                  child: Card(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        CircleAvatar(
                          backgroundColor: item.$3.withValues(alpha: 0.12),
                          child: Icon(item.$2, color: item.$3, size: 22),
                        ),
                        const SizedBox(height: 8),
                        Text(item.$1, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                      ],
                    ),
                  ),
                );
              },
            ),

            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _push(AttendanceScreen(app: app)),
                    icon: const Icon(Icons.fact_check_outlined, size: 18),
                    label: Text(app.tr('attendance'), style: const TextStyle(fontSize: 12)),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _push(GradesScreen(app: app)),
                    icon: const Icon(Icons.grade_outlined, size: 18),
                    label: Text(app.tr('grades'), style: const TextStyle(fontSize: 12)),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _push(ClassTransferScreen(app: app)),
                    icon: const Icon(Icons.swap_horiz, size: 18),
                    label: Text(app.tr('transfers'), style: const TextStyle(fontSize: 12), overflow: TextOverflow.ellipsis),
                  ),
                ),
              ],
            ),

            const SizedBox(height: 20),
            Text(app.tr('latestNews'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            ...news.take(2).map(
              (n) => Card(
                child: ListTile(
                  leading: const Icon(Icons.campaign_outlined, color: AnjaliColors.accentBlue),
                  title: Text(
                    app.lang == 'km' && (n['title_km']?.toString().isNotEmpty ?? false) ? n['title_km'] : n['title'],
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text(n['published_at']?.toString() ?? '', style: const TextStyle(fontSize: 11)),
                  onTap: () => _push(NewsScreen(app: app)),
                ),
              ),
            ),

            const SizedBox(height: 16),
            Text(app.tr('upcomingEvents'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            ...events.take(2).map(
              (ev) => Card(
                child: ListTile(
                  leading: const Icon(Icons.event_available, color: AnjaliColors.primaryGreen),
                  title: Text(
                    app.lang == 'km' && (ev['title_km']?.toString().isNotEmpty ?? false) ? ev['title_km'] : ev['title'],
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text('${ev['start_date']} · ${ev['start_time']}', style: const TextStyle(fontSize: 11)),
                  onTap: () => _push(CalendarScreen(app: app)),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _kpiTile(String label, String value, Color accent) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(label, style: const TextStyle(fontSize: 11, color: Colors.black54), overflow: TextOverflow.ellipsis),
          const SizedBox(height: 2),
          Text(value, style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: accent)),
        ],
      ),
    );
  }
}
