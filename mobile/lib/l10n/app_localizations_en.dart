// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'FarmerApp';

  @override
  String get welcomeMessage => 'Welcome to FarmerApp';

  @override
  String get addFarmRecord => 'Add farm record';

  @override
  String get signInTitle => 'Log in';

  @override
  String get signUpTitle => 'Sign up';

  @override
  String get switchToSignUp => 'New here? Sign up';

  @override
  String get switchToSignIn => 'Already have an account? Log in';

  @override
  String get emailLabel => 'Email';

  @override
  String get passwordLabel => 'Password';

  @override
  String get fullNameLabel => 'Full name';

  @override
  String get villageLabel => 'Village';

  @override
  String get regionLabel => 'Region';

  @override
  String get showPassword => 'Show password';

  @override
  String get hidePassword => 'Hide password';

  @override
  String get emailRequired => 'Enter your email address';

  @override
  String get emailInvalid => 'Enter a valid email address';

  @override
  String get passwordRequired => 'Enter your password';

  @override
  String get passwordTooShort => 'Use at least 8 characters';

  @override
  String get fieldRequired => 'This field is required';

  @override
  String get authInvalidCredentials => 'The email or password is not correct.';

  @override
  String get authEmailTaken => 'An account with this email already exists.';

  @override
  String get authNetwork =>
      'Could not reach the server. Check your connection and try again.';

  @override
  String get authServer =>
      'Something went wrong on our side. Please try again later.';

  @override
  String get signOut => 'Log out';

  @override
  String get save => 'Save';

  @override
  String get cancel => 'Cancel';

  @override
  String get farmRecordTitle => 'New farm record';

  @override
  String get cropTypeLabel => 'Crop type';

  @override
  String get cropWheat => 'Wheat';

  @override
  String get cropRice => 'Rice';

  @override
  String get cropMaize => 'Maize';

  @override
  String get cropSoybean => 'Soybean';

  @override
  String get cropPotato => 'Potato';

  @override
  String get cropTomato => 'Tomato';

  @override
  String get cropRequired => 'Choose a crop';

  @override
  String get productionQuantityLabel => 'Production quantity (kg)';

  @override
  String get landSizeLabel => 'Land size (hectares)';

  @override
  String get incomeLabel => 'Income';

  @override
  String get fertilizersLabel => 'Fertilizers used';

  @override
  String get fertilizersHelper =>
      'Optional. Name each fertilizer, for example urea or compost.';

  @override
  String get pestProblemLabel => 'Pest or disease problem';

  @override
  String get pestProblemHelper =>
      'Optional. Describe what you saw and which plants were affected.';

  @override
  String get numberRequired => 'Enter a number';

  @override
  String get numberNotNegative => 'Enter zero or more';

  @override
  String get numberPositive => 'Enter a number greater than zero';

  @override
  String get recordSaveFailed =>
      'The record could not be saved. Check your connection and try again.';
}
