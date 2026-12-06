import {Inject,Injectable} from '@nestjs/common';
import {HeadResultService} from '../infrastructure/head-result-service.js';
import type {ResultSubmissionResponse,FinalizeMatchResultResponse} from '../domain/tournament-match.types.js';
@Injectable()
export class HeadResultCommandPort {
 constructor(@Inject(HeadResultService) private readonly results:HeadResultService){}
 submit(auth:string|undefined,match:string,body:unknown,key?:string,correlation?:string){return this.results.submit(auth,match,body,key,correlation) as Promise<unknown> as Promise<ResultSubmissionResponse>;}
 finalize(match:string,auth?:string,key?:string,correlation?:string){return this.results.finalize(auth,match,key,correlation) as Promise<unknown> as Promise<FinalizeMatchResultResponse>;}
}
