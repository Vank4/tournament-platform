import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'app_scaffold.dart';
import '../../features/tournament/presentation/tournament_discovery_screen.dart';
import '../../features/tournament/presentation/tournament_detail_screen.dart';
import '../../features/team/presentation/team_selection_screen.dart';
import '../../features/team/presentation/tournament_team_room_screen.dart';
import '../../features/match_room/presentation/match_room_screen.dart';
import '../../features/season/presentation/season_hub_screen.dart';
import '../../features/season/presentation/season_reward_detail_screen.dart';
import '../../features/events/presentation/event_hub_screen.dart';
import '../../features/leaderboard/presentation/leaderboard_detail_screen.dart';
import '../../features/leaderboard/presentation/hall_of_fame_screen.dart';
import '../../features/wallet/presentation/wallet_screen.dart';
import '../../features/game_account/presentation/game_account_screen.dart';
import '../../features/profile/presentation/profile_screen.dart';
import '../../features/profile/presentation/prestige_collection_screen.dart';
import '../../features/community/presentation/community_teams_screen.dart';
import '../../features/community/presentation/community_team_detail_screen.dart';
import '../../features/community/presentation/recruitment_board_screen.dart';
import '../../features/community/domain/community_model.dart';
import '../../features/profile/presentation/profile_privacy_screen.dart';
import '../../features/operator/presentation/rate_operator_screen.dart';

final GlobalKey<NavigatorState> _rootNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'root');

final GoRouter appRouter = GoRouter(
  navigatorKey: _rootNavigatorKey,
  initialLocation: '/tournaments',
  routes: [
    GoRoute(
      path: '/community',
      name: 'community_teams',
      builder: (context, state) => const CommunityTeamsScreen(),
      routes: [
        GoRoute(
          path: 'recruitment',
          name: 'recruitment_board',
          builder: (context, state) => const RecruitmentBoardScreen(),
        ),
        GoRoute(
          path: ':teamId',
          name: 'community_team_detail',
          builder: (context, state) {
            final teamId = state.pathParameters['teamId'] ?? 'team-c1';
            final team = (state.extra is CommunityTeam)
                ? state.extra as CommunityTeam
                : sampleCommunityTeams.firstWhere(
                    (t) => t.id == teamId,
                    orElse: () => sampleCommunityTeams.first,
                  );
            return CommunityTeamDetailScreen(initialTeam: team);
          },
        ),
      ],
    ),
    GoRoute(
      path: '/operator/rate/:tournamentId',
      name: 'rate_operator',
      builder: (context, state) {
        final id = state.pathParameters['tournamentId'] ?? 't-01';
        return RateOperatorScreen(tournamentId: id);
      },
    ),
    StatefulShellRoute.indexedStack(
      builder: (context, state, navigationShell) {
        return AppScaffold(navigationShell: navigationShell);
      },
      branches: [
        // Tab 1: Khám phá giải đấu & Chi tiết giải, Đội hình
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: '/tournaments',
              name: 'tournaments',
              builder: (context, state) => const TournamentDiscoveryScreen(),
              routes: [
                GoRoute(
                  path: ':id',
                  name: 'tournament_detail',
                  builder: (context, state) {
                    final id = state.pathParameters['id'] ?? 't-01';
                    return TournamentDetailScreen(tournamentId: id);
                  },
                  routes: [
                    GoRoute(
                      path: 'teams',
                      name: 'team_selection',
                      builder: (context, state) {
                        final id = state.pathParameters['id'] ?? 't-01';
                        return TeamSelectionScreen(tournamentId: id);
                      },
                      routes: [
                        GoRoute(
                          path: ':teamId',
                          name: 'team_room',
                          builder: (context, state) {
                            final id = state.pathParameters['id'] ?? 't-01';
                            final teamId = state.pathParameters['teamId'] ?? 'team-01';
                            return TournamentTeamRoomScreen(
                              tournamentId: id,
                              teamId: teamId,
                            );
                          },
                        ),
                      ],
                    ),
                  ],
                ),
              ],
            ),
          ],
        ),

        // Tab 2: Mùa giải & Bảng xếp hạng danh vọng
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: '/season',
              name: 'season',
              builder: (context, state) => const SeasonHubScreen(),
              routes: [
                GoRoute(
                  path: 'events',
                  name: 'season_events',
                  builder: (context, state) => const EventHubScreen(),
                ),
                GoRoute(
                  path: 'leaderboards',
                  name: 'season_leaderboards',
                  builder: (context, state) => const LeaderboardDetailScreen(),
                ),
                GoRoute(
                  path: 'hall-of-fame',
                  name: 'season_hall_of_fame',
                  builder: (context, state) => const HallOfFameScreen(),
                ),
                GoRoute(
                  path: 'rewards',
                  name: 'season_rewards',
                  builder: (context, state) => const SeasonRewardDetailScreen(),
                ),
              ],
            ),
          ],
        ),

        // Tab 3: Phòng thi đấu & Trận đấu
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: '/matches',
              name: 'matches',
              builder: (context, state) => const MatchRoomScreen(matchId: 'm-01'),
              routes: [
                GoRoute(
                  path: ':id',
                  name: 'match_room',
                  builder: (context, state) {
                    final matchId = state.pathParameters['id'] ?? 'm-01';
                    return MatchRoomScreen(matchId: matchId);
                  },
                ),
              ],
            ),
          ],
        ),

        // Tab 4: Ví V & Sổ cái
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: '/wallet',
              name: 'wallet',
              builder: (context, state) => const WalletScreen(),
            ),
          ],
        ),

        // Tab 5: Hồ sơ người dùng & Game Account
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: '/profile',
              name: 'profile',
              builder: (context, state) => const ProfileScreen(),
              routes: [
                GoRoute(
                  path: 'game-account',
                  name: 'game_account',
                  builder: (context, state) => const GameAccountScreen(),
                ),
                GoRoute(
                  path: 'prestige',
                  name: 'profile_prestige',
                  builder: (context, state) => const PrestigeCollectionScreen(),
                ),
                GoRoute(
                  path: 'privacy',
                  name: 'profile_privacy',
                  builder: (context, state) => const ProfilePrivacyScreen(),
                ),
              ],
            ),
          ],
        ),
      ],
    ),
  ],
);
