export const STYLE_TAGS = [
  '내추럴',
  '미니멀',
  '트렌디',
  '클래식',
  '캐주얼',
  '스트릿',
  '포멀',
  '빈티지',
  '스포티',
  '댄디',
  '모던'
] as const;

export type StyleTag = typeof STYLE_TAGS[number];

export interface StyleItemLike {
  name: string;
  type?: string;
  styles?: readonly string[];
}

const styleSet = new Set<string>(STYLE_TAGS);
const order = new Map<string, number>(STYLE_TAGS.map((tag, index) => [tag, index]));

const rules: Array<{ terms: string[]; tags: StyleTag[]; weight: number }> = [
  { terms: ['레인', '셸', '바람막이', '패딩', '다운', '후드', '플리스', '조거', '트레이닝', '러닝', '운동화', '스니커즈'], tags: ['스포티', '캐주얼'], weight: 4 },
  { terms: ['트러커', '데님', '청바지', '워크', '밀리터리', '필드', '카고', '봄버', '후디'], tags: ['스트릿', '캐주얼'], weight: 4 },
  { terms: ['코듀로이', '워싱', '빈티지', '헤리티지', '레트로', '체크'], tags: ['빈티지', '캐주얼'], weight: 3 },
  { terms: ['블레이저', '테일러드', '수트', '정장', '트렌치', '더블브레스트', '오버코트', '롱코트', '맥코트', '코트', '구두', '로퍼', '셔츠', '넥타이'], tags: ['클래식', '포멀', '댄디'], weight: 4 },
  { terms: ['울', '캐시미어', '린넨', '코튼', '니트', '카디건', '숄칼라', '크림', '베이지', '올리브'], tags: ['내추럴', '클래식'], weight: 2 },
  { terms: ['블랙', '검정', '차콜', '네이비', '그레이', '단색', '베이직'], tags: ['미니멀', '모던'], weight: 2 },
  { terms: ['트렌드', '오버핏', '와이드', '크롭', '릴랙스', '릴렉스'], tags: ['트렌디', '모던'], weight: 3 },
  { terms: ['슬랙스', '플리츠', '테이퍼드', '브이넥'], tags: ['댄디', '클래식'], weight: 2 },
  { terms: ['티셔츠', '맨투맨', '반팔', '긴팔', '가디건'], tags: ['캐주얼'], weight: 2 }
];

const defaults: Record<string, StyleTag[]> = {
  '아우터': ['캐주얼', '모던'],
  '상의': ['캐주얼', '미니멀'],
  '하의': ['캐주얼', '모던'],
  '신발': ['캐주얼', '모던'],
  '모자': ['캐주얼', '스트릿'],
  '가방': ['모던', '캐주얼'],
  '안경': ['모던', '캐주얼'],
  '귀걸이': ['모던', '미니멀'],
  '목걸이': ['캐주얼', '모던'],
  '기타': ['미니멀', '모던']
};

function normalizedStoredStyles(styles: readonly string[] | undefined): StyleTag[] {
  if (!styles?.length) return [];
  return [...new Set(styles.filter((tag): tag is StyleTag => styleSet.has(tag)))].slice(0, 3);
}

/**
 * Give every wardrobe item a small, deterministic style profile. Existing
 * saved tags win, while legacy items are classified from their name/type.
 */
export function inferStyleTags(item: StyleItemLike): StyleTag[] {
  const saved = normalizedStoredStyles(item.styles);
  if (saved.length >= 2) return saved;

  const text = `${item.name ?? ''} ${item.type ?? ''}`.normalize('NFKC').toLocaleLowerCase();
  const scores = new Map<StyleTag, number>();
  const add = (tag: StyleTag, amount: number) => scores.set(tag, (scores.get(tag) ?? 0) + amount);
  for (const rule of rules) {
    if (rule.terms.some(term => text.includes(term.toLocaleLowerCase()))) rule.tags.forEach(tag => add(tag, rule.weight));
  }
  const base = defaults[item.type ?? '기타'] ?? defaults['기타'];
  base.forEach(tag => add(tag, 1));

  const ranked = [...scores.entries()]
    .sort(([tagA, scoreA], [tagB, scoreB]) => scoreB - scoreA || (order.get(tagA) ?? 0) - (order.get(tagB) ?? 0))
    .map(([tag]) => tag)
    .slice(0, 3);
  for (const tag of saved) if (!ranked.includes(tag)) ranked.push(tag);
  for (const tag of base) if (!ranked.includes(tag)) ranked.push(tag);
  return ranked.slice(0, 3) as StyleTag[];
}

export function styleTagsFor(item: StyleItemLike): StyleTag[] {
  return inferStyleTags(item);
}
