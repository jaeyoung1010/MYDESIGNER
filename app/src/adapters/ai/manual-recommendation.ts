import type { RecommendationDraft } from '../../application/recommendation/prepare.js';
export function recommendationPrompt(draft:RecommendationDraft):string {
 const data={
  schemaVersion:draft.schemaVersion,
  requestId:draft.requestId,
  conditions:{weather:draft.weather,weatherStale:draft.weatherStale,season:draft.season,occasion:draft.occasion,mood:draft.mood,note:draft.note},
  items:draft.items,
  rules:{excludedItemIds:draft.excludedItemIds,excludedCategories:draft.excludedCategories,photoItemIds:draft.photoItemIds}
 };
 const schema={schemaVersion:1,requestId:draft.requestId,understood:['이해한 조건'],uncertain:['불확실하거나 확인이 필요한 조건'],items:[{category:'상의',itemId:'items 배열의 실제 id',reason:'선택 이유'}],missingCategories:['선택하지 못한 분류'],weatherReason:'날씨를 고려한 이유'};
 return [
  '당신은 남성복 코디 추천 도우미입니다. 아래 요청 자료에 포함된 옷만 사용해 오늘의 코디를 골라 주세요.',
  '중요: 아래 규칙을 모두 지키고, 설명·인사말·마크다운 코드 펜스 없이 JSON 객체 1개만 출력하세요.',
  '규칙:',
  '1. schemaVersion과 requestId는 입력 자료의 값을 그대로 복사하세요.',
  '2. items에는 선택한 옷만 넣고, 각 항목은 category·itemId·reason을 모두 포함하세요. 한 분류는 최대 한 번만 선택합니다.',
  '3. itemId는 입력 자료의 items 배열에 있는 id를 한 글자도 바꾸지 말고 사용하세요. 옷 이름을 itemId로 쓰지 마세요.',
  '4. rules에 적힌 제외 옷과 제외 분류는 절대로 선택하지 마세요.',
  '5. 선택할 옷이 없는 분류는 missingCategories에 분류명을 넣고, items에는 임의의 옷을 만들지 마세요.',
  '6. 실제 기온·날씨·강수를 계절보다 우선하고, 확실하지 않은 내용은 uncertain에 적으세요. 모든 설명은 한국어로 작성하세요.',
  `요청 자료:\n${JSON.stringify(data,null,2)}`,
  `응답 형식(키 이름과 자료형을 그대로 지키세요):\n${JSON.stringify(schema,null,2)}`,
  '출력 전 확인: JSON만 출력했는지, requestId가 같은지, itemId가 입력 자료에 실제로 존재하는지, 제외 항목이 없는지 확인하세요.'
 ].join('\n\n');
}
