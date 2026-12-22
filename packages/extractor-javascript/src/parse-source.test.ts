import { it } from 'node:test'
import assert from 'node:assert/strict'
import { JsKeyExtractor } from './js-key-extractor.js'

// 파서 프로세스는 모듈 단위로 한 번만 시작하므로, 다른 테스트가 먼저 시작하지 않도록 파일을 분리한다.
it('throws when the native parser package is missing', () => {
  const extractor = new JsKeyExtractor({ keywords: ['t'] })
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  Object.defineProperty(process, 'platform', { ...platform, value: 'unsupported' })
  try {
    assert.throws(
      () => extractor.extractJsModule('test-file', 't("key")'),
      /Unable to resolve @typescript\/typescript-unsupported/,
    )
  } finally {
    Object.defineProperty(process, 'platform', platform)
  }
})
