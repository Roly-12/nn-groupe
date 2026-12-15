/* ===================== Comptabilité (plan comptable SYSCOHADA révisé) ===================== */
// Écritures en partie double générées automatiquement à partir des opérations (comptabilité d'encaissement).
const PCG={
  '1011':'Capital social','4621':'Associés, comptes courants','1681':'Fonds reçus des investisseurs partenaires','1651':'Cautions reçues des locataires','1652':'Cautions reçues des chauffeurs',
  '2451':'Matériel de transport (motos)','2741':'Prêts accordés aux clients','4711':'Capital confié aux agents (N&N Capital)','4191':'Clients, trop-perçus','5851':'Virements de fonds (entre sites et comptes)',
  '5711':'Caisse Pointe-Noire','5712':'Caisse Brazzaville','5211':'Banque','5511':'Mobile Money',
  '6042':'Carburant','6047':'Pièces détachées','6051':'Eau et électricité','6055':'Fournitures de bureau','6181':'Transports et déplacements','6221':'Loyers des bureaux','6241':'Entretien et réparations',
  '6251':'Assurances','6281':'Communication (téléphone, internet)','6311':'Frais bancaires et Mobile Money','6324':'Commissions et honoraires','6325':'Primes versées aux agents (N&N Capital)',
  '6371':'Gardiennage','6411':'Impôts et taxes','6612':'Salaires','6711':'Rémunération des investisseurs partenaires','6581':'Charges diverses (amendes, autres)',
  '7061':'Versements des chauffeurs (location de motos)','7062':'Loyers encaissés','7063':'Frais de dossier','7064':'Versements des agents (N&N Capital)',
  '2661':'Placements dans d’autres structures (N&N Participations)','6541':'Pertes sur placements','6328':'Frais liés aux placements','7721':'Bénéfices reçus des placements',
  '7711':'Intérêts des prêts','7781':'Pénalités de retard','7581':'Produits divers',
};
const CH_CPT={'Loyer du bureau':'6221','Salaires':'6612','Commissions des agents':'6324','Transport / déplacements':'6181','Communication (crédit, internet)':'6281','Fournitures':'6055',
  'Impôts et taxes':'6411','Frais bancaires / Mobile Money':'6311','Carburant':'6042','Entretien / réparation':'6241','Pièces détachées':'6047','Assurance':'6251',
  'Vignette / taxes / stationnement':'6411','Amendes':'6581','Travaux':'6241','Entretien / réparations':'6241','Eau / électricité':'6051','Impôt foncier / taxes':'6411',
  'Gardiennage':'6371','Commission d’agence':'6324','Déplacements / visites':'6181','Frais juridiques / notaire':'6324'};
const treso=(mode,site)=>{ const c=compteOf(mode); return c==='Banque'?'5211':c==='Mobile Money'?'5511':(site||defSite())==='Brazzaville'?'5712':'5711'; };
const JRN={'5711':'CPN','5712':'CBZ','5211':'BQ','5511':'MM'};
function comptaEcritures(){
  const E=[]; let n=0;
  // e(date, pièce, libellé, filiale, [[compte, débit, crédit], …])
  const e=(d,pc,lib,fil,L)=>{ if(!d) return; L=L.filter(l=>Math.round(l[1]||0)||Math.round(l[2]||0)); if(!L.length) return; n++;
    const tr=L.find(l=>/^5[257]/.test(l[0])); L.forEach(([c,db,cr])=>E.push({n,d:d.slice(0,10),j:tr?JRN[tr[0]]||'OD':'OD',pc:pc||'',lib,fil,c,db:Math.round(db||0),cr:Math.round(cr||0)})); };
  S.inv.loans.forEach(L=>{ const c=clientOf(L), site=siteOf(L), al=new Map(allocPays(L).map(a=>[a.p.id,a]));
    S.inv.pays.filter(p=>p.loanId===L.id).forEach(p=>{ const v=+p.montant||0, t=treso(p.mode,site), lb=(OP_LBL[p.type]||p.type)+' — '+c.nom+' ('+L.numero+')';
      if(p.type==='Décaissement') e(p.date,p.recu,lb,'nsinv',[['2741',v,0],[t,0,v]]);
      else if(p.type==='Remboursement'){ const a=al.get(p.id)||{it:0,cap:v}, it=Math.round(a.it), cap=v-it; e(p.date,p.recu,lb,'nsinv',[[t,v,0],['2741',0,cap],['7711',0,it]]); }
      else if(p.type==='Frais') e(p.date,p.recu,lb,'nsinv',[[t,v,0],['7063',0,v]]);
      else if(p.type==='Pénalité') e(p.date,p.recu,lb,'nsinv',[[t,v,0],['7781',0,v]]); }); });
  S.inv.imv.forEach(m=>{ const C=S.inv.convs.find(x=>x.id===m.convId); if(!C) return; const v=+m.montant||0, t=treso(m.mode,siteOf(C)), lb=m.type+' — '+C.nom+' ('+C.numero+')';
    if(m.type==='Apport') e(m.date,m.recu,lb,'nsinv',[[t,v,0],['1681',0,v]]);
    else if(m.type==='Rémunération versée') e(m.date,m.recu,lb,'nsinv',[['6711',v,0],[t,0,v]]);
    else if(PAYOUT.includes(m.type)){ // remboursement ou retrait : la part au-delà de l'apport est la rémunération
      const dejaRendu=sum(S.inv.imv.filter(x=>x.convId===C.id&&PAYOUT.includes(x.type)&&x.type!=='Rémunération versée'&&(x.date<m.date||(x.date===m.date&&(x.cree||'')<(m.cree||'')))),'montant');
      const cap=Math.max(0,Math.min(v,(+C.montant||0)-dejaRendu)), rem=v-cap; e(m.date,m.recu,lb,'nsinv',[['1681',cap,0],['6711',rem,0],[t,0,v]]); } });
  S.inv.transfers.forEach(T=>{ const o=trOrigin(T), d=o==='Pointe-Noire'?'Brazzaville':'Pointe-Noire', v=+T.montant||0, f=+T.frais||0;
    e(T.date,T.numero,'Transfert envoyé vers '+d,'nsinv',[['5851',v,0],['6311',f,0],[treso(T.mode,o),0,v+f]]);
    if(T.recuLe){ const r=T.montantRecu!==''&&T.montantRecu!=null?+T.montantRecu:v; e(T.recuLe,T.numero,'Transfert reçu de '+o,'nsinv',[[treso(T.mode,d),r,0],['5851',0,r]]); } });
  S.cap.ops.forEach(op=>{ const C=capById(op.contratId); if(!C) return; const v=+op.montant||0, t=treso(op.mode,siteOf(C)), lb=(CAP_LBL[op.type]||op.type)+' — '+agentOf(C).nom;
    const k={'Versement':[[t,v,0],['7064',0,v]],'Capital confié':[['4711',v,0],[t,0,v]],'Capital restitué':[[t,v,0],['4711',0,v]],'Prime mensuelle':[['6325',v,0],[t,0,v]],'Prime de fin de contrat':[['6325',v,0],[t,0,v]]}[op.type];
    if(k) e(op.date,op.recu,lb,'nncap',k); });
  S.data.nncap.transactions.forEach(x=>{ const v=+x.montant||0, t=treso(x.mode); e(x.date,x.recu,x.libelle||'Opération diverse','nncap',x.sens==='Sortie'?[['6581',v,0],[t,0,v]]:[[t,v,0],['7581',0,v]]); });
  S.tm.vers.forEach(v=>{ const C=tmById(v.contratId), m=+v.montant||0; e(v.date,v.recu,'Versement — '+(C?tmChauffeur(C).nom:''),'nntrans',[[treso(v.mode,C?.site),m,0],['7061',0,m]]); });
  S.tm.contrats.forEach(C=>{ const n=tmChauffeur(C).nom;
    e(C.debut,C.numero,'Caution reçue — '+n,'nntrans',[[treso(C.modeCaution,C.site),+C.caution||0,0],['1652',0,+C.caution||0]]);
    if(C.cautionRendue) e(C.finLe,C.numero,'Caution rendue — '+n,'nntrans',[['1652',+C.cautionRendue,0],[treso('Espèces',C.site),0,+C.cautionRendue]]); });
  S.data.nntrans.motos.forEach(m=>e(m.achat,m.immat,'Achat de la moto '+(m.immat||''),'nntrans',[['2451',+m.prix||0,0],[treso('Espèces',m.site),0,+m.prix||0]]));
  S.im.loyers.forEach(p=>{ const B=imById(p.bailId), v=+p.montant||0; e(p.date,p.recu,'Loyer '+fmtYM(p.mois)+' — '+(B?imLocataire(B).nom:''),'nnimmo',[[treso(p.mode,B?imSite(B):''),v,0],['7062',0,v]]); });
  S.im.baux.forEach(B=>{ const n=imLocataire(B).nom;
    e(B.debut,B.numero,'Caution reçue — '+n,'nnimmo',[[treso(B.modeCaution,imSite(B)),+B.caution||0,0],['1651',0,+B.caution||0]]);
    if(B.cautionRendue) e(B.finLe,B.numero,'Caution rendue — '+n,'nnimmo',[['1651',+B.cautionRendue,0],[treso('Espèces',imSite(B)),0,+B.cautionRendue]]); });
  S.pa.placements.forEach(P=>{ let inv=0, rec=0;
    S.pa.mvts.filter(m=>m.placementId===P.id).sort(byDate).forEach(m=>{ const v=+m.montant||0, t=treso(m.mode,P.site), lb=(PA_LBL[m.type]||m.type)+' — '+P.structure;
      if(m.type==='Mise de fonds'||m.type==='Apport complémentaire'){ inv+=v; e(m.date,m.recu,lb,'nnpart',[['2661',v,0],[t,0,v]]); }
      else if(m.type==='Frais') e(m.date,m.recu,lb,'nnpart',[['6328',v,0],[t,0,v]]);
      else if(m.type==='Bénéfice reçu') e(m.date,m.recu,lb,'nnpart',[[t,v,0],['7721',0,v]]);
      else if(m.type==='Capital récupéré'){ const cap=Math.max(0,Math.min(v,inv-rec)); rec+=cap; e(m.date,m.recu,lb,'nnpart',[[t,v,0],['2661',0,cap],['7721',0,v-cap]]); } });
    if(P.closLe&&+P.perte>0){ const p=Math.min(+P.perte,Math.max(0,inv-rec)); e(P.closLe,P.numero,'Perte sur placement — '+P.structure,'nnpart',[['6541',p,0],['2661',0,p]]); } });
  S.charges.forEach(c=>{ const v=+c.montant||0; e(c.date,'',(c.libelle||c.categorie)+(chargeObjLbl(c)?' — '+chargeObjLbl(c):''),c.fil,[[CH_CPT[c.categorie]||'6581',v,0],[treso(c.mode,c.site),0,v]]); });
  S.caisse.mvts.forEach(m=>{ const v=+m.montant||0, t=treso(m.compte,m.site);
    if(m.pair) e(m.date,'',m.libelle||'Virement interne',m.fil||'groupe',m.sens==='Sortie'?[['5851',v,0],[t,0,v]]:[[t,v,0],['5851',0,v]]);
    else e(m.date,'',m.libelle||'Mouvement de caisse',m.fil||'groupe',m.sens==='Sortie'?[['4621',v,0],[t,0,v]]:[[t,v,0],['4621',0,v]]); });
  return E.sort((a,b)=>a.d.localeCompare(b.d)||a.n-b.n);
}
const cptCls=c=>+String(c)[0];
function comptaFiltre(E){ const y=cur.cy, f=cur.cfil; return E.filter(x=>(f==='Tous'||x.fil===f)&&(!y||x.d<=y+'-12-31')); }
function comptaBalance(E,from,to){
  const B={}; E.forEach(x=>{ if(x.d>to) return; const o=B[x.c]??={c:x.c,ad:0,ac:0,pd:0,pc:0};
    // Les comptes de charges et de produits repartent de zéro chaque année
    if(x.d<from){ if(cptCls(x.c)<6){ o.ad+=x.db; o.ac+=x.cr; } } else { o.pd+=x.db; o.pc+=x.cr; } });
  return Object.values(B).map(o=>({...o,sd:o.ad+o.pd,sc:o.ac+o.pc,solde:(o.ad+o.pd)-(o.ac+o.pc)})).filter(o=>o.sd||o.sc).sort((a,b)=>a.c.localeCompare(b.c));
}
function comptaEtats(){
  const y=cur.cy, E=comptaFiltre(comptaEcritures()), bal=comptaBalance(E,y+'-01-01',y+'-12-31');
  const prod=bal.filter(o=>cptCls(o.c)===7).map(o=>({c:o.c,v:o.pc-o.pd})), chg=bal.filter(o=>cptCls(o.c)===6).map(o=>({c:o.c,v:o.pd-o.pc}));
  const P=prod.reduce((s,x)=>s+x.v,0), C=chg.reduce((s,x)=>s+x.v,0), res=P-C;
  const actif=bal.filter(o=>[2,4,5].includes(cptCls(o.c))&&o.solde>0).map(o=>({c:o.c,v:o.solde}));
  const passif=bal.filter(o=>[1,4,5].includes(cptCls(o.c))&&o.solde<0).map(o=>({c:o.c,v:-o.solde}));
  // Résultats des années précédentes (report à nouveau)
  const ran=comptaBalance(E,'0000-01-01',(+y-1)+'-12-31').filter(o=>cptCls(o.c)>=6).reduce((s,o)=>s+(o.sc-o.sd),0);
  return {E,bal,prod,chg,P,C,res,actif,passif,ran,TA:actif.reduce((s,x)=>s+x.v,0),TP:passif.reduce((s,x)=>s+x.v,0)+res+ran};
}
const cptL=c=>`${c} — ${PCG[c]||c}`;
function viewCompta(){
  cur.cy??=String(new Date().getFullYear()); cur.cfil??='Tous'; cur.ct??='resultat';
  const X=comptaEtats(), yE=X.E.filter(x=>x.d.startsWith(cur.cy));
  const years=[...new Set([String(new Date().getFullYear()),...comptaEcritures().map(x=>x.d.slice(0,4))])].sort().reverse();
  const T=[['resultat','Compte de résultat'],['bilan','Bilan'],['balance','Balance'],['journal','Journal'],['grandlivre','Grand livre']];
  const tbl=(rows,tot)=>`<div class="card">${rows.map(r=>`<div class="row"><span>${esc(cptL(r.c))}</span><b>${money(r.v)}</b></div>`).join('')||'<div class="empty" style="padding:8px">Rien</div>'}${tot}</div>`;
  let body='';
  if(cur.ct==='resultat') body=`<h2 class="sec">Produits (classe 7)</h2>${tbl(X.prod,`<div class="row"><span><b style="color:var(--text)">Total des produits</b></span><b class="pos">${money(X.P)}</b></div>`)}
    <h2 class="sec">Charges (classe 6)</h2>${tbl(X.chg,`<div class="row"><span><b style="color:var(--text)">Total des charges</b></span><b class="neg">${money(X.C)}</b></div>`)}
    <div class="card kpi" style="margin-top:10px"><div class="l">Résultat net comptable ${esc(cur.cy)} (produits − charges)</div><div class="v" style="color:${X.res<0?'var(--red)':'var(--ok)'}">${money(X.res)}</div></div>`;
  else if(cur.ct==='bilan') body=`<h2 class="sec">Actif au 31/12/${esc(cur.cy)}</h2>${tbl(X.actif,`<div class="row"><span><b style="color:var(--text)">Total actif</b></span><b>${money(X.TA)}</b></div>`)}
    <h2 class="sec">Passif au 31/12/${esc(cur.cy)}</h2>${tbl(X.passif,`<div class="row"><span>Report à nouveau (années précédentes)</span><b>${money(X.ran)}</b></div><div class="row"><span>Résultat de l’exercice</span><b class="${X.res<0?'neg':'pos'}">${money(X.res)}</b></div><div class="row"><span><b style="color:var(--text)">Total passif</b></span><b>${money(X.TP)}</b></div>`)}
    ${Math.abs(X.TA-X.TP)>=1?`<div class="warnbox">Écart actif/passif : ${money(X.TA-X.TP)}. Un compte de trésorerie est sans doute négatif : saisissez le solde de départ des caisses (Groupe › Caisse › Mouvement manuel).</div>`:'<div class="card" style="font-size:13px;color:var(--ok)">✅ Bilan équilibré</div>'}`;
  else if(cur.ct==='balance') body=`<div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Compte</th><th>Intitulé</th><th>Débit</th><th>Crédit</th><th>Solde</th></tr></thead><tbody>
    ${X.bal.map(o=>`<tr data-act="cptOpen" data-arg="${o.c}" style="cursor:pointer"><td>${o.c}</td><td style="text-align:left">${esc(PCG[o.c]||'')}</td><td>${num(o.sd)}</td><td>${num(o.sc)}</td><td class="${o.solde<0?'neg':''}">${num(Math.abs(o.solde))} ${o.solde<0?'C':'D'}</td></tr>`).join('')}
    <tr class="tot"><td colspan="2">TOTAL</td><td>${num(X.bal.reduce((s,o)=>s+o.sd,0))}</td><td>${num(X.bal.reduce((s,o)=>s+o.sc,0))}</td><td></td></tr></tbody></table></div>`;
  else if(cur.ct==='journal') body=`<p style="font-size:13px;color:var(--muted);margin:4px">${yE.length} ligne(s) en ${esc(cur.cy)}. Les 300 dernières sont affichées ; l’export Excel contient tout.</p>
    <div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Date</th><th>Jnl</th><th>Pièce</th><th>Compte</th><th>Libellé</th><th>Débit</th><th>Crédit</th></tr></thead><tbody>
    ${yE.slice(-300).map(x=>`<tr><td>${fdate(x.d)}</td><td>${x.j}</td><td>${esc(x.pc)}</td><td>${x.c}</td><td style="text-align:left">${esc(x.lib)}</td><td>${x.db?num(x.db):''}</td><td>${x.cr?num(x.cr):''}</td></tr>`).join('')}</tbody></table></div>`;
  else body=`<div class="list">${X.bal.map(o=>`<button class="card item" data-act="cptOpen" data-arg="${o.c}"><div class="tx"><div class="t">${esc(cptL(o.c))}</div><div class="s">Débit ${money(o.sd)} · Crédit ${money(o.sc)}</div></div><div class="r ${o.solde<0?'neg':''}">${money(Math.abs(o.solde))}<div class="s">${o.solde<0?'créditeur':'débiteur'}</div></div></button>`).join('')}</div>`;
  return `<div class="card" style="font-size:13px;color:var(--muted);margin-bottom:10px">Comptabilité tenue automatiquement selon le plan comptable <b>SYSCOHADA révisé</b> (OHADA, Congo) : chaque prêt, paiement, versement, loyer et charge passe en écritures. Faites valider le plan de comptes et la clôture annuelle par votre expert-comptable.</div>
  <div class="filters">${['Tous',...FILIALES.filter(f=>f.id!=='groupe').map(f=>f.id)].map(f=>`<button class="${cur.cfil===f?'on':''}" data-act="cfil" data-arg="${f}">${f==='Tous'?'Tout le groupe':esc(F_(f).short)}</button>`).join('')}</div>
  <div class="field"><select aria-label="Exercice" onchange="NN.setCy(this.value)">${years.map(y=>`<option ${y===cur.cy?'selected':''}>${y}</option>`).join('')}</select></div>
  <div class="filters">${T.map(([k,l])=>`<button class="${cur.ct===k?'on':''}" data-act="ct" data-arg="${k}">${l}</button>`).join('')}</div>
  ${body}
  <div class="btn2"><button class="btn ghost" data-act="comptaPdf">PDF (états)</button><button class="btn ghost" data-act="comptaXlsx">Excel (tout)</button></div>`;
}
function comptaPdfHTML(){
  const X=comptaEtats(), y=cur.cy, fl=cur.cfil==='Tous'?'N&N GROUPE (toutes filiales)':F_(cur.cfil).name.toUpperCase();
  const L=a=>a.map(r=>[r.c,esc(PCG[r.c]||''),num(r.v)]);
  return `<div class="pd">${pdHead(fl,'États financiers '+y+' — SYSCOHADA')}
    <div class="pd-bar"><span>COMPTE DE RÉSULTAT — EXERCICE ${y}</span><span>Montants en ${esc(S.settings.currency)}</span></div>
    <div class="pd-sec">Produits</div>${pdTable(['Compte','Intitulé','Montant'],[...L(X.prod),{cls:'tot',c:['','<b>Total produits</b>',num(X.P)]}],[2])}
    <div class="pd-sec">Charges</div>${pdTable(['Compte','Intitulé','Montant'],[...L(X.chg),{cls:'tot',c:['','<b>Total charges</b>',num(X.C)]}],[2])}
    <div class="pd-tot"><span>RÉSULTAT NET</span><b>${money(X.res)}</b></div>
    <div class="pd-bar"><span>BILAN AU 31/12/${y}</span><span></span></div>
    <div class="pd-sec">Actif</div>${pdTable(['Compte','Intitulé','Montant'],[...L(X.actif),{cls:'tot',c:['','<b>Total actif</b>',num(X.TA)]}],[2])}
    <div class="pd-sec">Passif</div>${pdTable(['Compte','Intitulé','Montant'],[...L(X.passif),['','Report à nouveau',num(X.ran)],['','Résultat de l’exercice',num(X.res)],{cls:'tot',c:['','<b>Total passif</b>',num(X.TP)]}],[2])}
    <p class="pd-note">États établis automatiquement par l’application à partir des opérations enregistrées (comptabilité d’encaissement). À faire valider par l’expert-comptable.</p>
    ${pdFoot()}</div>`;
}
Object.assign(ACTM,{
  cfil:v=>{ cur.cfil=v; keepNav(); render(); }, ct:v=>{ cur.ct=v; keepNav(); render(); },
  cptOpen:c=>{ const E=comptaFiltre(comptaEcritures()).filter(x=>x.c===c&&x.d.startsWith(cur.cy)); let s=0;
    sheet(`<h3>${esc(cptL(c))}</h3><p style="font-size:13px;color:var(--muted)">Exercice ${esc(cur.cy)} · ${E.length} mouvement(s)</p>
      <div class="card scroll" style="padding:8px 10px"><table class="tbl"><thead><tr><th>Date</th><th>Libellé</th><th>Débit</th><th>Crédit</th><th>Solde</th></tr></thead><tbody>
      ${E.map(x=>{ s+=x.db-x.cr; return `<tr><td>${fdate(x.d)}</td><td style="text-align:left">${esc(x.lib)}</td><td>${x.db?num(x.db):''}</td><td>${x.cr?num(x.cr):''}</td><td>${num(s)}</td></tr>`; }).join('')}</tbody></table></div>`); },
  comptaPdf:()=>printDoc(comptaPdfHTML(),'Etats financiers '+cur.cy),
  comptaXlsx:()=>{ const X=comptaEtats(), y=cur.cy;
    exportXlsx('NN-Comptabilite-'+y+(cur.cfil!=='Tous'?'-'+F_(cur.cfil).short:''),[
      {n:'Journal',rows:[['N°','Date','Journal','Pièce','Compte','Intitulé du compte','Libellé','Filiale','Débit','Crédit'],...X.E.filter(x=>x.d.startsWith(y)).map(x=>[x.n,fdate(x.d),x.j,x.pc,x.c,PCG[x.c]||'',x.lib,F_(x.fil)?.short||'Groupe',x.db,x.cr])]},
      {n:'Balance',rows:[['Compte','Intitulé','Débit','Crédit','Solde débiteur','Solde créditeur'],...X.bal.map(o=>[o.c,PCG[o.c]||'',o.sd,o.sc,o.solde>0?o.solde:0,o.solde<0?-o.solde:0])]},
      {n:'Compte de résultat',rows:[['Compte','Intitulé','Montant'],['','PRODUITS',''],...X.prod.map(r=>[r.c,PCG[r.c],r.v]),['','Total produits',X.P],['','CHARGES',''],...X.chg.map(r=>[r.c,PCG[r.c],r.v]),['','Total charges',X.C],['','RÉSULTAT NET',X.res]]},
      {n:'Bilan',rows:[['Compte','Intitulé','Montant'],['','ACTIF',''],...X.actif.map(r=>[r.c,PCG[r.c],r.v]),['','Total actif',X.TA],['','PASSIF',''],...X.passif.map(r=>[r.c,PCG[r.c],r.v]),['','Report à nouveau',X.ran],['','Résultat',X.res],['','Total passif',X.TP]]},
      {n:'Plan de comptes',rows:[['Compte','Intitulé'],...Object.entries(PCG)]}]); },
});
Object.assign(NNM,{ setCy:v=>{ cur.cy=v; keepNav(); render(); } });
