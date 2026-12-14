/* ===================== Modifications simultanées ===================== */
// Quand un utilisateur ouvre un élément pour le modifier, les autres le voient (« Yann modifie ce prêt »).
// À l'enregistrement, si l'élément a été changé entre-temps par quelqu'un d'autre, l'application demande quoi faire.
const PRES={others:new Map(),hb:null,mine:''};
const PRES_TTL=3*60000;
function presenceWrite(o){
  if(!SY.user||!SY.db||!SY.ready) return;
  FB.setDoc(FB.doc(SY.db,'rec','pres~'+SY.user.uid),{p:'pres',d:JSON.stringify(o),del:false,u:FB.serverTimestamp(),by:SY.user.email}).catch(()=>{});
}
function presenceSet(target,what,act){
  PRES.mine=target; const o={name:meName(),target,what,act,at:Date.now()};
  presenceWrite(o); clearInterval(PRES.hb); PRES.hb=setInterval(()=>{ o.at=Date.now(); presenceWrite(o); },60000);
}
function presenceClear(){ if(!PRES.mine) return; PRES.mine=''; clearInterval(PRES.hb); presenceWrite({name:meName(),target:'',at:Date.now()}); }
function presenceAfterClose(){ setTimeout(()=>{ if(!document.querySelector('.sheet-bg[data-edit]')) presenceClear(); },0); }
const presFresh=o=>o&&o.target&&Date.now()-o.at<PRES_TTL;
function presenceOthers(target){ return [...PRES.others.values()].filter(o=>presFresh(o)&&o.target===target); }
function presenceRemote(id,data){
  if(SY.user&&id==='pres~'+SY.user.uid) return;
  let o; try{ o=JSON.parse(data.d); }catch(e){ return; }
  const prev=PRES.others.get(id); PRES.others.set(id,o);
  if(presFresh(o)&&document.querySelector(`.sheet-bg[data-edit="${CSS.escape(o.target)}"]`)&&(!prev||prev.target!==o.target)) toast(`${o.name} ${o.act||'modifie'} ${o.what||'cet élément'} en ce moment`);
  presenceCheck();
}
const minAgo=t=>{ const m=Math.round((Date.now()-t)/60000); return m<1?'à l’instant':'depuis '+m+' min'; };
// Met à jour les avertissements des fenêtres ouvertes
function presenceCheck(){
  document.querySelectorAll('.sheet-bg[data-edit]').forEach(bg=>{
    const g=bg._guard; if(!g) return; const box=bg.querySelector('.presbox'); if(!box) return;
    const others=presenceOthers(g.target), msgs=others.map(o=>`⚠️ <b>${esc(o.name)}</b> ${esc(o.act||'modifie')} ${esc(o.what||g.what)} en ce moment (${minAgo(o.at)}). Attendez la fin de sa modification pour ne pas écraser ses changements.`);
    if(g.changed()){ const w=lastEditor(g.target); msgs.push(`⚠️ ${w?'<b>'+esc(w)+'</b>':'Quelqu’un'} vient d’enregistrer une modification de ${esc(g.what)}. Si vous enregistrez, vous remplacerez sa version.`); }
    box.innerHTML=msgs.map(m=>`<div class="warnbox">${m}</div>`).join('');
  });
}
function lastEditor(target){ const [p,rid]=target.split('~'); for(let i=S.log.length-1;i>=0;i--){ const x=S.log[i]; if(x.p===p&&x.rid===rid) return x.by; } return ''; }
// À appeler à l'ouverture d'un formulaire de modification
function edGuard(bg,target,what,act='modifie'){
  const [p,rid]=target.split('~'), get=()=>{ const x=(getP(p)||[]).find(z=>z.id===rid); return x?JSON.stringify(x):null; };
  const g={target,what,open:get(),changed:()=>get()!==g.open};
  bg.dataset.edit=target; bg._guard=g;
  const sh=bg.querySelector('.sheet'), box=document.createElement('div'); box.className='presbox'; sh.insertBefore(box,sh.querySelector('h3')?.nextSibling||sh.firstChild);
  presenceSet(target,what,act); presenceCheck();
  return g;
}
// Renvoie false si l'utilisateur préfère ne pas écraser la version de l'autre
function edConfirm(g){
  if(!g||!g.changed()) return true;
  const w=lastEditor(g.target)||'Quelqu’un';
  if(g.open===null) return true;
  if(!(getP(g.target.split('~')[0])||[]).some(z=>z.id===g.target.split('~')[1])){ alert(`${w} a supprimé ${g.what} pendant votre saisie. Il est dans la corbeille.`); closeAll(); render(); return false; }
  return confirm(`${w} a modifié ${g.what} pendant que vous le modifiiez.\n\nOK : enregistrer quand même vos changements (sa version sera remplacée ; elle reste visible dans le Journal).\nAnnuler : revenir sans enregistrer.`);
}
