import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException,Optional } from '@nestjs/common';
import {OperatorLobbyPort} from '../../operation/application/operator-lobby-port.js';
import {HeadResultCommandPort} from '../application/head-result-command-port.js';
import { randomUUID } from 'node:crypto';
import { LocalAuthService } from '../../identity/infrastructure/local-auth-service.js';
import {ApplicationError} from '../../../shared/errors/application-error.js';
import type { Transaction } from '../../../infrastructure/persistence/foundation-store.js';
import {
  parseOpenDisputeBody,
  type BracketView,
  type CheckInResult,
  type FinalizeCheckInResult,
  type MatchFormat,
  type MatchNode,
  type MatchParticipantInfo,
  type MatchState,
  type ParticipantSourceType,
  type TournamentFormat,
  type RoomDetails,
  type UpdateRoomCredentialsBody,
  type ResultSubmissionResponse,
  type FinalizeMatchResultResponse,
  type ResolveDisputeBody,
} from '../domain/tournament-match.types.js';

@Injectable()
export class TournamentMatchService {
  constructor(
    @Inject(LocalAuthService) private readonly auth: LocalAuthService,
    @Optional() @Inject(OperatorLobbyPort) private readonly operatorLobby?:OperatorLobbyPort,
    @Optional() @Inject(HeadResultCommandPort) private readonly reviewedResults?:HeadResultCommandPort,
  ) {}

  /**
   * Check-in cho thành viên giải đấu (Tournament-level check-in theo Spec 9.3)
   */
  async checkInMember(authorization: string | undefined, entryId: string): Promise<CheckInResult> {
    return this.auth.withSessionActor(authorization, async (tx, actor) => {
      // 1. Kiểm tra entry & instance
      const entryRes = await tx.query<{
        entry_id: string;
        instance_id: string;
        instance_status: string;
        entry_status: string;
        check_in_status: string;
        players_per_entry: number;
        participant_type: string;
      }>(
        `SELECT ce.id AS entry_id, ce.tournament_instance_id AS instance_id, ce.status AS entry_status,
                ce.check_in_status, ti.status AS instance_status, tt.players_per_entry, ce.participant_type
         FROM tournament.competition_entry ce
         JOIN tournament.tournament_instance ti ON ti.id = ce.tournament_instance_id
         JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
         JOIN tournament.tournament_template tt ON tt.id = ss.template_id
         WHERE ce.id = $1
         FOR UPDATE OF ce, ti`,
        [entryId],
      );

      const entry = entryRes.rows[0];
      if (!entry) throw new NotFoundException('Competition entry not found');

      const canonical=await tx.query<{canonical:boolean}>(`SELECT EXISTS(SELECT 1 FROM tournament.queue q JOIN tournament.registration_terms t ON t.queue_id=q.id WHERE q.instance_id=$1 AND t.policy_candidate_id IS NOT NULL) AS canonical`,[entry.instance_id]);
      if(canonical.rows[0]?.canonical===true)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');

      if (entry.instance_status !== 'ROSTER_LOCKED' && entry.instance_status !== 'CHECK_IN') {
        throw new BadRequestException(`Cannot check in when tournament is in ${entry.instance_status} state`);
      }

      // Tự động chuyển instance sang CHECK_IN nếu đang ở ROSTER_LOCKED
      if (entry.instance_status === 'ROSTER_LOCKED') {
        await tx.query(
          `UPDATE tournament.tournament_instance SET status = 'CHECK_IN' WHERE id = $1`,
          [entry.instance_id],
        );
      }

      // 2. Kiểm tra actor có nằm trong roster không
      const memberRes = await tx.query<{
        id: string;
        role: string;
        checked_in_at: Date | null;
      }>(
        `SELECT id, role, checked_in_at
         FROM tournament.tournament_roster_member
         WHERE competition_entry_id = $1 AND user_id = $2
         FOR UPDATE`,
        [entryId, actor],
      );

      const member = memberRes.rows[0];
      if (!member) {
        throw new ForbiddenException('You are not a roster member of this competition entry');
      }

      // 3. Cập nhật checked_in_at cho member
      const checkInTime = new Date();
      await tx.query(
        `UPDATE tournament.tournament_roster_member
         SET checked_in_at = clock_timestamp()
         WHERE id = $1`,
        [member.id],
      );

      // 4. Đếm số thành viên đã check-in
      const countRes = await tx.query<{ count: string }>(
        `SELECT count(*) AS count
         FROM tournament.tournament_roster_member
         WHERE competition_entry_id = $1 AND checked_in_at IS NOT NULL`,
        [entryId],
      );
      const checkedInCount = Number(countRes.rows[0]?.count ?? 0);
      const requiredCount = entry.players_per_entry || 1;

      // 5. Nếu đủ số thành viên tối thiểu (VD: 5/5 Liên Quân, 4/4 Free Fire hoặc 1/1 Solo) -> Đánh dấu CHECKED_IN
      let finalEntryStatus = entry.entry_status;
      let finalCheckInStatus = entry.check_in_status;
      const isFullyCheckedIn = checkedInCount >= requiredCount;

      if (isFullyCheckedIn && entry.check_in_status !== 'CHECKED_IN') {
        finalEntryStatus = 'CHECKED_IN';
        finalCheckInStatus = 'CHECKED_IN';
        await tx.query(
          `UPDATE tournament.competition_entry
           SET status = 'CHECKED_IN', check_in_status = 'CHECKED_IN', checked_in_at = clock_timestamp()
           WHERE id = $1`,
          [entryId],
        );
      }

      return {
        entryId,
        memberUserId: actor,
        memberCheckedInAt: checkInTime,
        entryStatus: finalEntryStatus,
        entryCheckInStatus: finalCheckInStatus as any,
        checkedInMembersCount: checkedInCount,
        requiredMembersCount: requiredCount,
        isEntryFullyCheckedIn: isFullyCheckedIn,
      };
    });
  }

  /**
   * Đóng Check-in Window, đánh dấu No-show và tự động khởi tạo Nhánh đấu (Bracket Generation)
   */
  async finalizeCheckInAndGenerateBracket(_instanceId:string,authorization?:string):Promise<FinalizeCheckInResult>{
    if(authorization!==undefined)return this.auth.withStaffActor(authorization,'TOURNAMENT_OPERATIONS',async()=>{throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');});
    throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
  }
  async getBracket(authorization: string | undefined, instanceId: string): Promise<BracketView> {
    return this.auth.withSessionActor(authorization, async (tx) => {
      // 1. Instance
      const inst = (
        await tx.query<{
          id: string;
          instance_no: number;
          status: string;
          format: string;
        }>(
          `SELECT ti.id, ti.instance_no, ti.status, tt.format
           FROM tournament.tournament_instance ti
           JOIN tournament.schedule_slot ss ON ss.id = ti.schedule_slot_id
           JOIN tournament.tournament_template tt ON tt.id = ss.template_id
           WHERE ti.id = $1`,
          [instanceId],
        )
      ).rows[0];

      if (!inst) throw new NotFoundException('Tournament instance not found');

      // 2. Matches & Participants
      const matchesRes = await tx.query<{
        match_id: string;
        match_no: number;
        round: number;
        round_name: string;
        format: MatchFormat;
        state: MatchState;
        next_match_id: string | null;
        next_match_slot: 'A' | 'B' | null;
        scheduled_at: Date | null;
        started_at: Date | null;
        completed_at: Date | null;
        participant_id: string;
        slot: string;
        entry_id: string | null;
        team_name: string | null;
        seed_number: number | null;
        source_type: ParticipantSourceType;
        source_match_id: string | null;
        score: number;
        result: any;
        placement: number | null;
      }>(
        `SELECT m.id AS match_id, m.match_no, m.round, m.round_name, m.format, m.state,
                m.next_match_id, m.next_match_slot, m.scheduled_at, m.started_at, m.completed_at,
                mp.id AS participant_id, mp.slot, mp.entry_id, ce.team_name, ce.seed_number,
                mp.source_type, mp.source_match_id, COALESCE(CASE WHEN mp.slot='A' THEN er.score_a WHEN mp.slot='B' THEN er.score_b END,mp.score) AS score,
                CASE WHEN er.status='FINAL' THEN CASE WHEN mp.entry_id=er.winner_entry_id THEN 'WIN' ELSE 'LOSS' END ELSE mp.result END AS result, mp.placement
         FROM tournament.match m
         LEFT JOIN tournament.match_participant mp ON mp.match_id = m.id
         LEFT JOIN tournament.competition_entry ce ON ce.id = mp.entry_id
         LEFT JOIN tournament.effective_match_result er ON er.match_id=m.id
         WHERE m.tournament_instance_id = $1
         ORDER BY m.round ASC, m.match_no ASC, mp.slot ASC`,
        [instanceId],
      );

      // Nhóm theo Match
      const matchMap = new Map<string, MatchNode>();
      for (const row of matchesRes.rows) {
        if (!matchMap.has(row.match_id)) {
          matchMap.set(row.match_id, {
            id: row.match_id,
            tournamentInstanceId: instanceId,
            matchNo: row.match_no,
            round: row.round,
            roundName: row.round_name,
            format: row.format,
            state: row.state,
            nextMatchId: row.next_match_id ?? undefined,
            nextMatchSlot: row.next_match_slot ?? undefined,
            scheduledAt: row.scheduled_at ?? undefined,
            startedAt: row.started_at ?? undefined,
            completedAt: row.completed_at ?? undefined,
            participants: [],
          });
        }

        if (row.participant_id) {
          matchMap.get(row.match_id)!.participants.push({
            id: row.participant_id,
            slot: row.slot,
            entryId: row.entry_id ?? undefined,
            teamName: row.team_name ?? undefined,
            seedNumber: row.seed_number ?? undefined,
            sourceType: row.source_type,
            sourceMatchId: row.source_match_id ?? undefined,
            score: row.score,
            result: row.result ?? undefined,
            placement: row.placement ?? undefined,
          });
        }
      }

      // Nhóm theo Round
      const roundMap = new Map<number, { round: number; roundName: string; matches: MatchNode[] }>();
      for (const node of matchMap.values()) {
        if (!roundMap.has(node.round)) {
          roundMap.set(node.round, {
            round: node.round,
            roundName: node.roundName,
            matches: [],
          });
        }
        roundMap.get(node.round)!.matches.push(node);
      }

      const rounds = Array.from(roundMap.values()).sort((a, b) => a.round - b.round);

      return {
        tournamentInstanceId: inst.id,
        instanceNo: inst.instance_no,
        instanceStatus: inst.status,
        format: inst.format as any,
        totalRounds: rounds.length,
        rounds,
      };
    });
  }

  /**
   * Tra cứu chi tiết một trận đấu
   */
  async getMatchDetail(authorization: string | undefined, matchId: string) {
    return this.auth.withSessionActor(authorization, async (tx) => {
      const matchRes = await tx.query<{
        id: string;
        tournament_instance_id: string;
        match_no: number;
        round: number;
        round_name: string;
        format: MatchFormat;
        state: MatchState;
        next_match_id: string | null;
        scheduled_at: Date | null;
        started_at: Date | null;
      }>(
        `SELECT id, tournament_instance_id, match_no, round, round_name, format, state, next_match_id, scheduled_at, started_at
         FROM tournament.match
         WHERE id = $1`,
        [matchId],
      );

      const match = matchRes.rows[0];
      if (!match) throw new NotFoundException('Match not found');

      const participants = await tx.query<{
        id: string;
        slot: string;
        entry_id: string | null;
        team_name: string | null;
        seed_number: number | null;
        source_type: ParticipantSourceType;
        score: number;
        result: any;
      }>(
        `SELECT mp.id, mp.slot, mp.entry_id, ce.team_name, ce.seed_number, mp.source_type,
         COALESCE(CASE WHEN mp.slot='A' THEN er.score_a WHEN mp.slot='B' THEN er.score_b END,mp.score) AS score,
         CASE WHEN er.status='FINAL' THEN CASE WHEN mp.entry_id=er.winner_entry_id THEN 'WIN' ELSE 'LOSS' END ELSE mp.result END AS result
         FROM tournament.match_participant mp
         LEFT JOIN tournament.competition_entry ce ON ce.id = mp.entry_id
         LEFT JOIN tournament.effective_match_result er ON er.match_id=mp.match_id
         WHERE mp.match_id = $1
         ORDER BY mp.slot ASC`,
        [matchId],
      );

      const checkIns = await tx.query<{
        user_id: string;
        entry_id: string;
        confirmed_at: Date;
      }>(
        `SELECT user_id, entry_id, confirmed_at
         FROM tournament.match_check_in
         WHERE match_id = $1`,
        [matchId],
      );

      return {
        ...match,
        participants: participants.rows,
        readyCheckIns: checkIns.rows,
      };
    });
  }

  /**
   * Match-level Ready check-in trong Match Room (Spec 9.3)
   */
  async readyMatch(authorization: string | undefined, matchId: string) {
    return this.auth.withSessionActor(authorization, async (tx, actor) => {
      // 1. Kiểm tra match & participants
      const match = (
        await tx.query<{ id: string; state: MatchState }>(
          `SELECT id, state FROM tournament.match WHERE id = $1 FOR UPDATE`,
          [matchId],
        )
      ).rows[0];

      if (!match) throw new NotFoundException('Match not found');
      if (match.state !== 'SCHEDULED' && match.state !== 'READY') {
        throw new BadRequestException(`Cannot ready match in ${match.state} state`);
      }

      // 2. Tìm xem actor thuộc entry nào trong trận này
      const memberEntry = (
        await tx.query<{ entry_id: string }>(
          `SELECT mp.entry_id
           FROM tournament.match_participant mp
           JOIN tournament.tournament_roster_member trm ON trm.competition_entry_id = mp.entry_id
           WHERE mp.match_id = $1 AND trm.user_id = $2`,
          [matchId, actor],
        )
      ).rows[0];

      if (!memberEntry || !memberEntry.entry_id) {
        throw new ForbiddenException('You are not a participant in this match');
      }

      // 3. Insert match check-in
      await tx.query(
        `INSERT INTO tournament.match_check_in (id, match_id, entry_id, user_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (match_id, user_id) DO NOTHING`,
        [randomUUID(), matchId, memberEntry.entry_id, actor],
      );

      // 4. Kiểm tra xem tất cả các đội trong match đã có người Ready chưa
      const readyTeams = await tx.query<{ entry_id: string }>(
        `SELECT DISTINCT entry_id FROM tournament.match_check_in WHERE match_id = $1`,
        [matchId],
      );

      const totalTeams = await tx.query<{ count: string }>(
        `SELECT count(*) AS count FROM tournament.match_participant WHERE match_id = $1 AND entry_id IS NOT NULL`,
        [matchId],
      );

      const allTeamsReady = (readyTeams.rowCount ?? 0) >= Number(totalTeams.rows[0]?.count ?? 2);
      let updatedState: MatchState = match.state;

      if (allTeamsReady) {
        updatedState = 'IN_PROGRESS';
        await tx.query(
          `UPDATE tournament.match SET state = 'IN_PROGRESS', started_at = clock_timestamp() WHERE id = $1`,
          [matchId],
        );
      } else if (match.state === 'SCHEDULED') {
        updatedState = 'READY';
        await tx.query(
          `UPDATE tournament.match SET state = 'READY' WHERE id = $1`,
          [matchId],
        );
      }

      return {
        matchId,
        userId: actor,
        entryId: memberEntry.entry_id,
        matchState: updatedState,
        allTeamsReady,
      };
    });
  }

  /**
   * Lấy thông tin phòng thi đấu (Match Room)
   */
  async getRoomDetails(authorization: string | undefined, matchId: string): Promise<RoomDetails> {
    return this.auth.withSessionActor(authorization, async (tx,actor) => {
      await this.auth.requireActiveActor(tx,actor);
      const row = (
        await tx.query<{
          match_id: string;
          tournament_instance_id: string;
          match_no: number;
          custom_room_id: string | null;
          custom_room_password: string | null;
          host_type: any;
          host_user_id: string | null;
          host_user_name: string | null;
        }>(
          `SELECT m.id AS match_id, m.tournament_instance_id, m.match_no,
                  m.custom_room_id, m.custom_room_password, m.host_type,
                  m.host_user_id
           FROM tournament.match m
           WHERE m.id = $1`,
          [matchId],
        )
      ).rows[0];

      if (!row) throw new NotFoundException('Match not found');
      if(row.host_user_id!==actor){
        const participant=(await tx.query(`SELECT 1 FROM tournament.match_participant p JOIN tournament.tournament_roster_member r ON r.competition_entry_id=p.entry_id WHERE p.match_id=$1 AND r.user_id=$2`,[matchId,actor])).rowCount;
        if(!participant&&!await this.operatorLobby?.allowedWithin(tx,actor,row.tournament_instance_id))throw new ForbiddenException();
      }

      return {
        matchId: row.match_id,
        tournamentInstanceId: row.tournament_instance_id,
        matchNo: row.match_no,
        customRoomId: row.custom_room_id ?? undefined,
        customRoomPassword: row.custom_room_password ?? undefined,
        hostType: row.host_type,
        hostUserId: row.host_user_id ?? undefined,
        hostUserName: row.host_user_id?(await this.auth.displayNameWithin(tx,row.host_user_id))??undefined:undefined,
      };
    });
  }

  /**
   * Cập nhật thông tin phòng đấu (Host hoặc Operator)
   */
  async updateRoomCredentials(
    authorization: string | undefined,
    matchId: string,
    body: UpdateRoomCredentialsBody,
  ) {
    return this.auth.withSessionActor(authorization, async (tx, actor) => {
      await this.auth.requireActiveActor(tx,actor);
      const match = (
        await tx.query<{ id: string; host_user_id: string | null;host_type:string;tournament_instance_id:string }>(
          `SELECT id, host_user_id,host_type,tournament_instance_id FROM tournament.match WHERE id = $1 FOR UPDATE`,
          [matchId],
        )
      ).rows[0];

      if (!match) throw new NotFoundException('Match not found');
      if(match.host_user_id!==actor&&!await this.operatorLobby?.allowedWithin(tx,actor,match.tournament_instance_id))throw new ForbiddenException();
      if(body.host_type&&body.host_type!==match.host_type)throw new ForbiddenException('Host reassignment requires a separate workflow');

      await tx.query(
        `UPDATE tournament.match
         SET custom_room_id = COALESCE($1, custom_room_id),
             custom_room_password = COALESCE($2, custom_room_password),
             updated_at = clock_timestamp()
         WHERE id = $3`,
        [body.custom_room_id ?? null, body.custom_room_password ?? null,matchId],
      );

      return {
        matchId,
        customRoomId: body.custom_room_id,
        hostType: body.host_type,
        updatedBy: actor,
      };
    });
  }

  /**
   * Gửi kết quả trận đấu (Dual Submission theo Spec 9.1: Matching -> PROVISIONAL, Mismatch -> DISPUTED)
   */
  async submitMatchResult(authorization:string|undefined,matchId:string,rawBody:unknown,key?:string,correlation?:string):Promise<ResultSubmissionResponse>{
    if(!this.reviewedResults)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    return this.reviewedResults.submit(authorization,matchId,rawBody,key,correlation);
  }

  /**
   * Mở khiếu nại trong Dispute Window (Spec 9.1 & 24.8)
   */
  async openDispute(authorization: string | undefined, matchId: string, rawBody: unknown) {
    return this.auth.withSessionActor(authorization, async (tx, actor) => {
      const body = parseOpenDisputeBody(rawBody);

      // 1. Kiểm tra Match & Dispute Window
      const match = (
        await tx.query<{ id: string; state: MatchState; dispute_closes_at: Date | null }>(
          `SELECT id, state, dispute_closes_at FROM tournament.match WHERE id = $1 FOR UPDATE`,
          [matchId],
        )
      ).rows[0];

      if (!match) throw new NotFoundException('Match not found');
      if (match.state !== 'PROVISIONAL') {
        throw new BadRequestException(`Can only dispute match when state is PROVISIONAL, current is ${match.state}`);
      }

      if (match.dispute_closes_at && match.dispute_closes_at.getTime() <= Date.now()) {
        throw new BadRequestException('Dispute window for this match has already closed');
      }

      // 2. Tìm entry của người khiếu nại
      const memberEntry = (
        await tx.query<{ entry_id: string }>(
          `SELECT mp.entry_id
           FROM tournament.match_participant mp
           JOIN tournament.tournament_roster_member trm ON trm.competition_entry_id = mp.entry_id
           WHERE mp.match_id = $1 AND trm.user_id = $2`,
          [matchId, actor],
        )
      ).rows[0];

      if (!memberEntry || !memberEntry.entry_id) {
        throw new ForbiddenException('You are not a participant in this match');
      }

      // 3. Tạo Dispute và chuyển state sang DISPUTED
      const disputeId = randomUUID();
      await tx.query(
        `INSERT INTO tournament.match_dispute (id, match_id, disputant_user_id, disputant_entry_id, reason, evidence_urls, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'OPEN')`,
        [disputeId, matchId, actor, memberEntry.entry_id, body.reason, JSON.stringify(body.evidence_urls ?? [])],
      );

      await tx.query(
        `UPDATE tournament.match SET state = 'DISPUTED', updated_at = clock_timestamp() WHERE id = $1`,
        [matchId],
      );

      return {
        disputeId,
        matchId,
        matchState: 'DISPUTED',
        disputantUserId: actor,
        reason: body.reason,
      };
    });
  }

  /**
   * Phán quyết khiếu nại bởi Operator / Admin
   */
  async resolveDispute(authorization:string|undefined,_matchId:string,_body:ResolveDisputeBody){
    return this.auth.withStaffActor(authorization,'TOURNAMENT_OPERATIONS',async()=>{throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');});
  }

  /**
   * Chốt kết quả FINAL và tự động thăng cấp nhánh đấu (Bracket Advancement - Spec 9.2 & VSL-07)
   */
  async finalizeMatchResult(matchId:string,authorization?:string,key?:string,correlation?:string):Promise<FinalizeMatchResultResponse>{
    if(!this.reviewedResults)throw new ApplicationError('CANONICAL_SOURCE_REQUIRED');
    return this.reviewedResults.finalize(matchId,authorization,key,correlation);
  }
}
