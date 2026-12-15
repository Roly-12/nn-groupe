/* ===================== Journal des modifications & corbeille ===================== */
// Chaque enregistrement compare l'état des données au précédent : ajouts, modifications et
// suppressions sont notés dans S.log ; ce qui est supprimé part dans S.trash (restaurable 30 jours).
const AUD={snap:new Map(),restoring:new Set(),ready:false,batch:null};
const TRASH_DAYS=30, LOG_MAX=3000;
const meName=()=>{ const n=(localStorage.getItem('nn.me')||'').trim(); if(n) return n;
  const e=(typeof SY!=='undefined'&&SY.user&&SY.user.email)||SM?.email||''; return e?cap1(e.split('@')[0].replace(/[0-9._-]+$/,'')):'Ce téléphone'; };
function auditPaths(){ return syncArrays().filter(p=>p!=='log'&&p!=='trash'); }
function auditMap(){ const M=new Map(); auditPaths().forEach(p=>(getP(p)||[]).forEach(x=>{ if(x&&x.id) M.set(p+'~'+x.id,JSON.stringify(x)); })); return M; }
function auditRebase(){ AUD.snap=auditMap(); AUD.ready=true; }
const FIELD_LBL={montant:'Montant',date:'Date',taux:'Taux',echeance:'Échéance',debut:'Date de début',mode:'Mode',type:'Type',site:'Site',nom:'Nom',tel:'Téléphone',
  statut:'Statut',litige:'Litige',duree:'Durée',frais:'Frais',premiere:'1ʳᵉ échéance',objet:'Objet',notes:'Observations',clientId:'Client',clientNom:'Client',gage:'Gage',
  capital:'Capital',fin:'Fin',pctJour:'% par jour',agentId:'Agent',adresse:'Adresse',profession:'Profession',pieceNum:'N° de pièce',piece:'Pièce',ref:'Référence',
  loyer:'Loyer',caution:'Caution',jour:'Jour d’échéance',mois:'Mois',libelle:'Libellé',categorie:'Catégorie',sens:'Sens',rappel:'Rappel envoyé',penRemise:'Pénalité remise',
  immat:'Immatriculation',parJour:'Montant par jour',motoId:'Moto',chauffeurId:'Chauffeur',bienId:'Bien',locataireId:'Locataire',compte:'Montant compté',ecart:'Écart',
  depassement:'Dépassement du plafond',cloture:'Clôture',rupture:'Rupture',recuLe:'Reçu le',kind:'Type de photo',owner:'Dossier'};
const PATH_FIL=(p,x)=>p.startsWith('inv.')?'nsinv':p.startsWith('cap.')?'nncap':p.startsWith('tm.')?'nntrans':p.startsWith('im.')?'nnimmo':p.startsWith('pa.')?'nnpart':p.startsWith('data.')?p.split('.')[1]:p==='charges'?(x&&x.fil)||'groupe':'groupe';
function recLabel(p,x){
  if(!x) return '';
  const mo=v=>money(v), ln=id=>S.inv.loans.find(L=>L.id===id)?.numero||'';
  switch(p){
    case 'inv.loans': return `Prêt ${x.numero||''} — ${x.clientNom||''}`;
    case 'inv.pays': return `${(typeof OP_LBL!=='undefined'&&OP_LBL[x.type])||x.type} ${mo(x.montant)}${ln(x.loanId)?' · '+ln(x.loanId):''}`;
    case 'inv.convs': return `Convention ${x.numero||''} — ${x.nom||''}`;
    case 'inv.imv': return `${x.type} ${mo(x.montant)}${S.inv.convs.find(c=>c.id===x.convId)?' · '+S.inv.convs.find(c=>c.id===x.convId).numero:''}`;
    case 'inv.transfers': return `Transfert ${x.numero||''} (${mo(x.montant)})`;
    case 'cap.contrats': return `Contrat ${x.numero||''} — ${x.agentNom||''}`;
    case 'cap.ops': return `${(typeof CAP_LBL!=='undefined'&&CAP_LBL[x.type])||x.type} ${mo(x.montant)}${S.cap.contrats.find(c=>c.id===x.contratId)?' · '+S.cap.contrats.find(c=>c.id===x.contratId).numero:''}`;
    case 'charges': return `Charge ${x.categorie||''} ${mo(x.montant)}${x.libelle?' — '+x.libelle:''}`;
    case 'caisse.mvts': return `Caisse ${x.site||''} : ${x.sens==='Sortie'?'sortie':'entrée'} ${mo(x.montant)}${x.libelle?' — '+x.libelle:''}`;
    case 'caisse.arretes': return `Arrêté de caisse ${x.site||''} du ${fdate(x.date)}`;
    case 'tm.contrats': return `Contrat chauffeur ${x.numero||''} — ${x.chauffeurNom||''}`;
    case 'tm.vers': return `Versement chauffeur ${mo(x.montant)}${S.tm.contrats.find(c=>c.id===x.contratId)?' · '+S.tm.contrats.find(c=>c.id===x.contratId).chauffeurNom:''}`;
    case 'im.baux': return `Bail ${x.numero||''} — ${x.locataireNom||''}`;
    case 'im.loyers': return `Loyer ${fmtYM(x.mois)} ${mo(x.montant)}${S.im.baux.find(b=>b.id===x.bailId)?' · '+S.im.baux.find(b=>b.id===x.bailId).locataireNom:''}`;
    case 'pa.placements': return `Placement ${x.numero||''} — ${x.structure||''}`;
    case 'pa.mvts': return `${x.type} ${mo(x.montant)}${S.pa.placements.find(P=>P.id===x.placementId)?' · '+S.pa.placements.find(P=>P.id===x.placementId).structure:''}`;
    case 'photos': return `Photo « ${x.kind||''} »${x.ownerLbl?' — '+x.ownerLbl:''}`;
  }
  if(p.startsWith('data.')){ const [,fid,mid]=p.split('.'), f=F_(fid), m=f?.menus.find(z=>z.id===mid);
    if(m) return `${cap1(m.item||mid)} : ${titleOf(m,x)||''}`; }
  return x.numero||x.nom||x.titre||x.libelle||x.recu||x.id;
}
const shortV=v=>{ if(v==null||v==='') return '—'; if(Array.isArray(v)) return v.length+' élément(s)'; if(typeof v==='object') return '…'; const s=String(v); return s.length>60?s.slice(0,57)+'…':s; };
function diffFields(a,b){
  const out=[], keys=new Set([...Object.keys(a||{}),...Object.keys(b||{})]);
  keys.forEach(k=>{ if(k==='cree'||k==='id') return; const x=a?.[k], y=b?.[k]; if(JSON.stringify(x)===JSON.stringify(y)) return;
    out.push([FIELD_LBL[k]||k,shortV(x),shortV(y)]); });
  return out.slice(0,12);
}
function auditDiff(){
  if(!AUD.ready) return;
  const now=new Date().toISOString(), by=meName(), N=auditMap(), batch=uid(), logs=[];
  N.forEach((j,id)=>{ const o=AUD.snap.get(id); if(o===j) return;
    const k=id.indexOf('~'), p=id.slice(0,k), x=JSON.parse(j);
    if(o==null) logs.push({id:uid(),t:now,by,a:AUD.restoring.has(id)?'restau':'ajout',p,rid:x.id,f:PATH_FIL(p,x),l:recLabel(p,x)});
    else { const c=diffFields(JSON.parse(o),x); if(c.length) logs.push({id:uid(),t:now,by,a:'modif',p,rid:x.id,f:PATH_FIL(p,x),l:recLabel(p,x),c}); } });
  AUD.snap.forEach((o,id)=>{ if(N.has(id)) return; const k=id.indexOf('~'), p=id.slice(0,k), x=JSON.parse(o);
    if(p==='photos'&&x._purge) return;
    logs.push({id:uid(),t:now,by,a:'suppr',p,rid:x.id,f:PATH_FIL(p,x),l:recLabel(p,x)});
    S.trash.push({id:uid(),t:now,by,b:batch,p,r:x,l:recLabel(p,x),f:PATH_FIL(p,x)}); });
  AUD.restoring.clear();
  if(logs.length){ S.log.push(...logs); if(S.log.length>LOG_MAX) S.log.splice(0,S.log.length-LOG_MAX); }
  AUD.snap=N;
}
function auditNote(a,l,f='groupe'){ S.log.push({id:uid(),t:new Date().toISOString(),by:meName(),a,p:'note',rid:'',f,l}); }
function trashPurge(){ const lim=new Date(Date.now()-TRASH_DAYS*864e5).toISOString(); const old=S.trash.filter(x=>x.t<lim);
  if(!old.length) return false; S.trash=S.trash.filter(x=>x.t>=lim); old.forEach(x=>{ if(x.p==='photos') photoForget(x.r.id); }); return true; }
function trashRestore(b){
  const items=S.trash.filter(x=>x.b===b); let n=0;
  items.forEach(x=>{ const arr=getP(x.p); if(Array.isArray(arr)&&!arr.some(z=>z.id===x.r.id)){ arr.push(x.r); AUD.restoring.add(x.p+'~'+x.r.id); n++; } });
  S.trash=S.trash.filter(x=>x.b!==b); save(); render(); toast(n?`${n} élément(s) restauré(s)`:'Déjà présent');
}
function trashDrop(b){ const items=S.trash.filter(x=>x.b===b); items.forEach(x=>{ if(x.p==='photos') photoForget(x.r.id); });
  S.trash=S.trash.filter(x=>x.b!==b); save(); render(); toast('Supprimé définitivement'); }

const ACT_LBL={ajout:['Ajout','ok','+'],modif:['Modification','','✎'],suppr:['Suppression','red','🗑'],restau:['Restauration','ok','↺'],note:['Action','','•'],
  verrou:['Sécurité','warn','🔒'],import:['Import','warn','⇩'],rappel:['Rappel','','✉']};
const filName=fid=>F_(fid)?.name||'Groupe';
function viewJournal(){
  const L=S.log.slice().reverse(), people=[...new Set(S.log.map(x=>x.by))];
  const fil=cur.jf||'Tous', who=cur.jw||'Tous', q=(cur.jq||'').toLowerCase();
  const list=L.filter(x=>(fil==='Tous'||x.f===fil)&&(who==='Tous'||x.by===who)&&(!q||(x.l+' '+(x.c||[]).flat().join(' ')).toLowerCase().includes(q)));
  const days={}; list.slice(0,400).forEach(x=>{ (days[x.t.slice(0,10)]??=[]).push(x); });
  const tm=t=>new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  return `<div class="card" style="font-size:14px;line-height:1.5;margin-bottom:10px">Toutes les créations, modifications et suppressions, avec <b>qui</b> et <b>quand</b>. Rien ne peut y être effacé depuis l’application.</div>
  <div class="filters">${['Tous',...FILIALES.map(f=>f.id)].map(x=>`<button class="${fil===x?'on':''}" data-act="jf" data-arg="${x}">${x==='Tous'?'Toutes':esc(F_(x).short)}</button>`).join('')}</div>
  ${people.length>1?`<div class="filters">${['Tous',...people].map(x=>`<button class="${who===x?'on':''}" data-act="jw" data-arg="${esc(x)}">${x==='Tous'?'Tout le monde':esc(x)}</button>`).join('')}</div>`:''}
  <input class="search" type="search" placeholder="Rechercher (n° de prêt, nom, montant…)" value="${esc(cur.jq||'')}" onchange="NN.setPeriod('jq',this.value)">
  ${Object.keys(days).length?Object.entries(days).map(([d,xs])=>`<h2 class="sec">${d===todayISO()?'Aujourd’hui':fdate(d)}</h2><div class="list">${xs.map(x=>{ const a=ACT_LBL[x.a]||ACT_LBL.note;
    return `<button class="card item" data-act="logOpen" data-arg="${x.id}"><div class="ic" style="font-weight:800;${a[1]==='red'?'background:var(--redbg);color:var(--red)':a[1]==='ok'?'background:var(--okbg);color:var(--ok)':''}">${a[2]}</div>
      <div class="tx"><div class="t" style="white-space:normal">${esc(x.l)}</div><div class="s">${a[0]} · ${esc(x.by)} · ${tm(x.t)} · ${esc(F_(x.f)?.short||'Groupe')}</div>
      ${x.c?`<div class="s" style="white-space:normal">${x.c.slice(0,2).map(c=>`${esc(c[0])} : ${esc(c[1])} → <b>${esc(c[2])}</b>`).join(' · ')}${x.c.length>2?' …':''}</div>`:''}</div></button>`; }).join('')}</div>`).join('')
    :'<div class="card empty">Aucune modification enregistrée pour le moment</div>'}
  ${list.length>400?'<p class="empty">Seules les 400 dernières lignes sont affichées : affinez la recherche.</p>':''}
  <button class="btn ghost" data-act="xlsxLog">Exporter le journal (Excel)</button>`;
}
function logOpen(id){
  const x=S.log.find(z=>z.id===id); if(!x) return; const a=ACT_LBL[x.a]||ACT_LBL.note;
  sheet(`<h3>${esc(a[0])}</h3><div class="card">${[['Élément',x.l],['Par',x.by],['Le',new Date(x.t).toLocaleString('fr-FR',{dateStyle:'full',timeStyle:'short'})],['Filiale',filName(x.f)]]
    .map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v)}</b></div>`).join('')}</div>
    ${x.c?`<h4>Changements</h4><div class="card">${x.c.map(c=>`<div class="row"><span>${esc(c[0])}</span><b><span style="color:var(--muted);text-decoration:line-through">${esc(c[1])}</span><br>${esc(c[2])}</b></div>`).join('')}</div>`:''}
    ${x.a==='suppr'&&S.trash.some(t=>t.r.id===x.rid)?`<button class="btn" data-act="trashGo">Voir dans la corbeille</button>`:''}`);
}
function viewTrash(){
  trashPurge();
  const B={}; S.trash.forEach(x=>(B[x.b]??=[]).push(x));
  const batches=Object.values(B).sort((a,b)=>b[0].t.localeCompare(a[0].t));
  const left=t=>Math.max(0,TRASH_DAYS-Math.floor((Date.now()-new Date(t))/864e5));
  const main=xs=>xs.find(x=>!['inv.pays','inv.imv','cap.ops','tm.vers','im.loyers'].includes(x.p))||xs[0];
  return `<div class="card" style="font-size:14px;line-height:1.5;margin-bottom:10px">Les éléments supprimés restent ici <b>${TRASH_DAYS} jours</b>. Vous pouvez les restaurer tels qu’ils étaient (avec leurs paiements liés).</div>
  <div class="list">${batches.map(xs=>{ const m=main(xs);
    return `<div class="card" style="padding:14px"><b style="display:block">${esc(m.l)}</b>
      ${xs.length>1?`<div style="font-size:13px;color:var(--muted);margin-top:3px">+ ${xs.length-1} élément(s) lié(s) : ${esc(xs.filter(x=>x!==m).slice(0,3).map(x=>x.l).join(' · '))}${xs.length>4?'…':''}</div>`:''}
      <div style="font-size:13px;color:var(--muted);margin-top:6px">Supprimé par ${esc(m.by)} le ${new Date(m.t).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})} · ${esc(F_(m.f)?.short||'Groupe')} · encore ${left(m.t)} j</div>
      <div class="btn2"><button class="btn" data-act="trashRestore" data-arg="${m.b}">Restaurer</button><button class="btn danger" data-act="trashDrop" data-arg="${m.b}">Supprimer</button></div></div>`; }).join('')
    ||'<div class="card empty">La corbeille est vide</div>'}</div>
  ${batches.length?'<button class="btn danger" data-act="trashEmpty">Vider la corbeille</button>':''}`;
}
Object.assign(ACTM,{
  jf:v=>{ cur.jf=v; keepNav(); render(); }, jw:v=>{ cur.jw=v; keepNav(); render(); },
  logOpen, trashGo:()=>{ closeAll(); go('groupe','corbeille'); },
  trashRestore:b=>{ if(confirm('Restaurer cet élément ?')) trashRestore(b); },
  trashDrop:b=>{ if(confirm('Supprimer définitivement ? Il ne pourra plus être restauré.')) trashDrop(b); },
  trashEmpty:()=>{ if(!confirm('Vider la corbeille ? Tout son contenu sera supprimé définitivement.')) return; S.trash.forEach(x=>{ if(x.p==='photos') photoForget(x.r.id); }); S.trash=[]; save(); render(); toast('Corbeille vidée'); },
});
