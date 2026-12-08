import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../l10n/app_localizations.dart';
import '../theme/app_theme.dart';

class CalendarScreen extends StatefulWidget {
  final AppController app;
  const CalendarScreen({super.key, required this.app});

  @override
  State<CalendarScreen> createState() => _CalendarScreenState();
}

class _CalendarScreenState extends State<CalendarScreen> {
  List<dynamic> _events = [];
  List<dynamic> _categories = [];
  int? _categoryFilter;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final cats = await widget.app.api.get('/event-categories');
    final evs = await widget.app.api.get(_categoryFilter != null ? '/events?categoryId=$_categoryFilter' : '/events');
    if (mounted) {
      setState(() {
        _categories = cats['items'] as List? ?? [];
        _events = evs['items'] as List? ?? [];
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('calendar'))),
      body: Column(
        children: [
          SizedBox(
            height: 46,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: const Text('All'),
                    selected: _categoryFilter == null,
                    onSelected: (_) {
                      _categoryFilter = null;
                      _load();
                    },
                  ),
                ),
                ..._categories.map(
                  (c) => Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      label: Text(app.lang == 'km' ? c['name_km'].toString() : c['name'].toString()),
                      selected: _categoryFilter == c['id'],
                      onSelected: (_) {
                        _categoryFilter = c['id'] as int;
                        _load();
                      },
                    ),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.all(12),
              itemCount: _events.length,
              itemBuilder: (context, i) {
                final ev = _events[i] as Map<String, dynamic>;
                return Card(
                  child: ListTile(
                    leading: const Icon(Icons.event, color: AnjaliColors.accentBlue),
                    title: Text(
                      app.lang == 'km' && (ev['title_km']?.toString().isNotEmpty ?? false)
                          ? ev['title_km'].toString()
                          : ev['title'].toString(),
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    subtitle: Text('${ev['start_date']} · ${ev['start_time']} - ${ev['end_time']}\n${ev['location']}'),
                    isThreeLine: true,
                    trailing: IconButton(
                      icon: const Icon(Icons.notifications_active_outlined),
                      onPressed: () async {
                        await app.api.post('/events/${ev['id']}/reminders', {'minutes_before': 60});
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Reminder scheduled')));
                        }
                      },
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class LocationScreen extends StatefulWidget {
  final AppController app;
  const LocationScreen({super.key, required this.app});

  @override
  State<LocationScreen> createState() => _LocationScreenState();
}

class _LocationScreenState extends State<LocationScreen> {
  static const LatLng _campus = LatLng(13.3633, 103.8564);
  final Completer<GoogleMapController> _controller = Completer();
  final Set<Marker> _markers = {
    const Marker(
      markerId: MarkerId('anjali_campus'),
      position: _campus,
      infoWindow: InfoWindow(title: 'Anjali House NGO Campus', snippet: 'Wat Bo Village, Siem Reap, Cambodia'),
    ),
  };

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('location'))),
      body: Column(
        children: [
          Expanded(
            child: GoogleMap(
              initialCameraPosition: const CameraPosition(target: _campus, zoom: 15),
              markers: _markers,
              gestureRecognizers: <Factory<OneSequenceGestureRecognizer>>{
                Factory<OneSequenceGestureRecognizer>(() => EagerGestureRecognizer()),
              },
              onMapCreated: (c) {
                if (!_controller.isCompleted) _controller.complete(c);
              },
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('Anjali House NGO Campus', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                const Text('Wat Bo Village, Sala Kamreuk Commune, Siem Reap, Cambodia'),
                const SizedBox(height: 10),
                FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: AnjaliColors.accentBlue),
                  onPressed: () => launchUrl(
                    Uri.parse('https://www.google.com/maps/dir/?api=1&destination=13.3633,103.8564'),
                    mode: LaunchMode.externalApplication,
                  ),
                  icon: const Icon(Icons.directions),
                  label: Text(app.tr('directions')),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class NewsScreen extends StatefulWidget {
  final AppController app;
  const NewsScreen({super.key, required this.app});

  @override
  State<NewsScreen> createState() => _NewsScreenState();
}

class _NewsScreenState extends State<NewsScreen> {
  List<dynamic> _items = [];
  @override
  void initState() {
    super.initState();
    widget.app.api.get('/news').then((res) {
      if (mounted) setState(() => _items = res['items'] as List? ?? []);
    });
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('news'))),
      body: ListView.builder(
        padding: const EdgeInsets.all(12),
        itemCount: _items.length,
        itemBuilder: (context, i) {
          final n = _items[i] as Map<String, dynamic>;
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${n['category']} · ${n['published_at']}', style: const TextStyle(fontSize: 11, color: AnjaliColors.primaryGreen)),
                  const SizedBox(height: 4),
                  Text(app.lang == 'km' && (n['title_km']?.toString().isNotEmpty ?? false) ? n['title_km'] : n['title'],
                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                  const SizedBox(height: 6),
                  Text(app.lang == 'km' && (n['summary_km']?.toString().isNotEmpty ?? false) ? n['summary_km'] : n['summary']),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class GalleryScreen extends StatefulWidget {
  final AppController app;
  const GalleryScreen({super.key, required this.app});

  @override
  State<GalleryScreen> createState() => _GalleryScreenState();
}

class _GalleryScreenState extends State<GalleryScreen> {
  List<dynamic> _items = [];
  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final res = await widget.app.api.get('/gallery');
    if (mounted) setState(() => _items = res['items'] as List? ?? []);
  }

  Future<void> _upload() async {
    final picked = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1000);
    if (picked == null) return;
    final b64 = 'data:image/jpeg;base64,${base64Encode(await picked.readAsBytes())}';
    await widget.app.api.post('/gallery', {'title': 'Mobile Upload', 'category': 'Campus', 'image_url': b64});
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('gallery'))),
      floatingActionButton: app.isPrivileged
          ? FloatingActionButton(onPressed: _upload, child: const Icon(Icons.add_a_photo))
          : null,
      body: GridView.builder(
        padding: const EdgeInsets.all(12),
        itemCount: _items.length,
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 10, mainAxisSpacing: 10),
        itemBuilder: (context, i) {
          final g = _items[i] as Map<String, dynamic>;
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.end,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Expanded(child: Center(child: Icon(Icons.photo, size: 42, color: AnjaliColors.primaryGreen))),
                  Text(g['title'].toString(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                  Text(g['category'].toString(), style: const TextStyle(fontSize: 11, color: Colors.grey)),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class QaScreen extends StatefulWidget {
  final AppController app;
  const QaScreen({super.key, required this.app});

  @override
  State<QaScreen> createState() => _QaScreenState();
}

class _QaScreenState extends State<QaScreen> {
  List<dynamic> _items = [];
  final _subCtrl = TextEditingController();
  final _qCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final res = await widget.app.api.get('/questions');
    if (mounted) setState(() => _items = res['items'] as List? ?? []);
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('qa'))),
      body: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                children: [
                  TextField(controller: _subCtrl, decoration: const InputDecoration(labelText: 'Subject')),
                  const SizedBox(height: 8),
                  TextField(controller: _qCtrl, decoration: const InputDecoration(labelText: 'Question'), maxLines: 2),
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: () async {
                      await app.api.post('/questions', {'subject': _subCtrl.text, 'question_text': _qCtrl.text});
                      _subCtrl.clear();
                      _qCtrl.clear();
                      _load();
                    },
                    child: Text(app.tr('submit')),
                  ),
                ],
              ),
            ),
          ),
          ..._items.map(
            (q) => Card(
              child: ListTile(
                title: Text(q['subject'].toString(), style: const TextStyle(fontWeight: FontWeight.bold)),
                subtitle: Text('${q['question_text']}\n${q['admin_reply']?.toString().isNotEmpty == true ? 'Reply: ${q['admin_reply']}' : 'Pending reply'}'),
                isThreeLine: true,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class ContactScreen extends StatefulWidget {
  final AppController app;
  const ContactScreen({super.key, required this.app});

  @override
  State<ContactScreen> createState() => _ContactScreenState();
}

class _ContactScreenState extends State<ContactScreen> {
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _subCtrl = TextEditingController();
  final _msgCtrl = TextEditingController();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.app.tr('contact'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Your Name')),
          const SizedBox(height: 10),
          TextField(controller: _emailCtrl, decoration: const InputDecoration(labelText: 'Email')),
          const SizedBox(height: 10),
          TextField(controller: _subCtrl, decoration: const InputDecoration(labelText: 'Subject')),
          const SizedBox(height: 10),
          TextField(controller: _msgCtrl, decoration: const InputDecoration(labelText: 'Message'), maxLines: 4),
          const SizedBox(height: 16),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AnjaliColors.primaryGreen),
            onPressed: () async {
              await widget.app.api.post('/contact', {
                'sender_name': _nameCtrl.text,
                'sender_email': _emailCtrl.text,
                'subject': _subCtrl.text,
                'message': _msgCtrl.text,
              });
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Message sent')));
                Navigator.pop(context);
              }
            },
            child: Text(widget.app.tr('submit')),
          ),
        ],
      ),
    );
  }
}

class AboutUsScreen extends StatelessWidget {
  final AppController app;
  const AboutUsScreen({super.key, required this.app});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('aboutUs'))),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(child: Image.asset('assets/images/anjali_logo.webp', height: 80)),
            const SizedBox(height: 16),
            Text(app.tr('appName'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AnjaliColors.primaryGreen)),
            const SizedBox(height: 8),
            Text(app.tr('motto'), style: const TextStyle(fontWeight: FontWeight.w600, color: AnjaliColors.accentBlue)),
            const SizedBox(height: 12),
            const Text(
              'Anjali House is a non-profit organization in Siem Reap, Cambodia supporting underprivileged children through education, arts, computer literacy, and community care.',
              style: TextStyle(height: 1.5),
            ),
          ],
        ),
      ),
    );
  }
}

class NotificationsScreen extends StatefulWidget {
  final AppController app;
  const NotificationsScreen({super.key, required this.app});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<dynamic> _items = [];
  @override
  void initState() {
    super.initState();
    widget.app.api.get('/notifications').then((res) {
      if (mounted) setState(() => _items = res['items'] as List? ?? []);
    });
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('notifications'))),
      body: ListView.builder(
        itemCount: _items.length,
        itemBuilder: (context, i) {
          final n = _items[i] as Map<String, dynamic>;
          return ListTile(
            leading: const Icon(Icons.notifications, color: AnjaliColors.accentBlue),
            title: Text(app.lang == 'km' && (n['title_km']?.toString().isNotEmpty ?? false) ? n['title_km'] : n['title']),
            subtitle: Text(app.lang == 'km' && (n['body_km']?.toString().isNotEmpty ?? false) ? n['body_km'] : n['body']),
          );
        },
      ),
    );
  }
}

class SettingsScreen extends StatelessWidget {
  final AppController app;
  const SettingsScreen({super.key, required this.app});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('settings'))),
      body: ListView(
        children: [
          SwitchListTile(
            title: Text('${app.tr('language')} (${app.lang == 'en' ? 'English' : 'ខ្មែរ'})'),
            value: app.lang == 'km',
            onChanged: (_) => app.toggleLang(),
          ),
          SwitchListTile(
            title: Text(app.tr('darkMode')),
            value: app.themeMode == ThemeMode.dark,
            onChanged: (_) => app.toggleTheme(),
          ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.logout, color: Colors.red),
            title: Text(app.tr('logout'), style: const TextStyle(color: Colors.red)),
            onTap: app.logout,
          ),
        ],
      ),
    );
  }
}
