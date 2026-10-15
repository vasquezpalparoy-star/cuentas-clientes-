const {test,before,after} = require('node:test');
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,collection,getDocs,deleteDoc}=require('firebase/firestore');
let env;
const token='a'.repeat(64);
const privatePath='artifacts/grafiplot-app/public/data/clients/cli_123';
const portalPath='artifacts/grafiplot-app/public/data/clientPortals/'+token;
const password={firebase:{sign_in_provider:'password'}};
before(async()=>{
 env=await initializeTestEnvironment({projectId:'demo-grafiplot',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  await setDoc(doc(db,'grafiplotAdmins/owner'),{enabled:true});
  await setDoc(doc(db,'grafiplotAdmins/revoked'),{enabled:false});
  await setDoc(doc(db,privatePath),{id:'cli_123',name:'Privado',phone:'999'});
  await setDoc(doc(db,portalPath),{id:token,name:'Cliente',jobs:[],payments:[],updatedAt:'2026-10-15'});
 });
});
after(async()=>{await env.cleanup();});
test('visitor reads exact public statement but cannot enumerate or access private records',async()=>{
 const db=env.unauthenticatedContext().firestore();
 await assertSucceeds(getDoc(doc(db,portalPath)));
 await assertFails(getDocs(collection(db,'artifacts/grafiplot-app/public/data/clientPortals')));
 await assertFails(getDoc(doc(db,privatePath)));
 await assertFails(getDocs(collection(db,'artifacts/grafiplot-app/public/data/clients')));
 await assertFails(setDoc(doc(db,portalPath),{name:'Alterado'}));
 await assertFails(deleteDoc(doc(db,portalPath)));
 await assertFails(getDoc(doc(db,'artifacts/grafiplot-app/public/data/clientPortals/cli_123')));
});
test('anonymous, unenrolled and revoked users cannot manage records',async()=>{
 for(const [uid,claims] of [['owner',{firebase:{sign_in_provider:'anonymous'}}],['stranger',password],['revoked',password]]){
  const db=env.authenticatedContext(uid,claims).firestore();
  await assertFails(getDoc(doc(db,privatePath)));await assertFails(setDoc(doc(db,privatePath),{name:'Alterado'}));
 }
});
test('enabled password admin manages records but cannot grant administrator privileges',async()=>{
 const db=env.authenticatedContext('owner',password).firestore();
 await assertSucceeds(getDocs(collection(db,'artifacts/grafiplot-app/public/data/clients')));
 await assertSucceeds(setDoc(doc(db,privatePath),{id:'cli_123',name:'Actualizado'}));
 await assertSucceeds(setDoc(doc(db,portalPath),{id:token,name:'Actualizado',jobs:[],payments:[],updatedAt:'2026-10-15'}));
 await assertFails(setDoc(doc(db,portalPath),{id:token,name:'Filtrado',jobs:[],payments:[],updatedAt:'2026-10-15',phone:'999'}));
 await assertFails(setDoc(doc(db,'grafiplotAdmins/stranger'),{enabled:true}));
 await assertFails(getDocs(collection(db,'grafiplotAdmins')));
 await assertSucceeds(getDoc(doc(db,'grafiplotAdmins/owner')));
 await assertFails(getDoc(doc(db,'grafiplotAdmins/revoked')));
});
