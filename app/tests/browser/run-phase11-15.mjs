// 먼저 127.0.0.1:48371에서 테스트 서버, 48372에서 별도 Chrome 프로필을 실행한다.
const info=await (await fetch('http://127.0.0.1:48372/json/version')).json();
async function connect(url){
 const ws=new WebSocket(url);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let sequence=0;const pending=new Map();
 ws.onmessage=e=>{const message=JSON.parse(e.data);if(message.id){pending.get(message.id)?.(message);pending.delete(message.id)}};
 return {ws,call:(method,params={})=>new Promise(resolve=>{const id=++sequence;pending.set(id,resolve);ws.send(JSON.stringify({id,method,params}))})};
}
const browser=await connect(info.webSocketDebuggerUrl);
const context=(await browser.call('Target.createBrowserContext')).result.browserContextId;
let page;
try {
 const target=(await browser.call('Target.createTarget',{url:'http://127.0.0.1:48371/tests/browser/phase11-15.html?isolated=1',browserContextId:context})).result.targetId;
 const list=await (await fetch('http://127.0.0.1:48372/json/list')).json();
 page=await connect(list.find(x=>x.id===target).webSocketDebuggerUrl);
 const run=async expression=>(await page.call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result;
 let completed=false;
 for(let i=0;i<400;i++){
  await new Promise(r=>setTimeout(r,100));const value=(await run("document.querySelector('#result')?.textContent"))?.result?.value;
  if(value && value!=='RUNNING'){console.log(value);if(!value.startsWith('PASS'))throw Error(value);completed=true;break}
 }
 if(!completed)throw Error('브라우저 테스트 시간 초과');
 await run(`(async()=>{const d=document.querySelector('#app').contentDocument;d.querySelector('#closeModal').click();d.querySelector('[data-page=closet]').click();d.querySelector('#addItem').click();let n=d.querySelector('[name=name]');n.value='키보드';n.dispatchEvent(new Event('input',{bubbles:true}));const data=new DataTransfer();for(const color of ['red','blue']){const c=document.createElement('canvas');c.width=3;c.height=3;c.getContext('2d').fillStyle=color;c.getContext('2d').fillRect(0,0,3,3);data.items.add(new File([await new Promise(r=>c.toBlob(r))],color+'.png',{type:'image/png'}));}const input=d.querySelector('#photoInput');input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));for(let i=0;i<200&&d.querySelectorAll('#photos img').length<2;i++)await new Promise(r=>setTimeout(r,20));window.firstSrc=d.querySelectorAll('#photos img')[1].src;d.querySelector('[data-i="1"][data-action=first]').focus()})()`);
 for(const type of ['keyDown','keyUp']) await page.call('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
 const moved=(await run(`document.querySelector('#app').contentDocument.querySelector('#photos img').src===window.firstSrc`)).result.value;
 if(!moved)throw Error('키보드 사진 순서 변경 실패');
 for(const type of ['keyDown','keyUp']) await page.call('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27,nativeVirtualKeyCode:27});
 const state=(await run(`(()=>{const d=document.querySelector('#app').contentDocument;return {open:d.querySelector('#modal').open,prompt:!d.querySelector('#discardPrompt').hidden}})()`)).result.value;
 if(!state.open||!state.prompt)throw Error('실제 Escape 이탈 확인 실패');
 console.log('PASS: 실제 키보드 Space 사진 편집과 Escape 미저장 확인');
} finally {await browser.call('Target.disposeBrowserContext',{browserContextId:context});page?.ws.close();browser.ws.close()}
