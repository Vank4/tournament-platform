import {walkoverAppealWindow,type WalkoverAppealClock} from './walkover-appeal-window.js';
export type FinalWalkoverFacts={instance_id:string;outcome_id:string;source_hash:string;status:'FINAL';format:'SINGLE_ELIMINATION';required_entries:2;played_match:false;blocking_appeal_count:0;dependent_match_count:0;appeal:WalkoverAppealClock;placements:Array<{entry_id:string;position:number}>};

/** No implicit played win, streak, champion metric or season-point grant. */
export function finalWalkoverEffects(f:FinalWalkoverFacts){
 if(!f.appeal||f.appeal.blocking_appeal_count!==f.blocking_appeal_count||!walkoverAppealWindow(f.appeal).ready)throw new RangeError('Original delivered decision and closed appeal window required');
 if(!f.instance_id||!f.outcome_id||!/^[a-f0-9]{64}$/.test(f.source_hash)||f.status!=='FINAL'||f.format!=='SINGLE_ELIMINATION'||f.required_entries!==2||f.played_match!==false||f.blocking_appeal_count!==0||f.dependent_match_count!==0||f.placements.length!==2||new Set(f.placements.map(p=>p.entry_id)).size!==2||f.placements.some(p=>!p.entry_id)||f.placements.map(p=>p.position).sort().join()!=='1,2')throw new RangeError('Final owner-validated two-entry walkover required');
 return {instance_id:f.instance_id,outcome_id:f.outcome_id,source_hash:f.source_hash,placements:[...f.placements].sort((a,b)=>a.position-b.position),match_results:[],played_wins:0,played_losses:0,streak_delta:0,reset_streak:false,season_points:0,bracket_action:'NO_DEPENDENT_MATCH' as const};
}
