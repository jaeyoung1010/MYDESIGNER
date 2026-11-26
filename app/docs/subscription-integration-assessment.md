# Phase 44: ChatGPT 구독 연동 검토

확인일: 2026-11-26. 결과: **현재 앱에 자동 연동을 추가하지 않습니다.** 사용자는 기존처럼 자료를 확인·복사하고 ChatGPT에 직접 사진을 첨부한 뒤 결과를 가져옵니다. 실제 계정 구독, 앱 참여 자격, 허용 입출력과 사용자별 과금은 확인하지 않았습니다.

- OpenAI는 [참여하는 앱과 사이트에서 ChatGPT 플랜 사용](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)을 안내합니다. Go·Plus·Pro·Business의 참여 앱 사용은 사용자 선택에 따르며 API 키를 공유하지 않습니다. MYDESIGNER가 참여 대상인지, 이 개인용 앱이 등록할 수 있는지 및 피팅 이미지 입출력 지원 여부는 확인되지 않았습니다. 앱 자체의 별도 비용도 있을 수 있습니다.
- [API와 ChatGPT 결제는 별도](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform)입니다. [일부 Pro·Business 구독에 조건부 API 크레딧](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions)이 있지만 자격·활성화·한도·초과 비용은 계정과 조직 조건에 달립니다. 크레딧의 존재만으로 무제한 또는 추가 과금 없는 사용을 보장할 수 없습니다.
- [API 이미지 입력](https://developers.openai.com/api/docs/guides/images-vision)과 [이미지 생성](https://developers.openai.com/api/docs/guides/image-generation)은 별도 API 기능입니다. 각 모델의 입출력 지원과 [요금](https://platform.openai.com/pricing/)을 선택 시점에 다시 확인해야 합니다. 이는 구독 웹앱의 이용 권한이 곧바로 이 앱에서 사용 가능하다는 뜻이 아닙니다.
- 사진·옷·날씨·메모를 수동으로 외부에 첨부하면 해당 서비스에서 처리됩니다. API를 추후 고려한다면 [API 데이터 제어](https://developers.openai.com/api/docs/guides/your-data)와 사용자의 실제 계정·계약 조건을 확인해야 합니다. 현재 앱은 자동으로 사진이나 메모를 ChatGPT API에 전송하지 않습니다.

자동 연동은 별도 조건부 범위입니다. 공식 참여 및 사용자 자격, 텍스트·이미지 입력과 결과 사용 권한, 한도·비용, 개인정보 경계와 실제 품질을 먼저 확인하고 사용자에게 구체적으로 설명해야 합니다. 자격이 불명확한 현재 상태에서 비공식 로그인 자동화, 자격 증명 추출이나 숨겨진 호출을 사용하지 않습니다.
