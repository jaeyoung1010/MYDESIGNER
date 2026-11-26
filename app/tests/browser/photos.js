import {prepareImage,browserDecode,browserThumbnail} from '../../dist/adapters/platform/image-files.js';
import {modelTransition,recordFitting} from '../../dist/application/model/transition.js';
const out=document.querySelector('#result');
try {
 const original=await (await fetch('../../public/assets/model-base.png')).blob();
 const image=await prepareImage(original,browserDecode,browserThumbnail);
 if(image.original!==original || !image.preview.size) throw Error('original/preview');
 let rejected=false; try {await prepareImage(new Blob(['not an image'],{type:'image/png'}),browserDecode,browserThumbnail);} catch {rejected=true;}
 if(!rejected) throw Error('fake image accepted');
 const state={model:'old-model',result:{image:'old-fit',itemIds:['x']},fittingHistory:[]};
 const changed=modelTransition(state,'new-model','sample');
 const next=recordFitting({...state,...changed},{image:'new-fit',itemIds:['x']},'sample');
 if(changed.result.modelImage!=='old-model'||next.fittingHistory[0].image!=='old-fit') throw Error('history lost');
 out.textContent='PASS: 실제 이미지 디코딩·미리보기, 허위 형식 거부, 모델·피팅 보존';
} catch(error) {out.textContent=`FAIL: ${error.stack || error}`;}
