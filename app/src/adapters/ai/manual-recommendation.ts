import type { RecommendationDraft } from '../../application/recommendation/prepare.js';
export function recommendationPrompt(draft:RecommendationDraft):string {
 const data={schemaVersion:draft.schemaVersion,requestId:draft.requestId,weather:draft.weather,weatherStale:draft.weatherStale,season:draft.season,occasion:draft.occasion,mood:draft.mood,note:draft.note,wardrobe:draft.items,excludedItemIds:draft.excludedItemIds,excludedCategories:draft.excludedCategories,photoItemIds:draft.photoItemIds};
 const schema={schemaVersion:1,requestId:draft.requestId,understood:['이해한 조건'],uncertain:['불확실하거나 확인이 필요한 조건'],items:[{category:'상의',itemId:'실제 옷 ID',reason:'선택 이유'}],missingCategories:['부족한 분류'],weatherReason:'날씨를 고려한 이유'};
 return `아래 자료만 사용해 코디를 추천해 주세요. 보유 옷 ID만 사용하고 제외한 옷과 분류는 선택하지 마세요. 계절보다 실제 기온과 강수를 우선하세요. 불확실한 점은 단정하지 말고 표시하세요. 사진은 사용자가 별도로 첨부한 경우에만 참고하세요.\n\n요청 자료:\n${JSON.stringify(data,null,2)}\n\n응답은 설명이나 마크다운 없이 아래 구조의 JSON으로만 작성하세요:\n${JSON.stringify(schema,null,2)}`;
}
