import type { ManualWeather } from './manual-weather.js';
type Weather = ManualWeather & {observedAt?:number;appliedAt?:number};
export function createWeatherCoordinator(provider:{fetch(isCurrent?:()=>boolean):Promise<Weather>}, store:{write(weather:Weather):Promise<boolean>}, clock:{now():number}) {
 let generation=0, queue:Promise<unknown>=Promise.resolve();
 function serial<T>(fn:()=>Promise<T>):Promise<T>{const next=queue.then(fn,fn);queue=next.catch(()=>{});return next;}
 return {
  cancel(){generation++;},
  async manual(weather:Weather):Promise<boolean>{++generation;return serial(()=>store.write({...weather,observedAt:weather.time,appliedAt:weather.time}));},
  async refresh():Promise<boolean>{const token=++generation;const reading=await provider.fetch(()=>token===generation);return serial(async()=>{if(token!==generation)return false;const saved=await store.write({...reading,appliedAt:clock.now()});return saved && token===generation;});}
 };
}
export function weatherAge(weather:Weather,now:number):boolean{return now-(weather.observedAt ?? weather.time)>=60*60*1000;}
export function seasonForDate(date:Date):string {const m=date.getMonth();return m===11||m<2?'겨울':m<5?'봄':m<8?'여름':'가을';}
