import {inspectLegacy} from '../../dist/adapters/persistence/legacy-reader.js';
const out=document.querySelector('#result');
try {
 const denied=await inspectLegacy(indexedDB,location.href,'http://localhost:1234/');
 if(denied.status!=='different-origin') throw Error('다른 origin 접근 오류');
 const found=await inspectLegacy(indexedDB,location.href,location.href);
 if(found.status!=='available'||!found.state?.model) throw Error('시험용 이전 저장소 읽기 실패');
 if(!(found.state.modelBlob instanceof Blob)||!(found.state.modelPreview instanceof Blob)) throw Error('모델 원본·미리보기 없음');
 if(!(found.state.items[0]?.photoBlobs?.[0] instanceof Blob)||!(found.state.items[0]?.photoPreviews?.[0] instanceof Blob)) throw Error('옷 원본·미리보기 없음');
 out.textContent='PASS: 모델과 옷 원본·미리보기 보관, 같은 origin 읽기 및 다른 origin 차단';
} catch(error) {out.textContent=`FAIL: ${error.stack || error}`;}
