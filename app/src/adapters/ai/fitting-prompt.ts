interface Item {name:string;type:string}
export function fittingPrompt(baseLabel:string,items:readonly Item[]):string {
 const names=items.length?items.map(x=>`${x.name} (${x.type})`).join(', '):'선택할 옷';
 return `첫 번째 이미지는 ${baseLabel}입니다. 이후 사진은 ${names}의 참고 사진입니다. 선택한 옷의 해당 부위만 사진의 색상, 실루엣과 디테일을 살려 자연스럽게 바꿔 주세요. 모델의 얼굴과 자세, 배경과 바꾸지 않는 옷을 유지하고 전신이 보이도록 해 주세요. 이미지의 치수와 착용감이 정확하다고 가정하지 마세요.`;
}
