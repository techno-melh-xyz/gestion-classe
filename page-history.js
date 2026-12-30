// Navigation interne : l'historique ne change que lorsque le changement de page est accepté.
export class PageHistory{
  constructor(fallback='schedule'){this.fallback=fallback;this.stack=[];}
  visit(from,to){if(from!==to)this.stack.push(from);}
  previous(){return this.stack.at(-1)??this.fallback;}
  commitBack(){return this.stack.pop()??this.fallback;}
  clear(){this.stack.length=0;}
}
