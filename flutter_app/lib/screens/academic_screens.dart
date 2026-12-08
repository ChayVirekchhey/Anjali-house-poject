import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../l10n/app_localizations.dart';
import '../theme/app_theme.dart';

class StudentsScreen extends StatefulWidget {
  final AppController app;
  const StudentsScreen({super.key, required this.app});

  @override
  State<StudentsScreen> createState() => _StudentsScreenState();
}

class _StudentsScreenState extends State<StudentsScreen> {
  List<dynamic> _students = [];
  List<dynamic> _classes = [];
  int? _classId;
  String _search = '';
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final clsRes = await widget.app.api.get('/classes');
      final q = <String>[];
      if (_search.isNotEmpty) q.add('search=${Uri.encodeComponent(_search)}');
      if (_classId != null) q.add('classId=$_classId');
      final stuRes = await widget.app.api.get('/students${q.isEmpty ? '' : '?${q.join('&')}'}');
      if (mounted) {
        setState(() {
          _classes = clsRes['items'] as List? ?? [];
          _students = stuRes['items'] as List? ?? [];
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('students'))),
      floatingActionButton: FloatingActionButton(
        backgroundColor: AnjaliColors.accentBlue,
        onPressed: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => StudentRegistrationScreen(app: app)),
        ).then((_) => _load()),
        child: const Icon(Icons.add, color: Colors.white),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    decoration: InputDecoration(
                      hintText: app.tr('searchHint'),
                      prefixIcon: const Icon(Icons.search),
                    ),
                    onChanged: (v) {
                      _search = v;
                      _load();
                    },
                  ),
                ),
                const SizedBox(width: 8),
                DropdownButton<int?>(
                  value: _classId,
                  hint: Text(app.tr('classes')),
                  items: [
                    const DropdownMenuItem(value: null, child: Text('All')),
                    ..._classes.map((c) => DropdownMenuItem(value: c['id'] as int, child: Text(c['name'].toString()))),
                  ],
                  onChanged: (v) {
                    _classId = v;
                    _load();
                  },
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : ListView.builder(
                    itemCount: _students.length,
                    itemBuilder: (context, i) {
                      final s = _students[i] as Map<String, dynamic>;
                      final name = app.lang == 'km' && (s['full_name_km']?.toString().isNotEmpty ?? false)
                          ? s['full_name_km'].toString()
                          : s['full_name'].toString();
                      return Card(
                        margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                        child: ListTile(
                          leading: CircleAvatar(
                            backgroundColor: AnjaliColors.softMint,
                            child: Text(name.substring(0, 1).toUpperCase(), style: const TextStyle(color: AnjaliColors.primaryGreen)),
                          ),
                          title: Text(name, style: const TextStyle(fontWeight: FontWeight.bold)),
                          subtitle: Text('#${s['student_code']} · ${s['class_name'] ?? '-'} · ${s['registration_status']}'),
                          trailing: const Icon(Icons.chevron_right),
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

class StudentRegistrationScreen extends StatefulWidget {
  final AppController app;
  const StudentRegistrationScreen({super.key, required this.app});

  @override
  State<StudentRegistrationScreen> createState() => _StudentRegistrationScreenState();
}

class _StudentRegistrationScreenState extends State<StudentRegistrationScreen> {
  final _nameCtrl = TextEditingController();
  final _nameKmCtrl = TextEditingController();
  final _dobCtrl = TextEditingController(text: '2014-05-12');
  final _guardianCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();
  String _gender = 'Female';
  int? _classId;
  List<dynamic> _classes = [];
  String _photoDataUrl = '';
  bool _saving = false;
  String? _msg;

  @override
  void initState() {
    super.initState();
    widget.app.api.get('/classes').then((res) {
      if (mounted) setState(() => _classes = res['items'] as List? ?? []);
    });
  }

  Future<void> _pickImage() async {
    final picker = ImagePicker();
    final file = await picker.pickImage(source: ImageSource.gallery, maxWidth: 800, imageQuality: 80);
    if (file != null) {
      final bytes = await file.readAsBytes();
      setState(() => _photoDataUrl = 'data:image/jpeg;base64,${base64Encode(bytes)}');
    }
  }

  Future<void> _submit() async {
    setState(() {
      _saving = true;
      _msg = null;
    });
    try {
      await widget.app.api.post('/students', {
        'full_name': _nameCtrl.text.trim(),
        'full_name_km': _nameKmCtrl.text.trim(),
        'date_of_birth': _dobCtrl.text.trim(),
        'gender': _gender,
        'class_id': _classId,
        'guardian_name': _guardianCtrl.text.trim(),
        'guardian_phone': _phoneCtrl.text.trim(),
        'address': _addressCtrl.text.trim(),
        'photo_url': _photoDataUrl,
      });
      if (mounted) Navigator.pop(context);
    } catch (e) {
      setState(() => _msg = e.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('register'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_msg != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(_msg!, style: const TextStyle(color: Colors.red)),
            ),
          TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Full Name (EN)')),
          const SizedBox(height: 10),
          TextField(controller: _nameKmCtrl, decoration: const InputDecoration(labelText: 'Full Name (Khmer)')),
          const SizedBox(height: 10),
          TextField(controller: _dobCtrl, decoration: const InputDecoration(labelText: 'Date of Birth (YYYY-MM-DD)')),
          const SizedBox(height: 10),
          DropdownButtonFormField<String>(
            initialValue: _gender,
            decoration: const InputDecoration(labelText: 'Gender'),
            items: ['Female', 'Male', 'Other'].map((g) => DropdownMenuItem(value: g, child: Text(g))).toList(),
            onChanged: (v) => setState(() => _gender = v ?? 'Female'),
          ),
          const SizedBox(height: 10),
          DropdownButtonFormField<int?>(
            initialValue: _classId,
            decoration: InputDecoration(labelText: app.tr('classes')),
            items: [
              const DropdownMenuItem(value: null, child: Text('-- Assign Class --')),
              ..._classes.map((c) => DropdownMenuItem(value: c['id'] as int, child: Text(c['name'].toString()))),
            ],
            onChanged: (v) => setState(() => _classId = v),
          ),
          const SizedBox(height: 10),
          TextField(controller: _guardianCtrl, decoration: const InputDecoration(labelText: 'Guardian Name')),
          const SizedBox(height: 10),
          TextField(controller: _phoneCtrl, decoration: const InputDecoration(labelText: 'Guardian Phone')),
          const SizedBox(height: 10),
          TextField(controller: _addressCtrl, decoration: const InputDecoration(labelText: 'Address')),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: _pickImage,
            icon: const Icon(Icons.photo_camera),
            label: Text(_photoDataUrl.isEmpty ? 'Attach Photo' : 'Photo Selected'),
          ),
          const SizedBox(height: 16),
          SizedBox(
            height: 48,
            child: FilledButton(
              style: FilledButton.styleFrom(backgroundColor: AnjaliColors.primaryGreen),
              onPressed: _saving ? null : _submit,
              child: Text(_saving ? '...' : app.tr('submit')),
            ),
          ),
        ],
      ),
    );
  }
}

class AttendanceScreen extends StatefulWidget {
  final AppController app;
  const AttendanceScreen({super.key, required this.app});

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  List<dynamic> _classes = [];
  List<dynamic> _students = [];
  int? _classId;
  final Map<int, String> _statusByStudent = {};
  final String _date = DateTime.now().toIso8601String().substring(0, 10);

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    final clsRes = await widget.app.api.get('/classes');
    final items = clsRes['items'] as List? ?? [];
    if (items.isNotEmpty) {
      _classId = items.first['id'] as int;
      await _loadClassStudents(_classId!);
    }
    if (mounted) setState(() => _classes = items);
  }

  Future<void> _loadClassStudents(int cid) async {
    final res = await widget.app.api.get('/students?classId=$cid');
    final list = res['items'] as List? ?? [];
    for (final s in list) {
      _statusByStudent[s['id'] as int] = 'PRESENT';
    }
    if (mounted) setState(() => _students = list);
  }

  Future<void> _save() async {
    if (_classId == null || _students.isEmpty) return;
    await widget.app.api.post('/attendance', {
      'class_id': _classId,
      'attendance_date': _date,
      'session': 'FULL_DAY',
      'records': _students.map((s) => {'studentId': s['id'], 'status': _statusByStudent[s['id']] ?? 'PRESENT'}).toList(),
    });
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Attendance saved')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text('${app.tr('attendance')} ($_date)')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: DropdownButtonFormField<int>(
              initialValue: _classId,
              items: _classes.map((c) => DropdownMenuItem(value: c['id'] as int, child: Text(c['name'].toString()))).toList(),
              onChanged: (v) {
                if (v != null) {
                  setState(() => _classId = v);
                  _loadClassStudents(v);
                }
              },
            ),
          ),
          Expanded(
            child: ListView.builder(
              itemCount: _students.length,
              itemBuilder: (context, i) {
                final s = _students[i] as Map<String, dynamic>;
                final sid = s['id'] as int;
                return Card(
                  margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                  child: ListTile(
                    title: Text(s['full_name'].toString()),
                    subtitle: Text('#${s['student_code']}'),
                    trailing: DropdownButton<String>(
                      value: _statusByStudent[sid] ?? 'PRESENT',
                      items: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']
                          .map((st) => DropdownMenuItem(value: st, child: Text(st)))
                          .toList(),
                      onChanged: (v) => setState(() => _statusByStudent[sid] = v ?? 'PRESENT'),
                    ),
                  ),
                );
              },
            ),
          ),
          if (app.isPrivileged)
            Padding(
              padding: const EdgeInsets.all(16),
              child: SizedBox(
                width: double.infinity,
                height: 48,
                child: FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: AnjaliColors.primaryGreen),
                  onPressed: _save,
                  child: Text(app.tr('save')),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class GradesScreen extends StatefulWidget {
  final AppController app;
  const GradesScreen({super.key, required this.app});

  @override
  State<GradesScreen> createState() => _GradesScreenState();
}

class _GradesScreenState extends State<GradesScreen> {
  List<dynamic> _grades = [];
  @override
  void initState() {
    super.initState();
    widget.app.api.get('/grades').then((res) {
      if (mounted) setState(() => _grades = res['items'] as List? ?? []);
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.app.tr('grades'))),
      body: ListView.builder(
        padding: const EdgeInsets.all(12),
        itemCount: _grades.length,
        itemBuilder: (context, i) {
          final g = _grades[i] as Map<String, dynamic>;
          return Card(
            child: ListTile(
              title: Text(g['student_name'].toString()),
              subtitle: Text('${g['subject_name']} · ${g['semester']}'),
              trailing: Text(
                '${g['score']} (${g['grade_letter']})',
                style: const TextStyle(fontWeight: FontWeight.bold, color: AnjaliColors.primaryGreen),
              ),
            ),
          );
        },
      ),
    );
  }
}

class ClassTransferScreen extends StatefulWidget {
  final AppController app;
  const ClassTransferScreen({super.key, required this.app});

  @override
  State<ClassTransferScreen> createState() => _ClassTransferScreenState();
}

class _ClassTransferScreenState extends State<ClassTransferScreen> {
  List<dynamic> _students = [];
  List<dynamic> _classes = [];
  List<dynamic> _transfers = [];
  int? _studentId;
  int? _toClassId;
  final _reasonCtrl = TextEditingController();
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final stu = await widget.app.api.get('/students');
    final cls = await widget.app.api.get('/classes');
    final trs = widget.app.isPrivileged ? await widget.app.api.get('/class-transfers') : {'items': []};
    if (mounted) {
      setState(() {
        _students = stu['items'] as List? ?? [];
        _classes = cls['items'] as List? ?? [];
        _transfers = trs['items'] as List? ?? [];
        _studentId ??= _students.isNotEmpty ? _students.first['id'] as int : null;
        _toClassId ??= _classes.isNotEmpty ? _classes.first['id'] as int : null;
      });
    }
  }

  Future<void> _executeTransfer() async {
    setState(() => _error = null);
    try {
      await widget.app.api.post('/class-transfers', {
        'student_id': _studentId,
        'to_class_id': _toClassId,
        'effective_date': DateTime.now().toIso8601String().substring(0, 10),
        'reason': _reasonCtrl.text.trim(),
      });
      _reasonCtrl.clear();
      await _load();
    } catch (e) {
      setState(() => _error = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      appBar: AppBar(title: Text(app.tr('transfers'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null) Text(_error!, style: const TextStyle(color: Colors.red)),
          if (app.isPrivileged) ...[
            DropdownButtonFormField<int>(
              initialValue: _studentId,
              decoration: InputDecoration(labelText: app.tr('students')),
              items: _students.map((s) => DropdownMenuItem(value: s['id'] as int, child: Text('${s['full_name']} (${s['class_name'] ?? '-'})'))).toList(),
              onChanged: (v) => setState(() => _studentId = v),
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<int>(
              initialValue: _toClassId,
              decoration: InputDecoration(labelText: app.tr('classes')),
              items: _classes.map((c) => DropdownMenuItem(value: c['id'] as int, child: Text('${c['name']} (${c['enrolled_count']}/${c['capacity']})'))).toList(),
              onChanged: (v) => setState(() => _toClassId = v),
            ),
            const SizedBox(height: 10),
            TextField(controller: _reasonCtrl, decoration: const InputDecoration(labelText: 'Transfer Reason')),
            const SizedBox(height: 12),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: AnjaliColors.accentBlue),
              onPressed: _executeTransfer,
              child: Text(app.tr('submit')),
            ),
            const Divider(height: 32),
          ],
          ..._transfers.map(
            (t) => Card(
              child: ListTile(
                title: Text(t['student_name'].toString()),
                subtitle: Text('${t['from_class_name'] ?? 'Unassigned'} -> ${t['to_class_name']} · ${t['effective_date']}'),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
