const result = document.querySelector('#result'), frame = document.querySelector('#app');
const wait = () => new Promise(resolve => setTimeout(resolve, 30));
async function until(condition, message) { for (let i=0;i<300;i++) { if(condition())return; await wait(); } throw new Error(`시간 초과: ${message}`); }
const assert=(value,message)=>{if(!value)throw new Error(message);};
async function run(){
 await until(()=>frame.contentDocument?.querySelector('#saveFittingPhoto')&&frame.contentWindow.eval('!!storeToken'),'앱 초기화');
 let w=frame.contentWindow,doc=frame.contentDocument;
 const canvas=document.createElement('canvas');canvas.width=3;canvas.height=3;canvas.getContext('2d').fillRect(0,0,3,3);const image=canvas.toDataURL('image/png');
 doc.querySelector('#saveFittingPhoto').click();assert(doc.querySelector('#toast').textContent.includes('먼저 피팅'),'기준 사진 저장 방지');
 await w.update({items:[],looks:[],weather:null,selection:null,applied:null,result:{id:'test-fitting',image,itemIds:[],itemSnapshots:[]},showOriginal:false},'');
 doc.querySelector('#saveFittingPhoto').click();await until(()=>w.eval('S.looks.length===1'),'피팅 사진 저장');
 assert(w.eval('S.looks[0].image')===image&&w.eval('S.looks[0].applied.weather')===null,'사진과 미설정 날씨 보존');
 doc.querySelector('.nav [data-page="saved"]').click();assert(doc.querySelector('#savedGrid img')?.getAttribute('src')===image,'Saved Looks 사진 표시');
 doc.querySelector('#savedGrid [data-view]').click();assert(doc.querySelector('#savedLookDetail img')?.getAttribute('src')===image,'상세 사진 표시');doc.querySelector('#closeModal').click();
 const backup=await import('../../dist/adapters/backup/portable.js');backup.summarizeState(w.eval('S'));
 const loaded=new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}));w.location.reload();await loaded;await until(()=>frame.contentDocument?.querySelector('#saveFittingPhoto')&&frame.contentWindow.eval('!!storeToken'),'재시작');
 w=frame.contentWindow;doc=frame.contentDocument;doc.querySelector('.nav [data-page="saved"]').click();await until(()=>doc.querySelector('#savedGrid img')?.getAttribute('src')===image,'새로고침 후 저장 사진');
 w.confirm=()=>true;doc.querySelector('#savedGrid [data-delete]').click();await until(()=>w.eval('S.looks.length===0'),'저장한 사진 삭제');assert(w.eval('S.result.image')===image,'삭제해도 피팅 원본 유지');
 result.textContent='PASS: 피팅 사진 저장, 상세 확인, 백업 검증, 새로고침 및 삭제';
}
if(location.hostname!=='localhost')result.textContent='FAIL: localhost 격리 환경에서만 실행하세요.';else run().catch(error=>{result.textContent=`FAIL: ${error.message}`;});
