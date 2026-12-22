import type { ScriptKind, SourceFile } from 'typescript/ast'
import { API } from 'typescript/sync'

let api: API | undefined

/**
 * 파서로 쓰는 TypeScript 네이티브 프로세스를 시작한다. 이미 시작했으면 그대로 재사용한다.
 *
 * 시작에 실패하면 예외가 발생한다. 소스 단위 `catch` 안에서 처음 시작하면 이 예외가 파싱 경고로
 * 처리되어 추출한 키가 없는 채로 정상 종료되므로, extractor 를 생성할 때 호출한다.
 */
export function startParser(): API {
  if (api == null) {
    const started = new API()
    // 실행 파일을 실행하지 못하는 경우는 생성자가 아니라 첫 요청에서 예외가 발생한다.
    started.createSourceFile('startup.ts', '').dispose()
    api = started
  }
  return api
}

export function parseSource(filename: string, src: string, scriptKind: ScriptKind): SourceFile {
  // API 는 BOM 을 제거하고 노드 위치를 계산한다. 원본 `src` 의 위치와 같아지도록 길이가 같은 공백으로 바꾼다.
  const text = src.replace(/^\uFEFF/, ' ')
  const retained = startParser().createSourceFile(filename, text, { scriptKind })
  // 네이티브 프로세스가 보관하는 사본만 해제한다. 반환한 SourceFile 은 계속 순회할 수 있다.
  retained.dispose()
  return retained.sourceFile
}
