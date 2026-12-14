/* ===================== Utilisateurs et droits ===================== */
// Fondateurs : tous les droits (mêmes adresses que dans les règles Firestore).
const FOUNDERS=['exauceroly12@gmail.com','yannnsoungani@gmail.com'];
const ROLES={admin:'Fondateur (tous les droits)',gestion:'Gérant (tout sauf les utilisateurs)',saisie:'Agent de saisie (ajoute et modifie, ne supprime pas)',lecture:'Consultation seulement'};
const ROLE={acl:null};
try{ ROLE.acl=JSON.parse(localStorage.getItem('nn.acl')||'null'); }catch(e){}
function myRole(){
  const email=(typeof SY!=='undefined'&&SY.user?.email)||'';
  if(!email) return {role:'admin',fil:null};                      // utilisation locale, sans compte
  if(FOUNDERS.includes(email.toLowerCase())) return {role:'admin',fil:null};
  const a=ROLE.acl, k=email.toLowerCase();
  if(a&&a.emails?.includes(k)) return {role:a.roles?.[k]||'lecture',fil:a.fil?.[k]?.length?a.fil[k]:null,nom:a.noms?.[k]};
  return {role:'aucun',fil:[]};
}
const isAdmin=()=>myRole().role==='admin';
const canManage=()=>['admin','gestion'].includes(myRole().role);
const canWrite=()=>['admin','gestion','saisie'].includes(myRole().role);
const canDelete=()=>canManage();
const filOk=fid=>{ const r=myRole(); return fid==='groupe'||!r.fil||r.fil.includes(fid); };
const GROUPE_MENUS={bilan:canManage,caisse:canManage,objectifs:canManage,journal:canManage,corbeille:canManage,export:canManage,compta:canManage};
const menuOk=(f,m)=>f.id!=='groupe'||!GROUPE_MENUS[m.id]||GROUPE_MENUS[m.id]();
async function aclLoad(){
  if(!SY.db||!SY.user) return;
  try{ const s=await FB.getDoc(FB.doc(SY.db,'acl','main')); ROLE.acl=s.exists()?s.data():null; }
  catch(e){ if(!FOUNDERS.includes((SY.user.email||'').toLowerCase())) ROLE.acl=null; }
  localStorage.setItem('nn.acl',JSON.stringify(ROLE.acl)); roleApply();
}
function roleApply(){
  const r=myRole().role; document.body.dataset.role=r;
  if(!filOk(cur.f)){ cur.f='groupe'; }
}
// Bloque localement ce que le rôle n'autorise pas (le serveur le refuse aussi)
function roleGuard(){
  const r=myRole().role; if(r==='admin'||r==='gestion'||!AUD.ready) return true;
  const N=auditMap(), O=AUD.snap; let blocked=0;
  const arr=p=>getP(p), put=(p,x)=>{ const a=arr(p); if(!a) return; const i=a.findIndex(z=>z.id===x.id); if(i>=0) a[i]=x; else a.push(x); };
  if(r==='saisie'){ O.forEach((j,id)=>{ if(!N.has(id)){ const p=id.slice(0,id.indexOf('~')); put(p,JSON.parse(j)); blocked++; } });
    if(blocked){ toast('Suppression réservée aux fondateurs et aux gérants'); render(); } return true; }
  // lecture seule ou compte non autorisé : on annule tout
  N.forEach((j,id)=>{ if(O.get(id)!==j){ const p=id.slice(0,id.indexOf('~')), o=O.get(id); if(o) put(p,JSON.parse(o)); else { const a=arr(p); const k=id.slice(id.indexOf('~')+1); if(a){ const i=a.findIndex(z=>z.id===k); if(i>=0) a.splice(i,1); } } blocked++; } });
  O.forEach((j,id)=>{ if(!N.has(id)){ put(id.slice(0,id.indexOf('~')),JSON.parse(j)); blocked++; } });
  if(blocked){ toast(r==='lecture'?'Compte en consultation seulement : modification annulée':'Compte non autorisé'); setTimeout(()=>{ closeAll(); render(); },10); }
  return false;
}
// Documents que ce rôle peut envoyer au serveur
function roleCanPush(id,del){
  const r=myRole().role; if(r==='admin'||r==='gestion') return true;
  if(r!=='saisie') return false;
  if(['meta~config','meta~company','meta~contacts'].includes(id)) return false;
  if(del&&!/^(log|trash|pres)~/.test(id)) return false;
  return true;
}
function usersHTML(){
  const a=ROLE.acl||{emails:[]};
  return `<div class="card" style="font-size:14px;line-height:1.5;margin-bottom:8px">Donnez un accès à vos employés, avec des droits limités. L’employé crée son compte depuis l’écran de connexion (« Créer mon compte employé »), confirme son e-mail, puis vous l’ajoutez ici.</div>
  <div class="list">${FOUNDERS.map(e=>`<div class="card item" style="cursor:default"><div class="ic">${svg('user',20)}</div><div class="tx"><div class="t">${esc(e)}</div><div class="s">${ROLES.admin}</div></div></div>`).join('')}
  ${a.emails.map(e=>`<button class="card item" data-act="userEdit" data-arg="${esc(e)}"><div class="ic">${svg('user',20)}</div><div class="tx"><div class="t">${esc(a.noms?.[e]||e)}</div>
    <div class="s">${esc(e)} · ${esc(ROLES[a.roles?.[e]]||'')}${a.fil?.[e]?.length?' · '+a.fil[e].map(f=>F_(f)?.short).join(', '):' · toutes les filiales'}</div></div></button>`).join('')}</div>
  ${SY.user?`<button class="btn ghost" data-act="userEdit">+ Ajouter un employé</button>`:'<p style="font-size:13px;color:var(--muted);margin:6px 4px">Connectez-vous à la synchronisation pour gérer les utilisateurs.</p>'}`;
}
async function aclSave(a){ await FB.setDoc(FB.doc(SY.db,'acl','main'),a); ROLE.acl=a; localStorage.setItem('nn.acl',JSON.stringify(a)); }
Object.assign(ACTM,{
  userEdit:email=>{ if(!isAdmin()||!SY.user){ toast('Réservé aux fondateurs connectés'); return; }
    const a=ROLE.acl?JSON.parse(JSON.stringify(ROLE.acl)):{emails:[],roles:{},fil:{},noms:{}}; ['roles','fil','noms'].forEach(k=>a[k]??={});
    const e=email||'', subs=FILIALES.filter(f=>f.id!=='groupe'), cf=a.fil[e]||[];
    const bg=sheet(`<h3>${e?'Modifier l’accès':'Ajouter un employé'}</h3>
      <div class="field"><label for="u_e">E-mail de l’employé</label><input id="u_e" type="email" value="${esc(e)}" ${e?'readonly':''}></div>
      <div class="field"><label for="u_n">Nom</label><input id="u_n" type="text" value="${esc(a.noms[e]||'')}"></div>
      <div class="field"><label for="u_r">Droits</label><select id="u_r">${['gestion','saisie','lecture'].map(r=>`<option value="${r}" ${a.roles[e]===r?'selected':''}>${ROLES[r]}</option>`).join('')}</select></div>
      <h4>Filiales visibles</h4><div class="card">${subs.map(f=>`<label style="display:flex;gap:10px;align-items:center;padding:6px 0"><input type="checkbox" value="${f.id}" ${!cf.length||cf.includes(f.id)?'checked':''} style="width:22px;height:22px;appearance:auto;-webkit-appearance:checkbox"> ${esc(f.name)}</label>`).join('')}</div>
      <button class="btn" id="ok">Enregistrer</button>${e?`<button class="btn danger" id="rm">Retirer l’accès</button>`:''}<button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=async()=>{ const m=bg.querySelector('#u_e').value.trim().toLowerCase();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)){ toast('E-mail invalide'); return; } if(FOUNDERS.includes(m)){ toast('C’est un fondateur'); return; }
      const fl=[...bg.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);
      if(!fl.length){ toast('Choisissez au moins une filiale'); return; }
      if(!a.emails.includes(m)) a.emails.push(m); a.roles[m]=bg.querySelector('#u_r').value; a.fil[m]=fl.length===subs.length?[]:fl; a.noms[m]=bg.querySelector('#u_n').value.trim();
      try{ await aclSave(a); auditNote('import','Accès donné à '+m+' ('+ROLES[a.roles[m]]+')'); save(); closeSheet(); render(); toast('Accès enregistré'); }
      catch(err){ toast(err.code==='permission-denied'?'Refusé : publiez d’abord les nouvelles règles Firestore':'Erreur : '+(err.code||err.message)); } };
    if(e) bg.querySelector('#rm').onclick=async()=>{ if(!confirm('Retirer l’accès de '+e+' ?')) return;
      a.emails=a.emails.filter(x=>x!==e); delete a.roles[e]; delete a.fil[e]; delete a.noms[e];
      try{ await aclSave(a); auditNote('import','Accès retiré à '+e); save(); closeSheet(); render(); toast('Accès retiré'); }catch(err){ toast('Erreur : '+(err.code||err.message)); } }; },
  syncSignup:()=>{ const mail=$('#sy_mail').value.trim(), pw=$('#sy_pw').value;
    if(!mail||pw.length<6){ $('#sy_msg').textContent='Saisissez votre e-mail et un mot de passe d’au moins 6 caractères.'; return; }
    syncLoad().then(()=>FB.createUserWithEmailAndPassword(SY.auth,mail,pw)).then(c=>FB.sendEmailVerification(c.user)).then(()=>{
      sheet(`<h3>Compte créé</h3><div class="preview">Un e-mail de confirmation a été envoyé à <b>${esc(mail)}</b>. Ouvrez-le et touchez le lien, puis demandez à un fondateur de vous donner l’accès. Ensuite, déconnectez-vous et reconnectez-vous.</div><button class="btn" data-act="close">OK</button>`); })
    .catch(e=>{ const m=$('#sy_msg'); if(m) m.textContent=e.code==='auth/email-already-in-use'?'Ce compte existe déjà : connectez-vous.':errTxt(e.code||e.message); }); },
});
function roleBanner(){ const r=myRole(); if(r.role==='admin') return '';
  return `<div class="banner">${svg('user',20)}<span>${r.role==='aucun'?'Compte pas encore autorisé : demandez à un fondateur de vous donner l’accès.':'Connecté : '+esc(r.nom||SY.user?.email||'')+' — '+esc(ROLES[r.role])}</span></div>`; }
