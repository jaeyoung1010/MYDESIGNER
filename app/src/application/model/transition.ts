export interface LegacyFitting { image: string; itemIds: string[]; stale?: boolean; modelImage?: string; time?: number }
export interface LegacyModelSnapshot { image: string; blob?: Blob | null; preview?: Blob | null }
export interface LegacyModelState { model: string | null; result: LegacyFitting | null; base?: string | null; fittingHistory?: LegacyFitting[]; modelBlob?: Blob | null; modelPreview?: Blob | null; modelHistory?: LegacyModelSnapshot[]; modelId?:string }
export function modelTransition(state: LegacyModelState, model: string | null, sample: string, newModelId?: string) {
  const result = state.result ? { ...state.result, modelImage: state.result.modelImage ?? state.model ?? sample, stale: true } : null;
  const modelHistory = state.model ? [...(state.modelHistory ?? []), { image:state.model, blob:state.modelBlob, preview:state.modelPreview }] : [...(state.modelHistory ?? [])];
  return { model, modelId:model?(newModelId??'legacy-model'):'sample-model', result, modelHistory, modelBlob:null, modelPreview:null, base: null, baseResultId:null, showOriginal: true };
}
export function recordFitting(state: LegacyModelState, result: LegacyFitting, sample: string) {
  const old = state.result ? { ...state.result, modelImage: state.result.modelImage ?? state.model ?? sample } : null;
  return { result: { ...result, modelImage: state.model ?? sample }, fittingHistory: old ? [...(state.fittingHistory ?? []), old] : [...(state.fittingHistory ?? [])], showOriginal: false };
}
