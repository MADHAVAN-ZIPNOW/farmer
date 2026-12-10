# FarmerApp (Flutter client)

The Flutter client of FarmerApp, a farming companion for farmers. One code base builds the Android app (APK), the iOS
app and the web app. It talks to the FarmerApp API in [`../backend`](../backend), which provides sign-in and weather
data.

## Develop

```sh
flutter pub get
flutter run -d chrome        # web; or choose an Android/iOS device
dart format --set-exit-if-changed .
flutter analyze --fatal-infos
flutter test
```

## Tests

`flutter test` runs everything in `test/`:

- `app_test.dart` – the app renders its localized title and welcome text.
- `home_screen_test.dart` – Material 3 theme, app bar and welcome text, screen-reader semantics, no layout overflow on a
  320x568 screen at 2x text scale, and that every key in `lib/l10n/app_en.arb` has a description and a generated getter.
- `lint_rules_test.dart` – the lint rules described below.

- `auth_screen_test.dart` – the log in / sign up screen: validation, all five sign-up fields, server errors, small screen.

State is managed with Provider (`lib/auth/auth_controller.dart`). The auth screen calls `POST /api/v1/auth/login` and
`/api/v1/auth/register` on `--dart-define=API_BASE_URL=...` (required, no default: the app refuses to start without it); `POST /api/v1/farm-records` (Bearer token) stores farm records. Add a widget test next to these for every screen you add.

## Run the demo build against the API

Start the API and seed it as described in [docs/demo-script.md](../docs/demo-script.md), then:

```sh
# Android emulator: 10.0.2.2 is the emulator's name for the computer running the API
flutter run -d <emulator-id> --dart-define=API_BASE_URL=http://10.0.2.2:3000

# Physical phone over USB: forward the port, then use localhost
adb reverse tcp:3000 tcp:3000
flutter run -d <phone-id> --dart-define=API_BASE_URL=http://localhost:3000
```

Plain HTTP is permitted only for `10.0.2.2` and `localhost` (`android/app/src/main/res/xml/network_security_config.xml`);
any other API address must be HTTPS. Change `3000` to the API's `PORT`.

## Build

```sh
flutter build apk            # Android
flutter build web            # web, output in build/web
```

Lint rules (strict casts and inference, `print()` is an error) are in `analysis_options.yaml`. All user-visible text lives in `lib/l10n/app_en.arb`; `test/lint_rules_test.dart` fails the build on literal strings in `Text()`, `title:`, `tooltip:` and similar. For the project
overview, backend setup, CI and security notes see the [root README](../README.md).
