import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/api_client.dart';

class AppStrings {
  static const Map<String, Map<String, String>> _values = {
    'en': {
      'appName': 'Anjali House',
      'appSubtitle': 'Student Information Management System',
      'motto': 'Education for Children\'s Future',
      'login': 'Login',
      'register': 'Register',
      'usernameOrEmail': 'Username or Email',
      'password': 'Password',
      'forgotPassword': 'Forgot password?',
      'totalStudents': 'Total Students',
      'totalTeachers': 'Teachers',
      'totalClasses': 'Classes',
      'absencesToday': 'Absences Today',
      'mainMenu': 'Main Menu',
      'students': 'Students',
      'news': 'News',
      'events': 'Events',
      'location': 'Location',
      'gallery': 'Gallery',
      'qa': 'Q&A',
      'contact': 'Contact',
      'aboutUs': 'About Us',
      'attendance': 'Attendance',
      'grades': 'Grades',
      'transfers': 'Class Transfer',
      'classes': 'Classes',
      'calendar': 'Calendar',
      'settings': 'Settings',
      'home': 'Home',
      'notifications': 'Notifications',
      'latestNews': 'Latest News',
      'upcomingEvents': 'Upcoming Events',
      'save': 'Save',
      'submit': 'Submit',
      'searchHint': 'Search name or student ID...',
      'language': 'Language',
      'darkMode': 'Dark Mode',
      'logout': 'Sign Out',
      'getStarted': 'Get Started',
      'skip': 'Skip',
      'next': 'Next',
      'firstRunClaim': 'Initialize Administrator Account',
      'directions': 'Get Directions',
    },
    'km': {
      'appName': 'អង្គការ អញ្ជលី ហៅស៍',
      'appSubtitle': 'ប្រព័ន្ធគ្រប់គ្រងព័ត៌មានសិស្ស',
      'motto': 'អប់រំ ដើម្បីអនាគតកុមារ',
      'login': 'ចូលប្រើប្រាស់',
      'register': 'ចុះឈ្មោះ',
      'usernameOrEmail': 'ឈ្មោះអ្នកប្រើប្រាស់ ឬ អ៊ីមែល',
      'password': 'ពាក្យសម្ងាត់',
      'forgotPassword': 'ភ្លេចពាក្យសម្ងាត់?',
      'totalStudents': 'សិស្សសរុប',
      'totalTeachers': 'គ្រូបង្រៀន',
      'totalClasses': 'ថ្នាក់រៀន',
      'absencesToday': 'អវត្តមានថ្ងៃនេះ',
      'mainMenu': 'ម៉ឺនុយមេ',
      'students': 'បញ្ជីសិស្ស',
      'news': 'ព័ត៌មាន',
      'events': 'ព្រឹត្តិការណ៍',
      'location': 'ទីតាំង',
      'gallery': 'វិចិត្រសាល',
      'qa': 'សំណួរ និង ចម្លើយ',
      'contact': 'ទំនាក់ទំនង',
      'aboutUs': 'អំពីយើង',
      'attendance': 'វត្តមាន',
      'grades': 'ពិន្ទុ',
      'transfers': 'ផ្លាស់ប្តូរថ្នាក់',
      'classes': 'ថ្នាក់រៀន',
      'calendar': 'ប្រតិទិន',
      'settings': 'ការកំណត់',
      'home': 'ទំព័រដើម',
      'notifications': 'ការជូនដំណឹង',
      'latestNews': 'ព័ត៌មានថ្មីៗ',
      'upcomingEvents': 'ព្រឹត្តិការណ៍ជិតមកដល់',
      'save': 'រក្សាទុក',
      'submit': 'ដាក់ស្នើ',
      'searchHint': 'ស្វែងរកឈ្មោះ ឬ លេខសម្គាល់...',
      'language': 'ភាសា',
      'darkMode': 'ផ្ទៃងងឹត',
      'logout': 'ចាកចេញ',
      'getStarted': 'ចាប់ផ្តើម',
      'skip': 'រំលង',
      'next': 'បន្ទាប់',
      'firstRunClaim': 'កំណត់ពាក្យសម្ងាត់អ្នកគ្រប់គ្រងដំបូង',
      'directions': 'បើកទិសដៅ',
    },
  };

  static String tr(String lang, String key) {
    return _values[lang]?[key] ?? _values['en']?[key] ?? key;
  }
}

class AppController extends ChangeNotifier {
  final ApiClient api = ApiClient();

  String _lang = 'en';
  ThemeMode _themeMode = ThemeMode.light;
  Map<String, dynamic>? _user;
  bool _needsAdminSetup = false;
  String _adminEmailHint = 'admin@anjalihouse.org';
  bool _onboardingSeen = false;

  String get lang => _lang;
  ThemeMode get themeMode => _themeMode;
  Map<String, dynamic>? get user => _user;
  bool get needsAdminSetup => _needsAdminSetup;
  String get adminEmailHint => _adminEmailHint;
  bool get onboardingSeen => _onboardingSeen;
  bool get isPrivileged {
    final role = _user?['role']?.toString() ?? '';
    return role == 'ADMIN' || role == 'STAFF';
  }

  String tr(String key) => AppStrings.tr(_lang, key);

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _lang = prefs.getString('anjali_lang') ?? 'en';
    _themeMode = (prefs.getString('anjali_theme') == 'dark') ? ThemeMode.dark : ThemeMode.light;
    _onboardingSeen = prefs.getBool('anjali_onboarding_seen') ?? false;
    await refreshBootstrap();
    notifyListeners();
  }

  Future<void> refreshBootstrap() async {
    try {
      final res = await api.get('/auth/bootstrap-status');
      _needsAdminSetup = res['needsAdminSetup'] == true;
      _adminEmailHint = (res['adminEmail'] ?? 'admin@anjalihouse.org').toString();
    } catch (_) {
      // ignore offline bootstrap check
    }
  }

  Future<void> toggleLang() async {
    _lang = _lang == 'en' ? 'km' : 'en';
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('anjali_lang', _lang);
    notifyListeners();
  }

  Future<void> toggleTheme() async {
    _themeMode = _themeMode == ThemeMode.light ? ThemeMode.dark : ThemeMode.light;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('anjali_theme', _themeMode == ThemeMode.dark ? 'dark' : 'light');
    notifyListeners();
  }

  Future<void> markOnboardingSeen() async {
    _onboardingSeen = true;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('anjali_onboarding_seen', true);
    notifyListeners();
  }

  Future<void> login(String identifier, String password) async {
    final res = await api.post('/auth/login', {'identifier': identifier, 'password': password});
    api.setToken(res['token']?.toString());
    _user = Map<String, dynamic>.from(res['user'] as Map);
    notifyListeners();
  }

  Future<void> claimAdmin(String password) async {
    final res = await api.post('/auth/setup-admin', {'password': password});
    api.setToken(res['token']?.toString());
    _user = Map<String, dynamic>.from(res['user'] as Map);
    _needsAdminSetup = false;
    notifyListeners();
  }

  Future<void> registerStudentAccount({
    required String fullName,
    String fullNameKm = '',
    required String username,
    required String email,
    String phone = '',
    required String password,
  }) async {
    final res = await api.post('/auth/register', {
      'full_name': fullName,
      'full_name_km': fullNameKm,
      'username': username,
      'email': email,
      'phone': phone,
      'password': password,
    });
    api.setToken(res['token']?.toString());
    _user = Map<String, dynamic>.from(res['user'] as Map);
    notifyListeners();
  }

  void logout() {
    api.setToken(null);
    _user = null;
    notifyListeners();
  }
}
