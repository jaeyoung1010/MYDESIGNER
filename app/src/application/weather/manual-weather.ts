export interface ManualWeather { temp: number; humidity: number; condition: string; source: string; time: number }
export interface WeatherStore { write(patch: { weather: ManualWeather }): Promise<boolean> }
export function createManualWeather(store: WeatherStore, clock: { now(): number }) {
 return { async apply(input: {temp: string; humidity: string; condition: string}): Promise<ManualWeather> {
   const temp = Number(input.temp), humidity = Number(input.humidity);
   if (!input.temp.trim() || !Number.isInteger(temp) || temp < -50 || temp > 60) throw new Error('기온은 -50~60°C의 정수로 입력해 주세요.');
   if (!input.humidity.trim() || !Number.isInteger(humidity) || humidity < 0 || humidity > 100) throw new Error('습도는 0~100%의 정수로 입력해 주세요.');
   if (!['맑음','흐림','비','눈'].includes(input.condition)) throw new Error('날씨 상태를 선택해 주세요.');
   const weather = {temp, humidity, condition: input.condition, source:'직접 설정', time: clock.now()};
   if (!await store.write({weather})) throw new Error('저장하지 못했습니다.');
   return weather;
 } };
}
