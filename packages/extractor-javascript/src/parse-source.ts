import type { ScriptKind, SourceFile } from 'typescript/ast'
import { API } from 'typescript/sync'

let api: API | undefined

/**
 * 소스 문자열을 TypeScript 네이티브 프로세스로 파싱한다. 프로세스는 처음 호출할 때 시작해 재사용한다.
 *
 * 구문 오류로는 예외가 발생하지 않는다. 예외는 프로세스를 시작하지 못했거나 실행 중 종료됐다는 뜻이므로,
 * 호출하는 쪽에서 경고로 처리하지 않고 전파해야 한다. 경고로 처리하면 키가 누락된 채 정상 종료된다.
 */
export function parseSource(filename: string, src: string, scriptKind: ScriptKind): SourceFile {
  api ??= new API()
  // API 는 BOM 을 제거하고 노드 위치를 계산한다. 원본 `src` 의 위치와 같아지도록 길이가 같은 공백으로 바꾼다.
  const text = src.replace(/^\uFEFF/, ' ')
  const retained = api.createSourceFile(filename, text, { scriptKind })
  // 네이티브 프로세스가 보관하는 사본만 해제한다. 반환한 SourceFile 은 계속 순회할 수 있다.
  retained.dispose()
  return retained.sourceFile
}
