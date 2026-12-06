import {BadRequestException} from '@nestjs/common';
export function idempotencyKey(value:string|undefined):string {
  if(!value||!/^[A-Za-z0-9_.:-]{1,128}$/.test(value))throw new BadRequestException('Idempotency-Key required');
  return value;
}
