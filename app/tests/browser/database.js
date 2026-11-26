import {openDatabase, activeGeneration, writeBatch, DB_VERSION, STORE_NAMES} from '../../dist/adapters/persistence/database.js';
const output = document.querySelector('#result');
const name = `mydesigner-test-${crypto.randomUUID()}`;
let db;
const assert = (condition, message) => {if(!condition) throw Error(message);};
const get = (store,key) => new Promise((resolve,reject) => {const tx=db.transaction(store); const req=tx.objectStore(store).get(key); req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);});
try {
  db=await openDatabase(indexedDB,name);
  for(const store of STORE_NAMES) assert(db.objectStoreNames.contains(store),`missing ${store}`);
  const generation=await activeGeneration(db);
  const blob=new Blob(['test-image'],{type:'image/png'});
  await writeBatch(db,generation,[{store:'photos',value:{generation,id:'p1',blob}},{store:'models',value:{generation,id:'m1',photoId:'p1'}}]);
  db.close(); db=await openDatabase(indexedDB,name);
  assert(await (await get('photos',[generation,'p1'])).blob.text()==='test-image','blob restart');
  assert((await get('models',[generation,'m1'])).photoId==='p1','model restart');
  let rejected=false;
  try {await writeBatch(db,generation,[{store:'items',value:{generation,id:'item1'}},{store:'photos',value:{generation}}]);}catch {rejected=true;}
  assert(rejected,'invalid write should reject');
  assert(!await get('items',[generation,'item1']),'partial write was not rolled back');
  rejected=false; try {await writeBatch(db,'wrong',[{store:'items',value:{generation:'wrong',id:'item2'}}]);} catch {rejected=true;}
  assert(rejected && !await get('items',['wrong','item2']),'generation mismatch');
  const original=db; original.onversionchange=()=>{};
  const factory={open:(n)=>indexedDB.open(n,DB_VERSION+1)};
  const blocked=openDatabase(factory,name);
  rejected=false; try {await blocked;}catch {rejected=true;}
  assert(rejected,'blocked upgrade should reject');
  original.close(); db=null;
  output.textContent='PASS: 저장, Blob 재시작, 롤백, 세대 충돌, 업그레이드 차단';
} catch (err) {output.textContent=`FAIL: ${err.stack || err}`;} finally {if(db)db.close(); indexedDB.deleteDatabase(name);}
