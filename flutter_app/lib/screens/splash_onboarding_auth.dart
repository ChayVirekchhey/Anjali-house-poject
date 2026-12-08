import 'package:flutter/material.dart';
import '../l10n/app_localizations.dart';
import '../theme/app_theme.dart';

class OnboardingScreen extends StatefulWidget {
  final AppController app;
  const OnboardingScreen({super.key, required this.app});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _pageController = PageController();
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final slides = [
      (
        widget.app.lang == 'km' ? 'គ្រប់គ្រងព័ត៌មានសិស្សឌីជីថល' : 'Digital Student Records',
        widget.app.lang == 'km'
            ? 'តាមដានការចុះឈ្មោះ វត្តមាន ពិន្ទុ និងការផ្លាស់ប្តូរថ្នាក់នៅកន្លែងតែមួយ។'
            : 'Manage student profiles, daily attendance, grades, and atomic class transfers in one place.',
        Icons.school_rounded,
      ),
      (
        widget.app.lang == 'km' ? 'ប្រតិទិន និង ការជូនដំណឹងរួម' : 'Shared Campus Calendar',
        widget.app.lang == 'km'
            ? 'ទទួលដំណឹងអំពីព្រឹត្តិការណ៍ សិក្ខាសាលា និងថ្ងៃឈប់សម្រាកជាមួយការរំលឹក។'
            : 'Follow exams, art workshops, parent meetings, and community outreach events.',
        Icons.calendar_month_rounded,
      ),
      (
        widget.app.lang == 'km' ? 'ភ្ជាប់ទំនាក់ទំនងសហគមន៍' : 'Community & Bilingual Support',
        widget.app.lang == 'km'
            ? 'គាំទ្រភាសាខ្មែរ និងអង់គ្លេសពេញលេញជាមួយព័ត៌មានថ្មីៗ និងវិចិត្រសាល។'
            : 'Full Khmer & English support with campus news, photo gallery, Q&A, and Siem Reap map.',
        Icons.public_rounded,
      ),
    ];

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Image.asset('assets/images/anjali_logo.webp', height: 36),
                  TextButton(
                    onPressed: widget.app.markOnboardingSeen,
                    child: Text(widget.app.tr('skip')),
                  ),
                ],
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _pageController,
                onPageChanged: (v) => setState(() => _index = v),
                itemCount: slides.length,
                itemBuilder: (context, i) {
                  final s = slides[i];
                  return Padding(
                    padding: const EdgeInsets.all(28),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Container(
                          width: 112,
                          height: 112,
                          decoration: BoxDecoration(
                            color: AnjaliColors.softMint,
                            borderRadius: BorderRadius.circular(28),
                          ),
                          child: Icon(s.$3, size: 56, color: AnjaliColors.primaryGreen),
                        ),
                        const SizedBox(height: 28),
                        Text(
                          s.$1,
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                        ),
                        const SizedBox(height: 12),
                        Text(
                          s.$2,
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 14, color: Colors.grey.shade600, height: 1.5),
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(24),
              child: SizedBox(
                width: double.infinity,
                height: 48,
                child: FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: AnjaliColors.accentBlue),
                  onPressed: () {
                    if (_index < slides.length - 1) {
                      _pageController.nextPage(duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
                    } else {
                      widget.app.markOnboardingSeen();
                    }
                  },
                  child: Text(_index < slides.length - 1 ? widget.app.tr('next') : widget.app.tr('getStarted')),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class AuthScreen extends StatefulWidget {
  final AppController app;
  const AuthScreen({super.key, required this.app});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  String _mode = 'login'; // login | register | forgot
  final _idCtrl = TextEditingController(text: 'admin@anjalihouse.org');
  final _passCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _usernameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _resetCodeCtrl = TextEditingController();
  bool _obscure = true;
  bool _busy = false;
  bool _resetRequested = false;
  String? _error;
  String? _info;

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      if (widget.app.needsAdminSetup && _mode == 'login') {
        if (_passCtrl.text.length < 6 || _passCtrl.text != _confirmCtrl.text) {
          throw Exception('Passwords must match and be at least 6 characters.');
        }
        await widget.app.claimAdmin(_passCtrl.text);
      } else if (_mode == 'login') {
        await widget.app.login(_idCtrl.text.trim(), _passCtrl.text);
      } else if (_mode == 'register') {
        await widget.app.registerStudentAccount(
          fullName: _nameCtrl.text.trim(),
          username: _usernameCtrl.text.trim(),
          email: _emailCtrl.text.trim(),
          phone: _phoneCtrl.text.trim(),
          password: _passCtrl.text,
        );
      } else if (_mode == 'forgot') {
        if (!_resetRequested) {
          final res = await widget.app.api.post('/auth/forgot-password', {'email': _emailCtrl.text.trim()});
          setState(() {
            _resetRequested = true;
            _info = res['message']?.toString();
          });
        } else {
          await widget.app.api.post('/auth/reset-password', {
            'email': _emailCtrl.text.trim(),
            'code': _resetCodeCtrl.text.trim(),
            'newPassword': _passCtrl.text,
          });
          setState(() {
            _mode = 'login';
            _resetRequested = false;
            _info = 'Password updated successfully.';
          });
        }
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = widget.app;
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  OutlinedButton(
                    onPressed: app.toggleLang,
                    child: Text(app.lang == 'en' ? 'ខ្មែរ' : 'EN'),
                  ),
                  const SizedBox(width: 8),
                  IconButton(
                    onPressed: app.toggleTheme,
                    icon: Icon(app.themeMode == ThemeMode.light ? Icons.dark_mode : Icons.light_mode),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Center(child: Image.asset('assets/images/anjali_logo.webp', height: 84)),
              const SizedBox(height: 12),
              Text(
                app.tr('appName'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: AnjaliColors.primaryGreen),
              ),
              Text(
                app.tr('appSubtitle'),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 13),
              ),
              const SizedBox(height: 4),
              Text(
                '“${app.tr('motto')}”',
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12, color: AnjaliColors.accentBlue, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 24),
              if (_error != null)
                Container(
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(color: Colors.red.shade50, borderRadius: BorderRadius.circular(12)),
                  child: Text(_error!, style: TextStyle(color: Colors.red.shade800, fontSize: 12)),
                ),
              if (_info != null)
                Container(
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(color: AnjaliColors.softMint, borderRadius: BorderRadius.circular(12)),
                  child: Text(_info!, style: const TextStyle(color: AnjaliColors.deepGreen, fontSize: 12)),
                ),
              if (app.needsAdminSetup && _mode == 'login') ...[
                Text(app.tr('firstRunClaim'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                const SizedBox(height: 12),
                TextField(
                  controller: TextEditingController(text: app.adminEmailHint),
                  readOnly: true,
                  decoration: const InputDecoration(labelText: 'Administrator Email'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _passCtrl,
                  obscureText: _obscure,
                  decoration: InputDecoration(
                    labelText: app.tr('password'),
                    suffixIcon: IconButton(
                      icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
                      onPressed: () => setState(() => _obscure = !_obscure),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _confirmCtrl,
                  obscureText: _obscure,
                  decoration: const InputDecoration(labelText: 'Confirm Password'),
                ),
              ] else if (_mode == 'login') ...[
                TextField(
                  controller: _idCtrl,
                  decoration: InputDecoration(labelText: app.tr('usernameOrEmail')),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _passCtrl,
                  obscureText: _obscure,
                  decoration: InputDecoration(
                    labelText: app.tr('password'),
                    suffixIcon: IconButton(
                      icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
                      onPressed: () => setState(() => _obscure = !_obscure),
                    ),
                  ),
                ),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () => setState(() => _mode = 'forgot'),
                    child: Text(app.tr('forgotPassword')),
                  ),
                ),
              ] else if (_mode == 'register') ...[
                TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Full Name')),
                const SizedBox(height: 10),
                TextField(controller: _usernameCtrl, decoration: const InputDecoration(labelText: 'Username')),
                const SizedBox(height: 10),
                TextField(controller: _emailCtrl, decoration: const InputDecoration(labelText: 'Email')),
                const SizedBox(height: 10),
                TextField(controller: _phoneCtrl, decoration: const InputDecoration(labelText: 'Phone')),
                const SizedBox(height: 10),
                TextField(
                  controller: _passCtrl,
                  obscureText: true,
                  decoration: InputDecoration(labelText: app.tr('password')),
                ),
              ] else ...[
                TextField(controller: _emailCtrl, decoration: const InputDecoration(labelText: 'Email')),
                if (_resetRequested) ...[
                  const SizedBox(height: 10),
                  TextField(controller: _resetCodeCtrl, decoration: const InputDecoration(labelText: 'Verification Code')),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _passCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'New Password'),
                  ),
                ],
              ],
              const SizedBox(height: 16),
              SizedBox(
                height: 48,
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: _mode == 'register' ? AnjaliColors.primaryGreen : AnjaliColors.accentBlue,
                  ),
                  onPressed: _busy ? null : _submit,
                  child: Text(_busy ? '...' : (_mode == 'register' ? app.tr('register') : app.tr('login'))),
                ),
              ),
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: () => setState(() {
                  _error = null;
                  _mode = _mode == 'login' ? 'register' : 'login';
                }),
                child: Text(_mode == 'login' ? app.tr('register') : app.tr('login')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
