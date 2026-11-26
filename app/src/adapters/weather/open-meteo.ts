export interface WeatherReading { temp: number; humidity: number; condition: string; source: string; time: number; observedAt: number }
export interface PositionPort { position(): Promise<{latitude:number;longitude:number}> }
type FetchPort = (url:string) => Promise<{ok:boolean;json():Promise<unknown>}>;
const codes: Record<number,string> = {0:'맑음',1:'흐림',2:'흐림',3:'흐림',45:'흐림',48:'흐림',51:'비',53:'비',55:'비',56:'비',57:'비',61:'비',63:'비',65:'비',66:'비',67:'비',71:'눈',73:'눈',75:'눈',77:'눈',80:'비',81:'비',82:'비',85:'눈',86:'눈',95:'비',96:'비',99:'비'};
export function createOpenMeteo(location: PositionPort, fetcher: FetchPort) {
 return {async fetch(isCurrent:()=>boolean=()=>true): Promise<WeatherReading> {
  const {latitude,longitude}=await location.position(); if (!isCurrent()) throw new Error('취소된 날씨 조회입니다.');
  if (!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180) throw new Error('위치를 확인하지 못했어요.');
  const query=new URLSearchParams({latitude:latitude.toFixed(3),longitude:longitude.toFixed(3),current:'temperature_2m,relative_humidity_2m,weather_code',timeformat:'unixtime',timezone:'GMT'});
  const response=await fetcher('https://api.open-meteo.com/v1/forecast?'+query);if(!response.ok)throw new Error('날씨를 불러오지 못했어요.');
  const json=await response.json() as {current?:Record<string,unknown>}; const c=json?.current;
  if(!c||typeof c.temperature_2m!=='number'||!Number.isFinite(c.temperature_2m)||c.temperature_2m< -50||c.temperature_2m>60||typeof c.relative_humidity_2m!=='number'||!Number.isFinite(c.relative_humidity_2m)||c.relative_humidity_2m<0||c.relative_humidity_2m>100||typeof c.weather_code!=='number'||!codes[c.weather_code]||typeof c.time!=='number'||!Number.isFinite(c.time)||c.time<=0) throw new Error('날씨 응답을 확인할 수 없어요. 직접 입력해 주세요.');
  return {temp:Math.round(c.temperature_2m),humidity:Math.round(c.relative_humidity_2m),condition:codes[c.weather_code],source:'현재 위치 · Open-Meteo 예보 모델',time:c.time*1000,observedAt:c.time*1000};
 }};
}
export function browserPosition(): Promise<{latitude:number;longitude:number}> {
 return new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(new Error('위치를 사용할 수 없어요.'));navigator.geolocation.getCurrentPosition(p=>resolve(p.coords),e=>reject(new Error(e.code===1?'위치 권한이 거부되었어요. 직접 입력해 주세요.':e.code===3?'위치 확인 시간이 초과되었어요.':'위치를 확인하지 못했어요.')),{timeout:10000,maximumAge:600000});});
}
export async function browserFetch(url:string, timeoutMs=10000):Promise<{ok:boolean;json():Promise<unknown>}> {
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try {
  const response=await fetch(url,{signal:controller.signal});
  if (!response.ok) { clearTimeout(timer); return {ok:false,json:async()=>null}; }
  return {ok:true,async json(){try{return await response.json();}catch(error){if(controller.signal.aborted)throw new Error('날씨 조회 시간이 초과되었어요.');throw error;}finally{clearTimeout(timer);}}};
 } catch(error) { clearTimeout(timer); if(controller.signal.aborted)throw new Error('날씨 조회 시간이 초과되었어요.');throw error; }
}
