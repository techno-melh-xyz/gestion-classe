// One persistent outbox per account and school year. The server revision is
// the authority even if two tabs save at exactly the same instant.
export const localKey='gestion-classe:planning:2026-27:v1';
export function validPlan(s){
  return !!s && Array.isArray(s.lessons) && !!s.dates && Array.isArray(s.rules) && s.rules.length===9;
}
function canonical(s){
  const dates=Object.entries(s.dates).filter(([,v])=>v).sort();
  const rules=s.rules.map(r=>[r.d,r.time,r.when,r.alias]);
  const lessons=s.lessons.map(l=>[l.id,l.target,l.title,l.start,l.time,l.end,l.limit]).sort(([a],[b])=>a.localeCompare(b));
  return JSON.stringify([dates,rules,lessons]);
}
export class Sync {
  constructor(api,storage,notify,apply){
    Object.assign(this,{api,storage,notify,apply,rev:0,account:null,busy:false,closed:false,conflict:false,loaded:false});
  }
  get key(){return 'gestion-classe:outbox:2026:'+this.account;}
  close(){this.closed=true;}
  async call(body){
    if(this.closed || !this.loaded)throw Error('Attendez le chargement du planning Moodle.');
    const reply=await this.api({...body,year:2026,account:this.account});
    if(this.closed)throw Error('Session fermée.');
    return reply;
  }
  pending(){
    if(!this.account)return null;
    const pending=JSON.parse(this.storage.getItem(this.key));
    if(pending && (!validPlan(pending.state) || !Number.isInteger(pending.rev)))throw Error('Copie en attente illisible.');
    return pending;
  }
  async load(){
    if(this.closed || this.busy)return;
    this.busy=true;
    this.notify('busy','Chargement du planning Moodle…');
    let retry=false;
    try{
      const data=await this.api();
      if(this.closed)return;
      if(!Number.isInteger(data.rev) || data.rev<0 || (data.rev && !validPlan(data.state)) ||
          (this.account && data.account!==this.account))throw Error('Planning Moodle invalide.');
      this.account=data.account;
      this.rev=data.rev;
      const draft=this.pending();
      this.loaded=true;
      this.conflict=false;
      if(draft && (!data.state || canonical(data.state)!==canonical(draft.state))){
        this.own=draft.id;
        this.apply(draft.state);
        if(draft.rev!==data.rev){
          this.conflict=true;
          this.notify('error','Deux versions du planning existent. Choisissez celle à conserver.');
        }else retry=true;
      }else{
        if(draft)this.clear(draft.id);
        this.apply(data.state);
        this.notify('ready',data.rev?'Planning chargé depuis Moodle.':'Le planning Moodle est vide. Vous pouvez importer vos données locales.');
      }
    }catch(e){
      if(!this.closed)this.notify('error',e.message);
    }finally{
      this.busy=false;
    }
    if(retry)await this.flush();
  }
  clear(id){
    if(this.pending()?.id===id)this.storage.removeItem(this.key);
  }
  stage(state){
    if(!this.loaded || this.closed || this.busy)throw Error('Attendez la fin de la synchronisation Moodle.');
    if(this.conflict)throw Error('Résolvez le conflit dans Paramètres → Synchronisation.');
    const previous=this.pending();
    if(previous && (previous.id!==this.own || previous.rev!==this.rev))
      throw Error('Une copie attend dans un autre onglet. Actualisez le planning.');
    const id=crypto.randomUUID();
    this.storage.setItem(this.key,JSON.stringify({id,rev:this.rev,state}));
    this.own=id;
    return this.flush();
  }
  async flush(){
    if(!this.loaded || this.closed || this.busy || this.conflict)return;
    const draft=this.pending();
    if(!draft || draft.id!==this.own)return;
    if(draft.rev!==this.rev){
      this.conflict=true;
      this.notify('error','Actualisez le planning avant de résoudre le conflit de versions.');
      return;
    }
    this.busy=true;
    this.notify('busy','Envoi des modifications à Moodle…');
    try{
      const reply=await this.call({op:'save',rev:draft.rev,state:draft.state});
      if(reply.rev!==draft.rev+1)throw Error('Enregistrement non confirmé.');
      this.rev=reply.rev;
      this.clear(draft.id);
      if(this.pending()){
        this.conflict=true;
        this.notify('error','Une autre modification est en attente. Actualisez le planning.');
      }else this.notify('ready','Enregistré sur Moodle.');
    }catch(e){
      if(this.closed)return;
      this.conflict=e.status===409;
      if(this.conflict){
        // A timeout may have happened after the database commit.
        try{
          const remote=await this.api();
          if(this.closed)return;
          if(remote.account===this.account && remote.rev>draft.rev && validPlan(remote.state) && this.pending()?.id===draft.id){
            this.rev=remote.rev;
            if(canonical(remote.state)===canonical(draft.state)){
              this.clear(draft.id);
              this.conflict=false;
              this.notify('ready','Enregistrement vérifié sur Moodle.');
              return;
            }
            this.notify('error','Moodle contient une autre version ('+remote.rev+', '+remote.state.lessons.length+' séances). Votre copie est conservée sur cet ordinateur.');
            return;
          }
        }catch{/* The draft is still safe in the outbox. */}
      }
      if(this.closed)return;
      this.notify('error',e.message+' Modifications en attente sur cet ordinateur.');
    }finally{
      this.busy=false;
    }
  }
  async resolve(keep,id){
    if(this.closed || this.busy)return;
    this.busy=true;
    let retry=false;
    try{
      const data=await this.api();
      if(this.closed)return;
      const draft=this.pending();
      if(!draft || draft.id!==id || data.account!==this.account || !Number.isInteger(data.rev))
        throw Error('La copie a changé. Actualisez le planning.');
      if(keep && this.rev!==data.rev){
        this.rev=data.rev;
        this.conflict=true;
        this.notify('error','La version Moodle a changé (version '+data.rev+', '+(data.state?.lessons.length||0)+' séances). Vérifiez avant de confirmer à nouveau.');
        return;
      }
      this.rev=data.rev;
      this.conflict=false;
      if(keep){
        this.own=draft.id;
        this.storage.setItem(this.key,JSON.stringify({...draft,rev:this.rev}));
        this.apply(draft.state);
        retry=true;
      }else{
        this.clear(id);
        this.apply(data.state);
        this.notify('ready','Version Moodle récupérée.');
      }
    }finally{this.busy=false;}
    if(retry)await this.flush();
  }
}
