import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'l10n/app_localizations.dart';
import 'screens/home_shell.dart';
import 'screens/splash_onboarding_auth.dart';
import 'theme/app_theme.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final controller = AppController();
  await controller.init();
  runApp(AnjaliHouseApp(controller: controller));
}

class AnjaliHouseApp extends StatelessWidget {
  final AppController controller;
  const AnjaliHouseApp({super.key, required this.controller});

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        return MaterialApp(
          title: 'Anjali House SIMS',
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light(),
          darkTheme: AppTheme.dark(),
          themeMode: controller.themeMode,
          locale: Locale(controller.lang),
          supportedLocales: const [Locale('en'), Locale('km')],
          localizationsDelegates: const [
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          home: _resolveHome(),
        );
      },
    );
  }

  Widget _resolveHome() {
    if (!controller.onboardingSeen) {
      return OnboardingScreen(app: controller);
    }
    if (controller.user == null) {
      return AuthScreen(app: controller);
    }
    return HomeShell(app: controller);
  }
}
