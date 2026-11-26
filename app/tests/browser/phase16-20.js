const out=document.querySelector('#result'),frame=document.querySelector('#app');
const check=(v,m)=>{if(!v)throw Error(m)};const sleep=()=>new Promise(r=>setTimeout(r,25));
async function until(fn,m){for(let i=0;i<240;i++){if(fn())return;await sleep()}throw Error('timeout: '+m)}
function el(s){const e=frame.contentDocument.querySelector(s);if(!e)throw Error('missing '+s);return e}
function click(s){el(s).click()}function input(s,value){const x=el(s);x.value=value;x.dispatchEvent(new Event('input',{bubbles:true}))}
async function ready(){await until(()=>frame.contentDocument?.querySelector('#localRecommend'),'app ready')}
async function run(){
 await ready();const w=frame.contentWindow;let resolveFetch,called=0;
 Object.defineProperty(w.navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok){ok({coords:{latitude:37.12345,longitude:127.23456}})}}});
 w.fetch=()=>{called++;return new Promise(r=>resolveFetch=r)};
 click('#weatherEdit');click('#locate');await until(()=>called===1,'위치 조회 시작');input('#weatherForm [name=temp]','12');input('#weatherForm [name=humidity]','50');click('#weatherForm [type=submit]');await until(()=>!el('#modal').open,'수동 저장');
 resolveFetch({ok:true,json:async()=>({current:{temperature_2m:28,relative_humidity_2m:60,weather_code:0,time:Math.floor(Date.now()/1000)}})});await sleep();await sleep();check(el('#weatherText').textContent.includes('12°'),'늦은 자동값이 수동값을 덮음');
 click('[data-page=closet]');click('#addItem');input('#itemForm [name=name]','면접 셔츠');el('#itemForm [name=type]').value='상의';const canvas=document.createElement('canvas');canvas.width=3;canvas.height=3;canvas.getContext('2d').fillRect(0,0,3,3);const file=new File([await new Promise(r=>canvas.toBlob(r))],'shirt.png',{type:'image/png'}),dt=new DataTransfer();dt.items.add(file);el('#photoInput').files=dt.files;el('#photoInput').dispatchEvent(new Event('change',{bubbles:true}));await until(()=>frame.contentDocument.querySelector('#photos img'),'사진 등록');click('#itemForm [type=submit]');await until(()=>!el('#modal').open,'옷 저장');
 click('[data-page=today]');input('#note','면접');click('#recommend');check(el('#exchangeForm').textContent.includes('면접'),'조건 확인');const photo=el('[name=photo]');photo.checked=true;photo.dispatchEvent(new Event('change',{bubbles:true}));
 click('#exchangeForm [type=submit]');await until(()=>frame.contentDocument.querySelector('#recommendationPrompt'),'초안 생성');const prompt=el('#recommendationPrompt').value;
 for(const value of ['면접','12','면접 셔츠','schemaVersion','requestId'])check(prompt.includes(value),'요청문 누락: '+value);check(!prompt.includes('data:image')&&!prompt.includes('37.123'),'좌표 또는 사진 데이터 누출');check(el('#exchangePreview a[download]'),'사진 수동 첨부 안내');
 Object.defineProperty(w.navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}});click('#copyRecommendation');await until(()=>el('#copyStatus').textContent.includes('직접 복사'),'복사 실패 안내');check(el('#recommendationPrompt').selectionEnd>0,'직접 복사용 선택');
 click('#exchangeClose');frame.src='../../index.html?phase=16';await new Promise(r=>frame.addEventListener('load',r,{once:true}));await ready();click('#recommend');check(el('#recommendationPrompt').value===prompt,'초안 재시작 보존');check(el('#exchangePreview').textContent.includes('사진 1 저장'),'사진 재시작 보존');
 out.textContent='PASS: 늦은 자동 날씨 차단, 옷·사진 선택, 요청문과 좌표 제외, 복사 실패 복구, 초안 재시작';
}
if(location.hostname!=='127.0.0.1'||location.port!=='48371'||new URLSearchParams(location.search).get('isolated')!=='1')out.textContent='시험용 프로필에서 실행하세요.';else run().catch(e=>out.textContent='FAIL: '+e.stack);
