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
 const target=(await browser.call('Target.createTarget',{url:'http://127.0.0.1:48371/tests/browser/phase40-journey.html?isolated=1',browserContextId:context})).result.targetId;
 const list=await (await fetch('http://127.0.0.1:48372/json/list')).json();
 page=await connect(list.find(x=>x.id===target).webSocketDebuggerUrl);
 const run=async expression=>(await page.call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result;
 let completed=false;
 for(let i=0;i<400;i++){
  await new Promise(r=>setTimeout(r,100));const value=(await run("document.querySelector('#result')?.textContent"))?.result?.value;
  if(value && value!=='RUNNING'){console.log(value);if(!value.startsWith('PASS'))throw Error(value);completed=true;break}
 }
 if(!completed)throw Error('브라우저 테스트 시간 초과');

} finally {await browser.call('Target.disposeBrowserContext',{browserContextId:context});page?.ws.close();browser.ws.close()}
