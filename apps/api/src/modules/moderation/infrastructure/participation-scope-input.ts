import {BadRequestException} from '@nestjs/common';
import {strictFields,uuid,oneOf} from '../../../shared/security/staff-mutation.js';
import type {ParticipationScope} from '../domain/participation-scope.js';
export function participationScopeInput(value:unknown,sanctionType:string):ParticipationScope|undefined{
 if(value===undefined)return undefined;
 if(!['FEATURE_RESTRICTION','TOURNAMENT_SUSPENSION'].includes(sanctionType))throw new BadRequestException();
 const s=strictFields(value,['kind','gameId','tournamentInstanceId'],['kind']),kind=oneOf(s.kind,['PLATFORM','GAME','TOURNAMENT','NON_PARTICIPATION']) as ParticipationScope['kind'];
 if(kind==='GAME'){if(s.tournamentInstanceId!==undefined)throw new BadRequestException();return {kind,gameId:uuid(s.gameId).toLowerCase()};}
 if(kind==='TOURNAMENT'){if(s.gameId!==undefined)throw new BadRequestException();return {kind,tournamentInstanceId:uuid(s.tournamentInstanceId).toLowerCase()};}
 if(s.gameId!==undefined||s.tournamentInstanceId!==undefined)throw new BadRequestException();return {kind};
}
