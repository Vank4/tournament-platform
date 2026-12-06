import {Injectable} from '@nestjs/common';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import type {FinalResultSource} from '../../tournament/application/final-result-source-port.js';
@Injectable()
export class CanonicalResultStatisticsPort {
 async recordWithin(tx:Transaction,s:FinalResultSource,hash:string){if(s.correction_id){const n=(await tx.query<{n:number}>(`SELECT count(*)::int n FROM engagement.result_correction_fact WHERE correction_id=$1 AND source_hash=$2`,[s.correction_id,hash])).rows[0]!.n;if(n!==s.entries.reduce((a,e)=>a+e.users.length,0))throw new Error('Incomplete correction effects');return;}
 for(const e of s.entries)for(const user of e.users)await tx.query(`INSERT INTO engagement.canonical_result_fact(match_id,user_id,entry_id,game_id,mode_id,source_hash,kind,played,wins,losses,br_sessions,first_places,placement,occurred_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT(match_id,user_id) DO NOTHING`,[s.match_id,user,e.entry_id,s.game_id,s.mode_id,hash,s.kind,s.kind==='PLAYED'?1:0,e.outcome==='WIN'?1:0,e.outcome==='LOSS'?1:0,s.kind==='BR'?1:0,s.kind==='BR'&&e.position===1?1:0,e.position,s.occurred_at]);
  const row=(await tx.query<{n:number;matching:number}>(`SELECT count(*)::int AS n,count(*) FILTER(WHERE source_hash=$2)::int AS matching FROM engagement.canonical_result_fact WHERE match_id=$1`,[s.match_id,hash])).rows[0]!;
  if(row.n!==s.entries.reduce((n,e)=>n+e.users.length,0)||row.matching!==row.n)throw new Error('Canonical statistic receipt mismatch');
 }
 async correctionWithin(tx:Transaction,s:FinalResultSource,hash:string,priorHash:string){
  if(!s.correction_id||!s.correction_revision||s.kind!=='PLAYED')throw new Error('Reviewed played correction required');
  for(const e of s.entries)for(const user of e.users){const old=(await tx.query<{wins:number;losses:number}>('SELECT wins,losses FROM engagement.effective_canonical_result_fact WHERE match_id=$1 AND user_id=$2',[s.match_id,user])).rows[0];if(!old)throw new Error('Original statistic required');const wins=e.outcome==='WIN'?1:0,losses=1-wins;
   await tx.query(`INSERT INTO engagement.result_correction_fact(correction_id,match_id,user_id,revision,source_hash,prior_source_hash,wins,losses,win_delta,loss_delta) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[s.correction_id,s.match_id,user,s.correction_revision,hash,priorHash,wins,losses,wins-old.wins,losses-old.losses]);
  }
 }
 async ownWithin(tx:Transaction,user:string){return (await tx.query(`WITH all_facts AS (SELECT * FROM engagement.effective_canonical_result_fact WHERE user_id=$1),
 runs AS (SELECT *,row_number() OVER(PARTITION BY game_id,mode_id ORDER BY occurred_at,match_id)-row_number() OVER(PARTITION BY game_id,mode_id,wins ORDER BY occurred_at,match_id) AS run FROM all_facts WHERE kind='PLAYED'),
 streaks AS (SELECT game_id,mode_id,run,count(*)::int AS length,max(occurred_at) AS last_at FROM runs WHERE wins=1 GROUP BY game_id,mode_id,run)
 SELECT a.game_id,a.mode_id,sum(a.played)::text AS played_matches,sum(a.wins)::text AS wins,sum(a.losses)::text AS losses,sum(a.br_sessions)::text AS br_sessions,sum(a.first_places)::text AS first_places,avg(a.placement)::float8 AS average_br_placement,
 COALESCE((SELECT max(length) FROM streaks s WHERE s.game_id=a.game_id AND s.mode_id=a.mode_id),0) AS max_win_streak,
 COALESCE((SELECT count(*)::int FROM runs r WHERE r.game_id=a.game_id AND r.mode_id=a.mode_id AND r.wins=1 AND r.run=(SELECT x.run FROM runs x WHERE x.game_id=a.game_id AND x.mode_id=a.mode_id ORDER BY x.occurred_at DESC,x.match_id DESC LIMIT 1) AND (SELECT x.wins FROM runs x WHERE x.game_id=a.game_id AND x.mode_id=a.mode_id ORDER BY x.occurred_at DESC,x.match_id DESC LIMIT 1)=1),0) AS current_win_streak
 FROM all_facts a GROUP BY a.game_id,a.mode_id ORDER BY a.game_id,a.mode_id`,[user])).rows;}
}
