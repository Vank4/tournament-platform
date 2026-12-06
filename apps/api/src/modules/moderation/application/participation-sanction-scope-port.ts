import {Inject,Injectable,NotFoundException} from '@nestjs/common';
import {RegistrationGameScopePort} from '../../game/application/registration-game-scope-port.js';
import {OperatorTournamentPort} from '../../tournament/application/operator-tournament-port.js';
import type {Transaction} from '../../../infrastructure/persistence/foundation-store.js';
import type {ParticipationScope} from '../domain/participation-scope.js';
@Injectable()
export class ParticipationSanctionScopePort {
 constructor(@Inject(RegistrationGameScopePort) private readonly games:RegistrationGameScopePort,@Inject(OperatorTournamentPort) private readonly tournaments:OperatorTournamentPort){}
 async assertWithin(tx:Transaction,scope:ParticipationScope){
  if(scope.kind==='GAME'&&!await this.games.existsWithin(tx,scope.gameId!))throw new NotFoundException();
  if(scope.kind==='TOURNAMENT'&&!await this.tournaments.existsWithin(tx,scope.tournamentInstanceId!))throw new NotFoundException();
 }
}
