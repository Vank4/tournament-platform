import {validateJournal,type SandboxJournal} from '../domain/sandbox-journal.js';
export interface SandboxJournalUnit {
  postOnce(journal:SandboxJournal):Promise<{id:string;created:boolean}>;
  audit(id:string,purpose:SandboxJournal['purpose'],lineCount:number):Promise<void>;
}
// The supplied unit belongs to one already-authorized outer transaction.
// No framework, database or provider SDK belongs in this application command.
export class PostSandboxJournal {
  constructor(private readonly unit:SandboxJournalUnit) {}
  async execute(journal:SandboxJournal):Promise<{id:string}> {
    validateJournal(journal);
    const posted=await this.unit.postOnce(journal);
    if(posted.created)await this.unit.audit(posted.id,journal.purpose,journal.lines.length);
    return {id:posted.id};
  }
}
