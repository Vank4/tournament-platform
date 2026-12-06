export type ParticipationScope={kind:'PLATFORM'|'GAME'|'TOURNAMENT'|'NON_PARTICIPATION';gameId?:string;tournamentInstanceId?:string};
export type ParticipationContext={game_id?:string;instance_id?:string;registered_at?:Date};
export type ActiveSanction={id:string;sanction_type:string;participation_scope:string|null;participation_game_id:string|null;participation_instance_id:string|null;appeal_deadline:Date};
export function sanctionParticipationDecision(s:ActiveSanction,context:ParticipationContext):'BLOCK'|'ALLOW'|'UNKNOWN'{
 if(['WARNING','OPERATOR_SUSPENSION'].includes(s.sanction_type))return 'ALLOW';
 if(['ACCOUNT_TEMP_SUSPENSION','ACCOUNT_PERMANENT_BAN'].includes(s.sanction_type))return 'BLOCK';
 if(s.participation_scope==='NON_PARTICIPATION')return 'ALLOW';
 if(s.participation_scope==='PLATFORM'||!s.participation_scope&&s.sanction_type==='TOURNAMENT_SUSPENSION')return 'BLOCK';
 if(s.participation_scope==='GAME')return !context.game_id?'UNKNOWN':s.participation_game_id===context.game_id?'BLOCK':'ALLOW';
 if(s.participation_scope==='TOURNAMENT')return !context.instance_id?'UNKNOWN':s.participation_instance_id===context.instance_id?'BLOCK':'ALLOW';
 return 'UNKNOWN';
}
