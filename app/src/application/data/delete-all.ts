import type {Token} from '../../adapters/persistence/generation-store.js';
export class PartialDeletionError extends Error {constructor(public readonly token:Token,cause:unknown){super(`새 저장소는 삭제했지만 이전 저장소 정리가 끝나지 않았어요. 다른 탭을 닫고 다시 시도해 주세요. ${cause instanceof Error?cause.message:''}`);this.name='PartialDeletionError';}}
interface DeletePort {begin(token:Token):Promise<Token>;started?(token:Token):void;removeLegacy():Promise<void>;finish(token:Token):Promise<void>}
export async function deleteAllData(port:DeletePort,expected:Token,confirmed:boolean,pending=false):Promise<boolean>{
 if(!confirmed)return false;
 const token=pending?expected:await port.begin(expected);
 try{if(!pending)port.started?.(token);await port.removeLegacy();await port.finish(token);return true;}catch(error){throw new PartialDeletionError(token,error);}
}
