import assert from 'node:assert/strict';
import test from 'node:test';
import {TournamentWindowService} from '../src/modules/tournament/infrastructure/tournament-window.service.js';
test('Public discovery preserves int64 V, original dates/format, and refuses silent truncation',async()=>{
 const at=new Date('2026-10-30T01:00:00Z'),row={id:'instance',instance_no:1,status:'OPEN',title:'Configured',game:'Game',game_code:'GAME',format:'BATTLE_ROYALE',prize_pool:'9007199254740993',entry_fee:'0',current_entries:0,max_entries:13,phase:'FORMATION_OPEN',starts_at:at,opens_at:at,final_lock_at:at};
 let rows=[row];const auth={withSystemTransaction:async(work:any)=>work({query:async()=>({rows})})};
 const service=new TournamentWindowService(auth as any,{} as any),view=await service.listPublicTournaments();
 assert.equal(view[0]!.prizePool,'9007199254740993');assert.equal(view[0]!.entryFee,'0');assert.equal(view[0]!.maxEntries,13);assert.equal(view[0]!.format,'BATTLE_ROYALE');assert.equal(view[0]!.startsAt,at.toISOString());assert.equal(view[0]!.canRegister,false);
 rows=Array(501).fill(row);await assert.rejects(service.listPublicTournaments(),{status:503});
});
