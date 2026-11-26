import { createOpenMeteo, browserPosition, browserFetch } from '../adapters/weather/open-meteo.js';
import { createWeatherCoordinator } from '../application/weather/weather-coordinator.js';
import type { ManualWeather } from '../application/weather/manual-weather.js';
export function createWeatherController(deps:{write(patch:object,message:string):Promise<boolean>;close():void; changed():void}) {
 const coordinator=createWeatherCoordinator(createOpenMeteo({position:browserPosition},browserFetch),{write:w=>deps.write({weather:w},w.source==='직접 설정'?'날씨를 적용했어요.':'현재 날씨를 불러왔어요.')},{now:Date.now});
 return {
  cancel(){coordinator.cancel();},
  manual(weather:ManualWeather){return coordinator.manual(weather);},
  async locate(){const msg=document.querySelector<HTMLElement>('#weatherError');if(!msg)return;msg.textContent='현재 위치의 날씨를 불러오고 있어요…';
   try { if(await coordinator.refresh()){deps.changed();if(msg.isConnected)deps.close();} }
   catch(error){if(msg.isConnected)msg.textContent=error instanceof Error?error.message.includes('직접 입력')?error.message:`${error.message} 직접 입력하거나 다시 시도해 주세요.`:'날씨를 불러오지 못했어요. 직접 입력해 주세요.';}
  }
 };
}
