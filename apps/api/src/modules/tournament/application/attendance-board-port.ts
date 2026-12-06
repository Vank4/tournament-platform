import {Inject,Injectable} from '@nestjs/common';
import {AttendanceService} from '../infrastructure/attendance-service.js';
@Injectable()
export class AttendanceBoardPort {
 constructor(@Inject(AttendanceService) private readonly attendance:AttendanceService){}
 read(authorization:string|undefined,id:string){return this.attendance.board(authorization,id,true);}
}
