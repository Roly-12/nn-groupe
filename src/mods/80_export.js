/* ===================== Export Excel ===================== */
async function exportXlsx(name,sheets){
  const bg=sheet(`<h3>Export Excel</h3><div class="preview" id="xst">Préparation du fichier…</div><div id="xbt"></div><button class="btn ghost" data-act="close">Fermer</button>`);
  try{
    await loadLib('xlsx.js','XLSX');
    const wb=XLSX.utils.book_new();
    sheets.forEach(sh=>{ const ws=XLSX.utils.aoa_to_sheet(sh.rows);
      ws['!cols']=sh.rows[0].map((_,i)=>({wch:Math.min(45,Math.max(8,...sh.rows.slice(0,200).map(r=>String(r[i]??'').length+2)))}));
      XLSX.utils.book_append_sheet(wb,ws,sh.n.slice(0,31)); });
    const buf=XLSX.write(wb,{type:'array',bookType:'xlsx',compression:true});
    const fn=name.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w -]+/g,' ').trim().replace(/\s+/g,'-')+'.xlsx';
    const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), file=new File([blob],fn,{type:blob.type}), url=URL.createObjectURL(blob);
    const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
    bg.querySelector('#xst').innerHTML=`Fichier prêt : <b>${esc(fn)}</b> (${sheets.map(s=>esc(s.n)+' : '+(s.rows.length-1)+' ligne(s)').join(', ')}).<br>Il s’ouvre avec Excel, Google Sheets ou WPS.`;
    bg.querySelector('#xbt').innerHTML=`${canShare?`<button class="btn" id="xsh">Partager / enregistrer</button>`:''}<a class="btn ${canShare?'ghost':''}" href="${url}" download="${esc(fn)}">Télécharger</a>`;
    if(canShare) bg.querySelector('#xsh').onclick=async()=>{ try{ await navigator.share({files:[file],title:fn}); }catch(e){ if(e.name!=='AbortError') toast('Partage impossible : utilisez « Télécharger »'); } };
  }catch(e){ bg.querySelector('#xst').textContent=e.message==='load'?'Le module Excel n’a pas pu être chargé (ouvrez l’application une fois avec Internet).':'Erreur : '+(e.message||e); }
}
const xd=v=>v?fdate(v):'';
const xn=v=>Math.round(+v||0);
function shLoans(){
  return {n:'Prêts',rows:[['N°','Site','Date','Client','Téléphone','Type','Montant prêté','Taux %','Total dû','Payé','Reste dû','Échéance','Statut','Jours de retard','Pénalités dues','Plafond dépassé'],
    ...S.inv.loans.slice().sort((a,b)=>(a.debut||'').localeCompare(b.debut||'')).map(L=>{ const st=loanState(L), c=clientOf(L);
      return [L.numero,siteOf(L),xd(L.debut),c.nom,c.tel||'',L.type==='gage'?'Avec gage':'Sans garantie',xn(L.montant),+L.taux||0,xn(st.total),xn(st.paid),xn(st.reste),xd(loanEch(L)),st.statut,st.jours||0,xn(penInfo(L).du),L.depassement?'Oui':'']; })]};
}
function shPays(){
  return {n:'Paiements',rows:[['Date','Reçu','Opération','Client','Prêt','Site','Montant','Mode'],
    ...S.inv.pays.slice().sort(byDate).map(p=>{ const L=loanById(p.loanId), c=L?clientOf(L):{nom:''}; return [xd(p.date),p.recu||'',OP_LBL[p.type]||p.type,c.nom,L?.numero||'',L?siteOf(L):'',xn(p.montant)*(p.type==='Décaissement'?-1:1),p.mode||'']; })]};
}
function shClients(){
  return {n:'Clients',rows:[['Nom','Téléphone','Pièce','N° pièce','Adresse','Profession','Prêts','Plafond conseillé'],
    ...S.data.nsinv.clients.map(c=>{ const p=plafondInfo(c.id); return [c.nom,c.tel||'',c.piece||'',c.pieceNum||'',c.adresse||'',c.profession||'',S.inv.loans.filter(L=>L.clientId===c.id).length,p?xn(p.max):'']; })]};
}
function shConvs(){
  return {n:'Investisseurs',rows:[['N°','Site','Date','Investisseur','Téléphone','Apport','Taux %','Échéance','Reste dû','Option'],
    ...S.inv.convs.map(C=>{ const st=convState(C); return [C.numero,siteOf(C),xd(C.date),C.nom,C.tel||'',xn(C.montant),+C.taux||0,xd(C.echeance),xn(st.reste),C.option||'']; })]};
}
function shCap(){
  return [{n:'Capital - contrats',rows:[['N°','Site','Agent','Téléphone','Capital','Début','Fin','Versé','Retard','Statut'],
    ...S.cap.contrats.map(C=>{ const st=capState(C), a=agentOf(C); return [C.numero,siteOf(C),a.nom,a.tel||'',xn(C.capital),xd(C.debut),xd(C.fin),xn(st.verse),xn(st.retard),st.statut]; })]},
    {n:'Capital - opérations',rows:[['Date','Reçu','Opération','Agent','Contrat','Montant','Mode'],
    ...S.cap.ops.slice().sort(byDate).map(o=>{ const C=capById(o.contratId); return [xd(o.date),o.recu||'',CAP_LBL[o.type]||o.type,C?agentOf(C).nom:'',C?.numero||'',xn(o.montant)*(CAP_OUT.includes(o.type)?-1:1),o.mode||'']; })]}];
}
function shTm(){
  return [{n:'Transport - contrats',rows:[['N°','Chauffeur','Téléphone','Moto','Type','Par jour','Début','Versé','Retard','Jours de retard','Statut'],
    ...S.tm.contrats.map(C=>{ const st=tmState(C), ch=tmChauffeur(C); return [C.numero,ch.nom,ch.tel||'',tmMoto(C).immat||'',C.type,xn(C.montant),xd(C.debut),xn(st.paid),xn(st.retard),st.joursRetard,st.statut]; })]},
    {n:'Transport - versements',rows:[['Date','Reçu','Chauffeur','Moto','Montant','Mode'],
    ...S.tm.vers.slice().sort(byDate).map(v=>{ const C=tmById(v.contratId); return [xd(v.date),v.recu||'',C?tmChauffeur(C).nom:'',C?tmMoto(C).immat:'',xn(v.montant),v.mode||'']; })]},
    {n:'Transport - motos',rows:[['Immatriculation','Marque','Site','État','Achat','Prix','Fin assurance','Fin vignette'],
    ...S.data.nntrans.motos.map(m=>[m.immat||'',m.marque||'',m.site||'',m.etat||'',xd(m.achat),xn(m.prix),xd(m.assurance),xd(m.vignette)])]}];
}
function shIm(){
  return [{n:'Immobilier - baux',rows:[['N°','Bien','Locataire','Téléphone','Loyer','Jour','Début','Caution','Encaissé','Impayé','Mois impayés','Statut'],
    ...S.im.baux.map(B=>{ const st=imState(B), l=imLocataire(B); return [B.numero,imBien(B).titre,l.nom,l.tel||'',xn(B.loyer),+B.jour||5,xd(B.debut),xn(B.caution),xn(st.paid),xn(st.impaye),st.moisRetard,st.statut]; })]},
    {n:'Immobilier - loyers',rows:[['Date','Quittance','Mois','Locataire','Bien','Montant','Mode'],
    ...S.im.loyers.slice().sort(byDate).map(p=>{ const B=imById(p.bailId); return [xd(p.date),p.recu||'',fmtYM(p.mois),B?imLocataire(B).nom:'',B?imBien(B).titre:'',xn(p.montant),p.mode||'']; })]}];
}
function shCharges(fid){
  return {n:'Charges',rows:[['Date','Filiale','Catégorie','Libellé','Moto / bien','Site','Montant','Payé par','Saisi par'],
    ...S.charges.filter(c=>!fid||c.fil===fid).slice().sort(byDate).map(c=>[xd(c.date),F_(c.fil)?.name||'',c.categorie,c.libelle||'',chargeObjLbl(c),c.site||'',xn(c.montant),c.mode||'',c.by||''])]};
}
function shCaisse(prefix){
  return {n:'Caisse',rows:[['Date','Filiale','Site','Compte','Libellé','Entrée','Sortie'],
    ...caisseMvts().filter(x=>x.d.startsWith(prefix)).sort((a,b)=>a.d.localeCompare(b.d)).map(x=>[xd(x.d),F_(x.fil)?.short||'Groupe',x.site,x.compte,x.l,x.s>0?xn(x.v):'',x.s<0?xn(x.v):''])]};
}
function shBilans(year){
  const subs=FILIALES.filter(f=>f.id!=='groupe'), months=[...Array(12)].map((_,i)=>year+'-'+pad(i+1));
  const head=['Mois',...subs.flatMap(f=>[f.short+' entrées',f.short+' sorties']),'Groupe entrées','Groupe sorties','Groupe solde'];
  const rows=months.map(ym=>{ const fl=subs.map(f=>flux(f,ym)), i=fl.reduce((s,x)=>s+x.inc,0), e=fl.reduce((s,x)=>s+x.exp,0); return [fmtYM(ym),...fl.flatMap(x=>[xn(x.inc),xn(x.exp)]),xn(i),xn(e),xn(i-e)]; });
  const tot=['TOTAL '+year,...head.slice(1).map((_,k)=>rows.reduce((s,r)=>s+(+r[k+1]||0),0))];
  const det=[['Filiale','Poste','Sens',year]];
  subs.forEach(f=>flux(f,String(year)).parts.forEach(p=>det.push([f.name,p.l,p.s>0?'Entrée':'Sortie',xn(p.v)])));
  return [{n:'Bilan '+year,rows:[head,...rows,tot]},{n:'Bilan détaillé '+year,rows:det}];
}
function shLog(){
  return {n:'Journal',rows:[['Date','Heure','Par','Action','Filiale','Élément','Détail'],
    ...S.log.slice().reverse().map(e=>{ const d=new Date(e.t); return [fdate(isoOf(d)),d.toTimeString().slice(0,5),e.by||'',{ajout:'Ajout',modif:'Modification',suppr:'Suppression',restau:'Restauration',import:'Import',note:'Note'}[e.a]||e.a,F_(e.f)?.short||'Groupe',e.l||'',(e.c||[]).map(c=>`${c[0]} : ${c[1]??''} → ${c[2]??''}`).join(' ; ')]; })]};
}
function viewExport(){
  cur.xy??=String(new Date().getFullYear());
  const years=[...new Set([String(new Date().getFullYear()),...S.inv.pays.map(p=>(p.date||'').slice(0,4)),...S.tm.vers.map(v=>(v.date||'').slice(0,4)),...S.im.loyers.map(p=>(p.date||'').slice(0,4))].filter(y=>/^\d{4}$/.test(y)))].sort().reverse();
  const B=(a,l,s,arg)=>`<button class="card item" data-act="${a}" ${arg?`data-arg="${arg}"`:''}><div class="ic">${svg('list',20)}</div><div class="tx"><div class="t">${l}</div><div class="s">${s}</div></div></button>`;
  return `<div class="card" style="font-size:14px;line-height:1.5;margin-bottom:6px">Fichiers Excel (.xlsx) à ouvrir avec Excel, Google Sheets ou WPS, à envoyer au comptable ou à archiver.</div>
  <button class="btn" data-act="xlsxAll">Tout exporter (un onglet par sujet)</button>
  <h2 class="sec">N&N Investissements</h2><div class="list">
    ${B('xlsxLoans','Prêts',S.inv.loans.length+' prêt(s), avec reste dû, retard et pénalités')}${B('xlsxPays','Paiements',S.inv.pays.length+' opération(s)')}
    ${B('xlsxClients','Clients',S.data.nsinv.clients.length+' client(s) avec plafond conseillé')}${B('xlsxConvs','Investisseurs',S.inv.convs.length+' convention(s)')}</div>
  <h2 class="sec">Autres filiales</h2><div class="list">
    ${B('xlsxCap','N&N Capital','Contrats et opérations')}${B('xlsxTm','N&N Transport','Contrats, versements et motos')}${B('xlsxIm','N&N Immobilier','Baux et loyers')}${B('xlsxPa','N&N Participations','Placements et retours')}${B('xlsxCharges','Charges','Toutes les filiales')}</div>
  <h2 class="sec">Bilans et caisse</h2>
  <div class="field"><select aria-label="Année" onchange="NN.setXy(this.value)">${years.map(y=>`<option ${y===cur.xy?'selected':''}>${y}</option>`).join('')}</select></div>
  <div class="list">${B('xlsxBilans','Bilans '+cur.xy,'Entrées et sorties mois par mois, par filiale')}${B('xlsxCaisseY','Journal de caisse '+cur.xy,'Tous les mouvements d’argent')}${B('xlsxLog','Journal des modifications','Qui a fait quoi, et quand')}</div>`;
}
Object.assign(ACTM,{
  xlsxLoans:()=>exportXlsx('NN-Prets-'+todayISO(),[shLoans()]),
  xlsxPays:()=>exportXlsx('NN-Paiements-'+todayISO(),[shPays()]),
  xlsxClients:()=>exportXlsx('NN-Clients-'+todayISO(),[shClients()]),
  xlsxConvs:()=>exportXlsx('NN-Investisseurs-'+todayISO(),[shConvs()]),
  xlsxCap:()=>exportXlsx('NN-Capital-'+todayISO(),shCap()),
  xlsxTm:()=>exportXlsx('NN-Transport-'+todayISO(),shTm()),
  xlsxIm:()=>exportXlsx('NN-Immobilier-'+todayISO(),shIm()),
  xlsxCharges:fid=>exportXlsx('NN-Charges'+(fid?'-'+F_(fid).short:'')+'-'+todayISO(),[shCharges(fid)]),
  xlsxCaisse:()=>{ const m=(cur.cd||todayISO()).slice(0,7); exportXlsx('NN-Caisse-'+m,[shCaisse(m)]); },
  xlsxCaisseY:()=>exportXlsx('NN-Caisse-'+cur.xy,[shCaisse(cur.xy)]),
  xlsxBilans:y=>{ y=y&&/^\d{4}$/.test(y)?y:cur.xy||String(new Date().getFullYear()); exportXlsx('NN-Bilans-'+y,shBilans(y)); },
  xlsxLog:()=>exportXlsx('NN-Journal-'+todayISO(),[shLog()]),
  xlsxAll:()=>exportXlsx('NN-Groupe-complet-'+todayISO(),[shLoans(),shPays(),shClients(),shConvs(),...shCap(),...shTm(),...shIm(),...shPa(),shCharges(),shCaisse(''),...shBilans(cur.xy||String(new Date().getFullYear())),shLog()]),
});
Object.assign(NNM,{ setXy:v=>{ cur.xy=v; keepNav(); render(); } });
