/// Model representing the authenticated player's identity profile
class PlayerProfileModel {
  final String id;
  final String email;
  final String username;
  final bool emailVerified;
  final String accountStatus;

  const PlayerProfileModel({
    required this.id,
    required this.email,
    required this.username,
    required this.emailVerified,
    required this.accountStatus,
  });

  factory PlayerProfileModel.fromJson(Map<String, dynamic> json) {
    return PlayerProfileModel(
      id: json['id'] as String? ?? '',
      email: json['email'] as String? ?? '',
      username: json['username'] as String? ?? 'Esports Player',
      emailVerified: json['email_verified'] == true,
      accountStatus: json['account_status'] as String? ?? 'ACTIVE',
    );
  }
}
