/* ===================== Charges de chaque filiale ===================== */
const CH_CATS={
  nsinv:['Loyer du bureau','Salaires','Commissions des agents','Transport / déplacements','Communication (crédit, internet)','Fournitures','Impôts et taxes','Frais bancaires / Mobile Money','Autre'],
  nncap:['Loyer du bureau','Salaires','Transport / déplacements','Communication (crédit, internet)','Fournitures','Impôts et taxes','Frais bancaires / Mobile Money','Autre'],
  nntrans:['Carburant','Entretien / réparation','Pièces détachées','Assurance','Vignette / taxes / stationnement','Amendes','Salaires','Autre'],
  nnpart:['Déplacements / visites','Frais juridiques / notaire','Frais bancaires / Mobile Money','Communication (crédit, internet)','Autre'],
  nnimmo:['Travaux','Entretien / réparations','Eau / électricité','Impôt foncier / taxes','Gardiennage','Commission d’agence','Assurance','Autre'],
};
const PH_CHARGE=['Facture / justificatif'];
const chargesOf=(fid,prefix='')=>S.charges.filter(c=>c.fil===fid&&(c.date||'').startsWith(prefix));
// Ajoute les charges aux décaissements d'une filiale (bilans et « depuis le début »)
function chargesAdd(fid,prefix,r){
  const v=sum(chargesOf(fid,prefix),'montant');
  r.parts.push({l:'Charges de fonctionnement',v,s:-1}); r.exp+=v; return r;
}
function chargeObjets(fid){
  if(fid==='nntrans') return {l:'Moto concernée',o:S.data.nntrans.motos.map(m=>[m.id,m.immat||m.marque||'Moto'])};
  if(fid==='nnpart') return {l:'Placement concerné',o:S.pa.placements.map(P=>[P.id,P.structure+' ('+P.numero+')'])};
  if(fid==='nnimmo') return {l:'Bien concerné',o:S.data.nnimmo.biens.map(b=>[b.id,b.titre||'Bien'])};
  return null;
}
const chargeObjLbl=c=>c.objet?(c.fil==='nnpart'?S.pa.placements.find(P=>P.id===c.objet)?.structure:c.fil==='nntrans'?S.data.nntrans.motos.find(m=>m.id===c.objet)?.immat:S.data.nnimmo.biens?.find(b=>b.id===c.objet)?.titre)||c.objetLbl||'':'';
function chargeItem(c){
  const o=chargeObjLbl(c);
  return `<button class="card item" data-s="${esc((c.libelle+' '+c.categorie+' '+o).toLowerCase())}" data-act="chOpen" data-arg="${c.id}">
    <div class="ic">${svg('fuel',20)}</div>
    <div class="tx"><div class="t">${esc(c.libelle||c.categorie)}</div><div class="s">${fdate(c.date)} · ${esc(c.categorie)}${o?' · '+esc(o):''} · ${esc(c.mode||'')}</div></div>
    <div class="r neg">− ${money(c.montant)}</div></button>`;
}
function viewCharges(f){
  cur.chm??=curYM();
  const list=chargesOf(f.id,cur.chm).slice().sort(byDate).reverse(), tot=sum(list,'montant');
  const byCat={}; list.forEach(c=>byCat[c.categorie]=(byCat[c.categorie]||0)+(+c.montant||0));
  return `<div class="field"><input type="month" value="${cur.chm}" aria-label="Mois" onchange="NN.setChm(this.value)"></div>
  <div class="filters"><button class="${cur.chm===curYM()?'on':''}" data-act="chm" data-arg="${curYM()}">Ce mois</button><button class="${cur.chm===''?'on':''}" data-act="chm" data-arg="">Depuis le début</button></div>
  ${kpiHTML([{l:'Charges '+(cur.chm?'de '+fmtYM(cur.chm):'au total'),v:tot,f:'money'},{l:'Nombre de dépenses',v:list.length}])}
  ${Object.keys(byCat).length?`<h2 class="sec">Par catégorie</h2><div class="card">${Object.entries(byCat).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="row"><span>${esc(k)}</span><b>${money(v)} <span style="color:var(--muted);font-weight:500">(${Math.round(v/tot*100)} %)</span></b></div>`).join('')}</div>`:''}
  <h2 class="sec">Dépenses</h2>
  <input id="q" class="search" type="search" placeholder="Rechercher une charge…" oninput="NN.filter(this.value)">
  <div class="list" id="lst">${list.map(chargeItem).join('')}</div>
  <div class="card empty" id="emp" style="${list.length?'display:none':''}">Aucune charge${cur.chm?' en '+fmtYM(cur.chm):''}.<br>Appuyez sur <b>+</b> pour enregistrer une dépense (loyer, carburant, salaire…).</div>
  ${list.length?`<button class="btn ghost" data-act="xlsxCharges" data-arg="${f.id}">Exporter en Excel</button>`:''}`;
}
function chargeForm(fid,c,preset={}){
  const v=c?{...c}:{date:todayISO(),categorie:CH_CATS[fid][0],libelle:'',montant:'',site:defSite(),mode:'Espèces',objet:'',note:'',...preset};
  const ob=chargeObjets(fid);
  const FL=[{k:'date',l:'Date',t:'date'},{k:'categorie',l:'Catégorie',t:'select',o:CH_CATS[fid]},{k:'libelle',l:'Libellé (ex. : vidange, loyer de janvier…)'},{k:'montant',l:'Montant',t:'money'},
    ...(ob?[{k:'objet',l:ob.l,t:'select',o:ob.o,free:1}]:[]),{k:'site',l:'Site',t:'select',o:SITES},{k:'mode',l:'Payé par',t:'select',o:MODES_PAY},{k:'note',l:'Note',t:'textarea'}];
  const bg=sheet(`<h3>${c?'Modifier la charge':'Nouvelle charge — '+esc(F_(fid).name)}</h3>${FL.map(fl=>fieldHTML(fl,v[fl.k],'c_')).join('')}
    <button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
  const _g=c?edGuard(bg,'charges~'+c.id,'cette charge'):null;
  bg.querySelector('#ok').onclick=()=>{ if(!edConfirm(_g)) return;
    const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#c_'+fl.k)));
    if(!(o.montant>0)){ toast('Indiquez le montant'); return; }
    if(c) Object.assign(c,o); else S.charges.push({id:uid(),fil:fid,cree:todayISO(),by:meName(),...o});
    save(); closeSheet(); render(); toast(c?'Charge modifiée':'Charge enregistrée'); };
}
function chargeFiche(id){
  const c=S.charges.find(z=>z.id===id); if(!c) return; const o=chargeObjLbl(c);
  sheet(`<h3>${esc(c.libelle||c.categorie)}</h3>
    <div class="card">${[['Filiale',F_(c.fil)?.name],['Date',fdate(c.date)],['Catégorie',c.categorie],['Montant',money(c.montant)],[c.fil==='nntrans'?'Moto':'Bien',o],['Site',c.site],['Payé par',c.mode],['Note',c.note],['Saisie par',c.by]]
      .filter(r=>r[1]).map(([l,v])=>`<div class="row"><span>${l}</span><b>${esc(v)}</b></div>`).join('')}</div>
    ${photosHTML('charge:'+c.id,PH_CHARGE,c.libelle||c.categorie)}
    <div class="btn2"><button class="btn ghost" data-act="chEdit" data-arg="${c.id}">Modifier</button><button class="btn danger" data-act="chDel" data-arg="${c.id}">Supprimer</button></div>`);
}

/* ===================== Journal de caisse ===================== */
const COMPTES=['Espèces','Mobile Money','Banque'];
const compteOf=m=>{ m=String(m||''); return /mobile|momo|airtel|mtn/i.test(m)?'Mobile Money':/virement|banque|chèque|cheque|bancaire/i.test(m)?'Banque':'Espèces'; };
// Tous les mouvements d'argent du groupe : {d,site,compte,s(+1/-1),v,l,fil,src,id}
function caisseMvts(){
  const A=[], add=(d,site,mode,s,v,l,fil,act,arg)=>{ v=+v||0; if(!d||!v) return; A.push({d:d.slice(0,10),site:site||defSite(),compte:compteOf(mode),s,v,l,fil,act,arg}); };
  S.inv.pays.forEach(p=>{ const L=loanById(p.loanId), c=L?clientOf(L):{nom:'—'};
    add(p.date,L?siteOf(L):'',p.mode,p.type==='Décaissement'?-1:1,p.montant,(OP_LBL[p.type]||p.type)+' — '+c.nom,'nsinv','payRc',p.id); });
  S.inv.imv.forEach(m=>{ const C=S.inv.convs.find(x=>x.id===m.convId); const s=m.type==='Apport'?1:PAYOUT.includes(m.type)?-1:0; if(!s) return;
    add(m.date,C?siteOf(C):'',m.mode,s,m.montant,m.type+' — '+(C?.nom||'investisseur'),'nsinv','conv',C?.id); });
  S.inv.transfers.forEach(t=>{ const o=trOrigin(t), d=o==='Pointe-Noire'?'Brazzaville':'Pointe-Noire';
    add(t.date,o,t.mode,-1,t.montant,'Transfert envoyé '+t.numero+' → '+d,'nsinv','tr',t.id);
    add(t.date,o,t.mode,-1,t.frais,'Frais du transfert '+t.numero,'nsinv','tr',t.id);
    if(t.recuLe) add(t.recuLe,d,t.mode,1,t.montantRecu!==''&&t.montantRecu!=null?t.montantRecu:t.montant,'Transfert reçu '+t.numero+' ← '+o,'nsinv','tr',t.id); });
  S.cap.ops.forEach(o=>{ const C=capById(o.contratId); add(o.date,C?siteOf(C):'',o.mode,CAP_OUT.includes(o.type)?-1:1,o.montant,(CAP_LBL[o.type]||o.type)+' — '+(C?agentOf(C).nom:'—'),'nncap','capRc',o.id); });
  S.data.nncap.transactions.forEach(x=>add(x.date,'',x.mode,x.sens==='Sortie'?-1:1,x.montant,x.libelle||'Opération','nncap','detail','nncap|transactions|'+x.id));
  S.tm.vers.forEach(v=>{ const C=tmById(v.contratId); add(v.date,C?.site,v.mode,1,v.montant,'Versement — '+(C?tmChauffeur(C).nom:'—'),'nntrans','tmVers',v.id); });
  S.tm.contrats.forEach(C=>{ add(C.debut,C.site,C.modeCaution,1,C.caution,'Caution reçue — '+tmChauffeur(C).nom,'nntrans','tm',C.id);
    if(C.cautionRendue) add(C.finLe||C.debut,C.site,'Espèces',-1,C.cautionRendue,'Caution rendue — '+tmChauffeur(C).nom,'nntrans','tm',C.id); });
  S.data.nntrans.motos.forEach(m=>add(m.achat,m.site,'Espèces',-1,m.prix,'Achat de la moto '+(m.immat||''),'nntrans','detail','nntrans|motos|'+m.id));
  S.im.loyers.forEach(p=>{ const B=imById(p.bailId); add(p.date,B?imSite(B):'',p.mode,1,p.montant,'Loyer '+fmtYM(p.mois)+' — '+(B?imLocataire(B).nom:'—'),'nnimmo','imPayOpen',p.id); });
  S.im.baux.forEach(B=>{ add(B.debut,imSite(B),B.modeCaution,1,B.caution,'Caution reçue — '+imLocataire(B).nom,'nnimmo','imBail',B.id);
    if(B.cautionRendue) add(B.finLe||B.debut,imSite(B),'Espèces',-1,B.cautionRendue,'Caution rendue — '+imLocataire(B).nom,'nnimmo','imBail',B.id); });
  S.pa.mvts.forEach(m=>{ const P=paById(m.placementId); add(m.date,P?.site,m.mode,PA_IN.includes(m.type)?1:-1,m.montant,(PA_LBL[m.type]||m.type)+' — '+(P?.structure||''),'nnpart','paMv',m.id); });
  S.charges.forEach(c=>add(c.date,c.site,c.mode,-1,c.montant,(c.libelle||c.categorie)+' ('+c.categorie+')',c.fil,'chOpen',c.id));
  S.caisse.mvts.forEach(m=>add(m.date,m.site,m.compte,m.sens==='Sortie'?-1:1,m.montant,m.libelle||'Mouvement de caisse',m.fil||'groupe','cmOpen',m.id));
  return A;
}
function caisseDay(day,site,compte){
  const ok=x=>(site==='Tous'||x.site===site)&&(compte==='Tous'||x.compte===compte);
  const A=caisseMvts().filter(ok), ouv=A.filter(x=>x.d<day).reduce((s,x)=>s+x.s*x.v,0), J=A.filter(x=>x.d===day);
  const ent=J.filter(x=>x.s>0).reduce((s,x)=>s+x.v,0), sor=J.filter(x=>x.s<0).reduce((s,x)=>s+x.v,0);
  return {ouv,ent,sor,clo:ouv+ent-sor,J};
}
function viewCaisse(){
  cur.cd??=todayISO(); cur.cs??='Tous'; cur.cc??='Espèces';
  const d=cur.cd, r=caisseDay(d,cur.cs,cur.cc);
  const ar=S.caisse.arretes.filter(a=>a.date===d&&(cur.cs==='Tous'||a.site===cur.cs)&&(cur.cc==='Tous'||a.compte===cur.cc));
  const per=COMPTES.map(c=>({c,v:caisseDay(d,cur.cs,c).clo}));
  return `<div class="card" style="font-size:13px;color:var(--muted);margin-bottom:10px">Toutes les entrées et sorties d’argent des filiales, jour par jour : prêts, versements, loyers, charges… Le solde se calcule tout seul. Le soir, comptez la caisse et faites l’<b>arrêté</b> pour repérer les écarts.</div>
  <div class="filters">${['Tous',...SITES].map(s=>`<button class="${cur.cs===s?'on':''}" data-act="cs" data-arg="${s}">${s==='Tous'?'Tous les sites':s}</button>`).join('')}</div>
  <div class="filters">${['Tous',...COMPTES].map(s=>`<button class="${cur.cc===s?'on':''}" data-act="cc" data-arg="${s}">${s==='Tous'?'Tous les comptes':s}</button>`).join('')}</div>
  <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><button class="btn ghost" style="width:auto;margin:0;padding:10px 14px" data-act="cday" data-arg="-1" aria-label="Jour précédent">‹</button>
    <input type="date" value="${d}" aria-label="Jour" onchange="NN.setCd(this.value)" style="flex:1"><button class="btn ghost" style="width:auto;margin:0;padding:10px 14px" data-act="cday" data-arg="1" aria-label="Jour suivant">›</button></div>
  ${kpiHTML([{l:'Solde à l’ouverture',v:r.ouv,f:'money'},{l:'Entrées du jour',v:r.ent,f:'money'},{l:'Sorties du jour',v:r.sor,f:'money'},{l:'Solde à la clôture (théorique)',v:r.clo,f:'money',red:r.clo<0?1:0}])}
  ${cur.cc==='Tous'?`<div class="card">${per.map(p=>`<div class="row"><span>${p.c}</span><b class="${p.v<0?'neg':''}">${money(p.v)}</b></div>`).join('')}</div>`:''}
  ${ar.map(a=>`<div class="${Math.abs(a.ecart)>=1?'warnbox':'card'}" style="font-size:14px;margin-top:8px">Arrêté ${esc(a.compte)} · ${esc(a.site)} par ${esc(a.by||'—')} : compté ${money(a.reel)} pour ${money(a.theo)} attendus — <b>${Math.abs(a.ecart)<1?'caisse juste ✅':'écart de '+money(a.ecart)}</b>${a.note?' · '+esc(a.note):''}</div>`).join('')}
  <div class="btn2"><button class="btn" data-act="cArrete">Arrêter la caisse</button><button class="btn ghost" data-act="cmNew">Mouvement manuel</button></div>
  <h2 class="sec">Mouvements du ${fdate(d)} (${r.J.length})</h2>
  <div class="list">${r.J.length?r.J.map(x=>`<button class="card item" ${x.act?`data-act="${x.act}" data-arg="${esc(x.arg||'')}"`:''}><div class="ic" style="background:${F_(x.fil)?.color||'#022F58'};color:#fff">${svg(F_(x.fil)?.icon||'home',18)}</div>
      <div class="tx"><div class="t">${esc(x.l)}</div><div class="s">${esc(x.site)} · ${esc(x.compte)} · ${esc(F_(x.fil)?.short||'Groupe')}</div></div><div class="r ${x.s<0?'neg':'pos'}">${x.s<0?'− ':'+ '}${money(x.v)}</div></button>`).join('')
    :'<div class="card empty">Aucun mouvement ce jour-là</div>'}</div>
  <div class="btn2"><button class="btn ghost" data-act="cPdf">PDF du jour</button><button class="btn ghost" data-act="xlsxCaisse">Excel (mois)</button></div>`;
}
function caissePdfHTML(){
  const d=cur.cd, r=caisseDay(d,cur.cs,cur.cc);
  return `<div class="pd">${pdHead('N&N GROUPE - JOURNAL DE CAISSE','Site : '+(cur.cs==='Tous'?'tous':cur.cs)+' | Compte : '+(cur.cc==='Tous'?'tous':cur.cc))}
    <div class="pd-bar"><span>JOURNAL DE CAISSE DU ${fdate(d).toUpperCase()}</span><span>Imprimé le ${fdate(todayISO())}</span></div>
    ${pdTable(['Filiale','Site','Compte','Libellé','Entrée','Sortie'],[{cls:'tot',c:['','','','<b>Solde à l’ouverture : '+money(r.ouv)+'</b>','','']},
      ...r.J.map(x=>[esc(F_(x.fil)?.short||'Groupe'),esc(x.site),esc(x.compte),esc(x.l),x.s>0?num(x.v):'',x.s<0?num(x.v):'']),
      {cls:'tot',c:['','','','<b>TOTAL DU JOUR</b>',num(r.ent),num(r.sor)]}])}
    <div class="pd-tot"><span>Solde à la clôture (théorique)</span><b>${money(r.clo)}</b></div>
    ${S.caisse.arretes.filter(a=>a.date===d).map(a=>`<div class="pd-tot"><span>Arrêté ${esc(a.compte)} ${esc(a.site)} (${esc(a.by||'')})</span><b>compté ${money(a.reel)} · écart ${money(a.ecart)}</b></div>`).join('')}
    <div class="pd-sig"><div><b>Caissier(ère)</b></div><div><b>Contrôle / Direction</b></div></div>${pdFoot()}</div>`;
}
function cmForm(m){
  const v=m?{...m}:{date:cur.cd||todayISO(),site:cur.cs!=='Tous'?cur.cs:defSite(),compte:cur.cc!=='Tous'?cur.cc:'Espèces',sens:'Entrée',montant:'',libelle:'',fil:'groupe',vers:''};
  const FL=[{k:'date',l:'Date',t:'date'},{k:'sens',l:'Type',t:'select',o:[['Entrée','Entrée d’argent (apport, dépôt…)'],['Sortie','Sortie d’argent (retrait, prélèvement…)'],['Virement','Virement entre deux comptes (ex. : dépôt d’espèces en banque)'],['Initial','Solde de départ d’un compte']]},
    {k:'montant',l:'Montant',t:'money'},{k:'libelle',l:'Libellé'},{k:'site',l:'Site',t:'select',o:SITES},{k:'compte',l:'Compte',t:'select',o:COMPTES},{k:'vers',l:'Vers le compte (virement)',t:'select',o:COMPTES,free:1},
    {k:'fil',l:'Filiale',t:'select',o:FILIALES.map(f=>[f.id,f.name])}];
  const bg=sheet(`<h3>${m?'Modifier le mouvement':'Mouvement de caisse'}</h3>${FL.map(fl=>fieldHTML(fl,v[fl.k],'m_')).join('')}
    <button class="btn" id="ok">Enregistrer</button>${m?`<button class="btn danger" id="del">Supprimer</button>`:''}<button class="btn ghost" data-act="close">Annuler</button>`);
  const vb=bg.querySelector('#m_vers').closest('.field'), upd=()=>{ vb.style.display=bg.querySelector('#m_sens').value==='Virement'?'':'none'; };
  if(m?.pair) bg.querySelector('#m_sens').closest('.field').style.display='none';
  bg.querySelector('#m_sens').onchange=upd; upd();
  bg.querySelector('#ok').onclick=()=>{ const o={}; FL.forEach(fl=>o[fl.k]=readVal(fl,bg.querySelector('#m_'+fl.k)));
    if(!(o.montant>0)){ toast('Indiquez le montant'); return; }
    if(o.sens==='Initial'){ o.sens='Entrée'; o.libelle=o.libelle||'Solde de départ — '+o.compte; }
    if(o.sens==='Virement'&&!m){ if(!o.vers||o.vers===o.compte){ toast('Choisissez un autre compte'); return; }
      const pair=uid(), base={date:o.date,site:o.site,montant:o.montant,fil:o.fil,pair,cree:todayISO(),by:meName()}, lb=o.libelle||'Virement '+o.compte+' → '+o.vers;
      S.caisse.mvts.push({id:uid(),...base,compte:o.compte,sens:'Sortie',libelle:lb},{id:uid(),...base,compte:o.vers,sens:'Entrée',libelle:lb});
    } else if(m){ delete o.vers; if(m.pair){ delete o.sens; S.caisse.mvts.filter(z=>z.pair===m.pair&&z.id!==m.id).forEach(z=>Object.assign(z,{date:o.date,site:o.site,montant:o.montant,libelle:o.libelle})); } Object.assign(m,o); }
    else { delete o.vers; S.caisse.mvts.push({id:uid(),cree:todayISO(),by:meName(),...o}); }
    save(); closeSheet(); render(); toast('Mouvement enregistré'); };
  if(m) bg.querySelector('#del').onclick=()=>{ if(!confirm('Supprimer ce mouvement ?')) return; S.caisse.mvts=S.caisse.mvts.filter(z=>z.id!==m.id&&(!m.pair||z.pair!==m.pair)); save(); closeSheet(); render(); toast('Supprimé'); };
}
Object.assign(ACTM,{
  chm:v=>{ cur.chm=v; keepNav(); render(); },
  chOpen:id=>chargeFiche(id),
  chEdit:id=>{ const c=S.charges.find(z=>z.id===id); closeSheet(); chargeForm(c.fil,c); },
  chDel:id=>{ if(!confirm('Supprimer cette charge ? (elle ira dans la corbeille)')) return; S.charges=S.charges.filter(z=>z.id!==id); save(); closeAll(); render(); toast('Charge supprimée'); },
  newCharge:fid=>chargeForm(fid||cur.f),
  cs:v=>{ cur.cs=v; keepNav(); render(); }, cc:v=>{ cur.cc=v; keepNav(); render(); },
  cday:k=>{ cur.cd=addD(cur.cd||todayISO(),+k); keepNav(); render(); },
  cmNew:()=>cmForm(), cmOpen:id=>{ const m=S.caisse.mvts.find(z=>z.id===id); if(m) cmForm(m); },
  cPdf:()=>printDoc(caissePdfHTML(),'Journal de caisse '+cur.cd),
  cArrete:()=>{
    const sites=cur.cs==='Tous'?SITES:[cur.cs], comptes=cur.cc==='Tous'?['Espèces']:[cur.cc], d=cur.cd||todayISO();
    const L=[]; sites.forEach(s=>comptes.forEach(c=>L.push({s,c,theo:caisseDay(d,s,c).clo})));
    const bg=sheet(`<h3>Arrêté de caisse du ${fdate(d)}</h3><div class="preview">Comptez l’argent réellement présent et saisissez-le : l’application calcule l’écart avec le solde théorique.</div>
      ${L.map((x,i)=>`<div class="field"><label for="a_${i}">${esc(x.c)} — ${esc(x.s)} (théorique : ${money(x.theo)})</label><input id="a_${i}" type="number" inputmode="decimal" placeholder="${Math.round(x.theo)}"></div>`).join('')}
      <div class="field"><label for="a_n">Observation</label><input id="a_n" type="text"></div>
      <button class="btn" id="ok">Enregistrer l’arrêté</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=()=>{ let n=0, ec=0;
      L.forEach((x,i)=>{ const v=bg.querySelector('#a_'+i).value; if(v==='') return; n++;
        const reel=+v, ecart=reel-x.theo; ec+=ecart;
        S.caisse.arretes=S.caisse.arretes.filter(a=>!(a.date===d&&a.site===x.s&&a.compte===x.c));
        S.caisse.arretes.push({id:uid(),date:d,site:x.s,compte:x.c,theo:x.theo,reel,ecart,note:bg.querySelector('#a_n').value.trim(),by:meName(),cree:new Date().toISOString()}); });
      if(!n){ toast('Saisissez au moins un montant compté'); return; }
      save(); closeSheet(); render(); toast(Math.abs(ec)<1?'Caisse juste ✅':'Écart de '+money(ec)+' enregistré'); };
  },
});
function chargesBilanHTML(fid,prefix,site='Tous'){
  const L=chargesOf(fid,prefix).filter(c=>site==='Tous'||(c.site||defSite())===site), tot=sum(L,'montant'), by={};
  L.forEach(c=>by[c.categorie]=(by[c.categorie]||0)+(+c.montant||0));
  return `<h2 class="sec">Charges de fonctionnement — ${periodLabel()}</h2>
  <div class="card">${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="row"><span>${esc(k)}</span><b class="neg">${money(v)}</b></div>`).join('')}
    <div class="row"><span><b style="color:var(--text)">Total des charges</b></span><b class="neg">${money(tot)}</b></div></div>
  <button class="btn ghost" data-go="${fid}|charges">Voir / ajouter des charges</button>`;
}
FABM.charges=f=>chargeForm(f.id);
Object.assign(NNM,{ setChm:v=>{ cur.chm=v; keepNav(); render(); }, setCd:v=>{ if(v){ cur.cd=v; keepNav(); render(); } } });
