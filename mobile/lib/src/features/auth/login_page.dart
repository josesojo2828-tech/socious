import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import 'auth_controller.dart';
import 'login_form.dart';

const Color _kLoginInk = Color(0xFF1B1436);
const Color _kLoginMuted = Color(0xFF6B7080);
const Color _kLoginBorder = Color(0xFFE2E5EE);
const Color _kLoginFieldFill = Color(0xFFF7F8FC);

/// Email + password. Top indigo area (web structural blue) and a white
/// rounded-top sheet with the bulb logo, "Bienvenido a Socius", the form,
/// placeholder recovery link and social placeholders.
class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  LoginFormErrors _errors = const LoginFormErrors();
  bool _obscure = true;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    final errors = validateLogin(email: _email.text, password: _password.text);
    setState(() => _errors = errors);
    if (!errors.isValid) return;

    await ref
        .read(authControllerProvider.notifier)
        .signIn(email: _email.text, password: _password.text);
  }

  void _comingSoon(String feature) {
    final messenger = ScaffoldMessenger.of(context);
    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          behavior: SnackBarBehavior.floating,
          content: Text('$feature estará disponible próximamente.'),
        ),
      );
  }

  InputDecoration _fieldDecoration({
    required String hint,
    required IconData icon,
    String? errorText,
    Widget? suffixIcon,
  }) {
    OutlineInputBorder border(Color color, [double width = 1]) =>
        OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: color, width: width),
        );

    return InputDecoration(
      hintText: hint,
      hintStyle: const TextStyle(
        color: Color(0xFFA0A5B1),
        fontSize: 13.5,
        fontWeight: FontWeight.w400,
      ),
      prefixIcon: Icon(icon, size: 20, color: const Color(0xFF8A8F9F)),
      prefixIconConstraints: const BoxConstraints(minWidth: 44, minHeight: 52),
      suffixIcon: suffixIcon,
      filled: true,
      fillColor: _kLoginFieldFill,
      contentPadding: const EdgeInsets.symmetric(vertical: 15, horizontal: 12),
      errorText: errorText,
      errorStyle: const TextStyle(fontSize: 11.5, height: 1.2),
      enabledBorder: border(_kLoginBorder),
      focusedBorder: border(AppTheme.indigo, 1.6),
      errorBorder: border(AppTheme.error.withValues(alpha: 0.65)),
      focusedErrorBorder: border(AppTheme.error, 1.6),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);

    return Scaffold(
      backgroundColor: AppTheme.indigo,
      body: Stack(
        fit: StackFit.expand,
        children: [
          // Web structural blue (#261A66) with a soft lifted indigo gradient.
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF33237F), AppTheme.indigo, Color(0xFF1B124A)],
                stops: [0, 0.55, 1],
              ),
            ),
          ),
          // Subtle decorative circles in the blue area.
          Positioned(
            top: -95,
            right: -75,
            child: Container(
              width: 270,
              height: 270,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: 0.055),
              ),
            ),
          ),
          Positioned(
            top: 55,
            left: -105,
            child: Container(
              width: 250,
              height: 250,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.08),
                  width: 1.3,
                ),
              ),
            ),
          ),
          Positioned(
            top: 118,
            right: 28,
            child: Container(
              width: 110,
              height: 110,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.07),
                  width: 1.1,
                ),
              ),
            ),
          ),
          Positioned(
            top: -130,
            left: -90,
            child: Container(
              width: 270,
              height: 270,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [
                    AppTheme.orange.withValues(alpha: 0.18),
                    AppTheme.orange.withValues(alpha: 0),
                  ],
                ),
              ),
            ),
          ),
          LayoutBuilder(
            builder: (context, constraints) {
              final headerHeight = (constraints.maxHeight * 0.24).clamp(
                96.0,
                210.0,
              );
              return SafeArea(
                bottom: false,
                child: Column(
                  children: [
                    SizedBox(height: headerHeight),
                    Expanded(
                      child: Container(
                        width: double.infinity,
                        clipBehavior: Clip.antiAlias,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: const BorderRadius.vertical(
                            top: Radius.circular(34),
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.18),
                              blurRadius: 30,
                              offset: const Offset(0, -6),
                            ),
                          ],
                        ),
                        child: SafeArea(
                          top: false,
                          child: SingleChildScrollView(
                            keyboardDismissBehavior:
                                ScrollViewKeyboardDismissBehavior.onDrag,
                            padding: const EdgeInsets.fromLTRB(24, 12, 24, 22),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Center(
                                  child: Container(
                                    width: 42,
                                    height: 4,
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFD9DCE7),
                                      borderRadius: BorderRadius.circular(99),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 14),
                                Center(
                                  child: Container(
                                    width: 78,
                                    height: 78,
                                    decoration: const BoxDecoration(
                                      color: Color(0xFFF1F0FA),
                                      shape: BoxShape.circle,
                                    ),
                                    alignment: Alignment.center,
                                    child: Image.asset(
                                      'assets/brand/socius_bombillo_indigo.png',
                                      height: 46,
                                      fit: BoxFit.contain,
                                      semanticLabel: 'Socius',
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 12),
                                const Text(
                                  'Bienvenido a Socius',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: _kLoginInk,
                                    fontSize: 24,
                                    fontWeight: FontWeight.w700,
                                    letterSpacing: -0.4,
                                    height: 1.1,
                                  ),
                                ),
                                const SizedBox(height: 5),
                                const Text(
                                  'Iniciá sesión para gestionar tu negocio.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: _kLoginMuted,
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w500,
                                    height: 1.35,
                                  ),
                                ),
                                const SizedBox(height: 20),
                                if (auth.error != null) ...[
                                  _ErrorBox(message: auth.error!),
                                  const SizedBox(height: 14),
                                ],
                                const Text(
                                  'Correo electrónico',
                                  style: TextStyle(
                                    color: Color(0xFF4E5360),
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                TextField(
                                  key: const Key('login-email'),
                                  controller: _email,
                                  keyboardType: TextInputType.emailAddress,
                                  autocorrect: false,
                                  textInputAction: TextInputAction.next,
                                  cursorColor: AppTheme.indigo,
                                  style: const TextStyle(
                                    color: _kLoginInk,
                                    fontSize: 14.5,
                                    fontWeight: FontWeight.w500,
                                  ),
                                  decoration: _fieldDecoration(
                                    hint: 'nombre@empresa.com',
                                    icon: Icons.mail_outline_rounded,
                                    errorText: _errors.email,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                Wrap(
                                  alignment: WrapAlignment.spaceBetween,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  spacing: 12,
                                  runSpacing: 2,
                                  children: [
                                    const Text(
                                      'Contraseña',
                                      style: TextStyle(
                                        color: Color(0xFF4E5360),
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                    TextButton(
                                      key: const Key('login-forgot'),
                                      onPressed: () =>
                                          _comingSoon('Recuperar contraseña'),
                                      style: TextButton.styleFrom(
                                        padding: EdgeInsets.zero,
                                        minimumSize: Size.zero,
                                        tapTargetSize:
                                            MaterialTapTargetSize.shrinkWrap,
                                        foregroundColor: AppTheme.indigo,
                                        textStyle: const TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                      child: const Text(
                                        '¿Olvidaste tu contraseña?',
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                TextField(
                                  key: const Key('login-password'),
                                  controller: _password,
                                  obscureText: _obscure,
                                  textInputAction: TextInputAction.done,
                                  onSubmitted: (_) => _submit(),
                                  cursorColor: AppTheme.indigo,
                                  style: const TextStyle(
                                    color: _kLoginInk,
                                    fontSize: 14.5,
                                    fontWeight: FontWeight.w500,
                                  ),
                                  decoration: _fieldDecoration(
                                    hint: '••••••••',
                                    icon: Icons.lock_outline_rounded,
                                    errorText: _errors.password,
                                    suffixIcon: IconButton(
                                      tooltip: _obscure ? 'Mostrar' : 'Ocultar',
                                      icon: Icon(
                                        _obscure
                                            ? Icons.visibility_outlined
                                            : Icons.visibility_off_outlined,
                                        size: 20,
                                        color: const Color(0xFF8A8F9F),
                                      ),
                                      onPressed: () =>
                                          setState(() => _obscure = !_obscure),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 18),
                                SizedBox(
                                  height: 52,
                                  child: FilledButton(
                                    key: const Key('login-submit'),
                                    onPressed: auth.submitting ? null : _submit,
                                    style: FilledButton.styleFrom(
                                      backgroundColor: AppTheme.orange,
                                      foregroundColor: AppTheme.ink,
                                      disabledBackgroundColor: AppTheme.orange
                                          .withValues(alpha: 0.55),
                                      disabledForegroundColor: AppTheme.ink
                                          .withValues(alpha: 0.7),
                                      elevation: 0,
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(14),
                                      ),
                                      textStyle: const TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    child: auth.submitting
                                        ? const Row(
                                            mainAxisAlignment:
                                                MainAxisAlignment.center,
                                            children: [
                                              SizedBox(
                                                width: 18,
                                                height: 18,
                                                child:
                                                    CircularProgressIndicator(
                                                      strokeWidth: 2,
                                                      color: AppTheme.ink,
                                                    ),
                                              ),
                                              SizedBox(width: 10),
                                              Text('Entrando…'),
                                            ],
                                          )
                                        : const Row(
                                            mainAxisAlignment:
                                                MainAxisAlignment.center,
                                            children: [
                                              Icon(
                                                Icons.login_rounded,
                                                size: 19,
                                              ),
                                              SizedBox(width: 8),
                                              Text('Entrar'),
                                            ],
                                          ),
                                  ),
                                ),
                                const SizedBox(height: 18),
                                const Row(
                                  children: [
                                    Expanded(
                                      child: Divider(
                                        height: 1,
                                        color: _kLoginBorder,
                                      ),
                                    ),
                                    Padding(
                                      padding: EdgeInsets.symmetric(
                                        horizontal: 12,
                                      ),
                                      child: Text(
                                        'o seguinos en',
                                        style: TextStyle(
                                          color: Color(0xFF9A9FAE),
                                          fontSize: 11,
                                          fontWeight: FontWeight.w600,
                                          letterSpacing: 0.4,
                                        ),
                                      ),
                                    ),
                                    Expanded(
                                      child: Divider(
                                        height: 1,
                                        color: _kLoginBorder,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 14),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    _SocialButton(
                                      label: 'WhatsApp',
                                      onTap: () => _comingSoon('WhatsApp'),
                                      child: const _WhatsAppGlyph(size: 28),
                                    ),
                                    const SizedBox(width: 22),
                                    _SocialButton(
                                      label: 'Instagram',
                                      onTap: () => _comingSoon('Instagram'),
                                      child: const _InstagramGlyph(size: 26),
                                    ),
                                    const SizedBox(width: 22),
                                    _SocialButton(
                                      label: 'Facebook',
                                      onTap: () => _comingSoon('Facebook'),
                                      child: const Icon(
                                        Icons.facebook_rounded,
                                        color: Color(0xFF1877F2),
                                        size: 30,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                const Text(
                                  'Socius · Gestión comercial',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: Color(0xFFA8ADBA),
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w500,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _SocialButton extends StatelessWidget {
  const _SocialButton({
    required this.label,
    required this.onTap,
    required this.child,
  });

  final String label;
  final VoidCallback onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Material(
          color: _kLoginFieldFill,
          borderRadius: BorderRadius.circular(16),
          child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(16),
            child: Container(
              width: 56,
              height: 56,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: _kLoginBorder),
              ),
              child: child,
            ),
          ),
        ),
        const SizedBox(height: 6),
        Text(
          label,
          style: const TextStyle(
            color: _kLoginMuted,
            fontSize: 11,
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    );
  }
}

class _WhatsAppGlyph extends StatelessWidget {
  const _WhatsAppGlyph({required this.size});

  final double size;

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size.square(size),
      painter: _WhatsAppGlyphPainter(),
    );
  }
}

class _WhatsAppGlyphPainter extends CustomPainter {
  const _WhatsAppGlyphPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / 28;
    canvas.save();
    canvas.scale(scale);

    const green = Color(0xFF25D366);
    final bubble = Path()
      ..addOval(Rect.fromCircle(center: const Offset(14, 13.5), radius: 10.4))
      ..moveTo(5.2, 22.6)
      ..lineTo(8.0, 15.6)
      ..lineTo(12.3, 19.8)
      ..close();
    canvas.drawPath(bubble, Paint()..color = green);

    final handset = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.75
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final receiver = Path()
      ..moveTo(10.4, 10.0)
      ..cubicTo(11.0, 9.3, 12.1, 9.7, 12.4, 10.5)
      ..lineTo(13.0, 12.0)
      ..cubicTo(13.2, 12.5, 13.0, 13.0, 12.6, 13.4)
      ..lineTo(12.1, 13.9)
      ..cubicTo(13.0, 15.1, 14.2, 16.2, 15.5, 17.0)
      ..lineTo(16.0, 16.4)
      ..cubicTo(16.4, 16.0, 16.9, 15.9, 17.4, 16.1)
      ..lineTo(18.9, 16.9)
      ..cubicTo(19.7, 17.2, 19.9, 18.2, 19.1, 18.7)
      ..cubicTo(16.7, 20.0, 12.9, 18.4, 10.9, 15.2)
      ..cubicTo(10.1, 13.8, 9.8, 12.0, 10.4, 10.0);
    canvas.drawPath(receiver, handset);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _WhatsAppGlyphPainter oldDelegate) => false;
}

class _InstagramGlyph extends StatelessWidget {
  const _InstagramGlyph({required this.size});

  final double size;

  @override
  Widget build(BuildContext context) {
    return ShaderMask(
      blendMode: BlendMode.srcIn,
      shaderCallback: (bounds) => const LinearGradient(
        begin: Alignment.bottomLeft,
        end: Alignment.topRight,
        colors: [
          Color(0xFFFEDA75),
          Color(0xFFFA7E1E),
          Color(0xFFD62976),
          Color(0xFF962FBF),
          Color(0xFF4F5BD5),
        ],
      ).createShader(bounds),
      child: CustomPaint(
        size: Size.square(size),
        painter: const _InstagramGlyphPainter(),
      ),
    );
  }
}

class _InstagramGlyphPainter extends CustomPainter {
  const _InstagramGlyphPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / 26;
    canvas.save();
    canvas.scale(scale);

    final stroke = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2
      ..strokeCap = StrokeCap.round;
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(3.5, 3.5, 19, 19),
        const Radius.circular(6),
      ),
      stroke,
    );
    canvas.drawCircle(const Offset(13, 13), 4.5, stroke);
    canvas.drawCircle(
      const Offset(18.7, 7.3),
      1.25,
      Paint()..color = Colors.white,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _InstagramGlyphPainter oldDelegate) => false;
}

class _ErrorBox extends StatelessWidget {
  const _ErrorBox({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFDECEC),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFF7C9C9)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.error_outline_rounded,
            color: Color(0xFFB42318),
            size: 20,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(
                color: Color(0xFFB42318),
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                height: 1.3,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
