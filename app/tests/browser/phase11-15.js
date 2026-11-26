const output=document.querySelector('#result'), frame=document.querySelector('#app');
const assert=(v,m)=>{if(!v)throw Error(m)};
const sleep=()=>new Promise(r=>setTimeout(r,30));
async function until(fn, msg){for(let i=0;i<200;i++){if(fn())return;await sleep()}throw Error('timeout: '+msg)}
function el(s){const v=frame.contentDocument.querySelector(s);if(!v)throw Error('missing '+s);return v}
function click(s){el(s).click()}
function change(s,v){const x=el(s);x.value=v;x.dispatchEvent(new Event('input',{bubbles:true}));}
async function load(){await until(()=>frame.contentDocument?.querySelector('#addItem')?.onclick,'app ready');}
async function images(){const data=new DataTransfer();for(const [i,color] of ['red','green','blue'].entries()){const c=document.createElement('canvas');c.width=3;c.height=3;const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,3,3);const blob=await new Promise(r=>c.toBlob(r,'image/png'));data.items.add(new File([blob],`${i}.png`,{type:'image/png'}));}return data.files}
async function run(){
 await load(); click('[data-page="closet"]'); click('#addItem');
 change('#itemForm [name="name"]','테스트 셔츠');
 const cancel=new Event('cancel',{cancelable:true});el('#modal').dispatchEvent(cancel);assert(cancel.defaultPrevented,'Esc 요청은 입력 유지');assert(!el('#discardPrompt').hidden,'이탈 확인 표시');click('#keepEditing');assert(el('#itemForm [name="name"]').value==='테스트 셔츠','계속 편집');
 click('#closeModal');assert(!el('#discardPrompt').hidden,'닫기 확인');click('#keepEditing');
 const input=el('#photoInput');input.files=await images();input.dispatchEvent(new Event('change',{bubbles:true}));await until(()=>frame.contentDocument.querySelectorAll('#photos .photo').length===3,'three photos');
 const before=[...frame.contentDocument.querySelectorAll('#photos img')].map(x=>x.src);click('#photos [data-i="2"][data-action="first"]');assert(el('#photos img').src===before[2],'대표 이동');
 click('#photos [data-i="1"][data-action="down"]');const ordered=[...frame.contentDocument.querySelectorAll('#photos img')].map(x=>x.src);assert(ordered[1]===before[1]&&ordered[2]===before[0],'사진 이동');
 click('#photos [data-i="0"][data-action="remove"]');assert(el('#photos img').src===before[1],'대표 삭제 후 첫 사진');
 change('#itemForm [name="url"]','javascript:alert(1)');click('#itemForm [type="submit"]');await until(()=>el('#itemError').textContent.includes('http'),'invalid URL');assert(el('#itemForm [name="name"]').value==='테스트 셔츠','오류 뒤 입력 유지');
 change('#itemForm [name="url"]','https://example.com/test');click('#itemForm [type="submit"]');await until(()=>!el('#modal').open,'saved');
 frame.src='../../index.html?reload=1';await new Promise(r=>frame.addEventListener('load',r,{once:true}));await load();click('[data-page="closet"]');await until(()=>el('#closetCount').textContent.includes('1개'),'restart item');click('[data-detail]');assert(el('#detailImage').src===ordered[1],'사진 순서 저장');click('#detailPhotos [data-photo="1"]');assert(el('#detailImage').src===ordered[2],'상세 사진 전환');assert(el('#modalBody a').href==='https://example.com/test','안전한 링크');click('#editItem');change('#itemForm [name="name"]','수정한 셔츠');click('#itemForm [type="submit"]');await until(()=>!el('#modal').open,'edited');
 click('[data-cat="하의"]');assert(!el('#closetEmpty').hidden,'빈 필터');click('[data-cat="전체"]');
 click('[data-page="today"]');click('#weatherEdit');change('#weatherForm [name="temp"]','-50');change('#weatherForm [name="humidity"]','0');click('#weatherForm [type="submit"]');await until(()=>!el('#modal').open,'weather saved');assert(el('#weatherText').textContent.includes('-50°'),'기온 경계');
 click('#weatherEdit');change('#weatherForm [name="temp"]','60');change('#weatherForm [name="humidity"]','100');click('#weatherForm [type="submit"]');await until(()=>!el('#modal').open,'weather upper');
 click('#weatherEdit');change('#weatherForm [name="temp"]','');click('#weatherForm [type="submit"]');await until(()=>el('#weatherError').textContent.includes('-50~60'),'blank rejected');click('#cancelWeather');assert(el('#weatherText').textContent.includes('60°'),'날씨 취소');
 click('#recommend');click('#saveLook');click('#saveForm button');await until(()=>!el('#modal').open,'look saved');
 click('[data-page="closet"]');click('[data-detail]');frame.contentWindow.confirm=()=>false;click('#deleteItem');assert(el('#modal').open,'삭제 취소');frame.contentWindow.confirm=()=>true;click('#deleteItem');await until(()=>!el('#modal').open,'deleted');assert(el('#closetCount').textContent.includes('0개'),'옷 삭제');
 frame.src='../../index.html?reload=2';await new Promise(r=>frame.addEventListener('load',r,{once:true}));await load();assert(el('#weatherText').textContent.includes('60°'),'날씨 재시작 유지');click('[data-page="saved"]');await until(()=>el('#savedCount').textContent==='1','saved look');click('[data-view]');assert(el('#modalBody').textContent.includes('수정한 셔츠'),'삭제 후 코디 보존');assert(el('#modalBody').textContent.includes('옷장에서 삭제됨'),'삭제 표시');
 output.textContent='PASS: 사진 순서·재시작·상세, 편집 보호, 검증, 수정·삭제·코디 보존, 수동 날씨 경계·취소·재시작';
}
if (location.hostname !== '127.0.0.1' || location.port !== '48371' || new URLSearchParams(location.search).get('isolated') !== '1') { output.textContent='시험용 Chrome 프로필과 전용 서버에서 실행하세요.'; } else { run().catch(error=>{output.textContent='FAIL: '+error.stack}); }
