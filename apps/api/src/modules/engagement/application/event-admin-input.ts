import {BadRequestException} from '@nestjs/common';
import {strictFields,text,uuid,oneOf,jsonObject} from '../../../shared/security/staff-mutation.js';

export function validateEventTemplate(input:unknown):void {
  const dto=strictFields(input,['code','name','description','category','defaultConfig'],['code','name','category']);
  text(dto.code,64);text(dto.name);oneOf(dto.category,['SEASONAL','WEEKEND','SPECIAL_TOURNAMENT','COMMUNITY','ONBOARDING']);
  if(dto.description!==undefined)text(dto.description,2000);
  if(dto.defaultConfig!==undefined)jsonObject(dto.defaultConfig);
}
export function validateEventCampaign(input:unknown):void {
  const dto=strictFields(input,['templateId','seasonId','code','name','startsAt','endsAt','objectives','rewards'],['code','name','startsAt','endsAt','objectives','rewards']);
  if(dto.templateId!==undefined)uuid(dto.templateId);if(dto.seasonId!==undefined)uuid(dto.seasonId);
  text(dto.code,64);text(dto.name);
  for(const value of [dto.startsAt,dto.endsAt]){
    const stamp=text(value,40);
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(stamp))throw new BadRequestException();
    const day=new Date(stamp.slice(0,10)+'T00:00:00Z');
    if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==stamp.slice(0,10))throw new BadRequestException();
  }
  const start=Date.parse(text(dto.startsAt,40)),end=Date.parse(text(dto.endsAt,40));
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end)throw new BadRequestException();
  if(!Array.isArray(dto.objectives)||!dto.objectives.length||dto.objectives.length>100||!Array.isArray(dto.rewards)||dto.rewards.length>100)throw new BadRequestException();
  for(const item of dto.objectives){
    const obj=strictFields(item,['capability','targetCount','parameters'],['capability','targetCount']);
    oneOf(obj.capability,['TOURNAMENT_COMPLETED','TOURNAMENT_WON','TOURNAMENT_PLACEMENT','MATCH_WON','CHECK_IN','WIN_STREAK']);
    if(!Number.isSafeInteger(obj.targetCount)||Number(obj.targetCount)<1||Number(obj.targetCount)>1000000)throw new BadRequestException();
    if(obj.parameters!==undefined)jsonObject(obj.parameters);
  }
  for(const item of dto.rewards){
    const reward=strictFields(item,['rewardType','rewardValue','cosmeticKey'],['rewardType','rewardValue']);
    oneOf(reward.rewardType,['EVENT_POINTS','SEASON_POINTS','V_TOKEN','TITLE','BADGE','TICKET','FRAME']);
    if(!Number.isSafeInteger(reward.rewardValue)||Number(reward.rewardValue)<0||Number(reward.rewardValue)>1000000)throw new BadRequestException();
    if(reward.rewardType==='FRAME'&&reward.cosmeticKey===undefined)throw new BadRequestException('FRAME reward requires cosmeticKey (frame_key).');
    if(reward.cosmeticKey!==undefined)text(reward.cosmeticKey);
  }
}
