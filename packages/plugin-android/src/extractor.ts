import log from 'npmlog'
import fsp from 'node:fs/promises'
import path from 'node:path'
import {
  type DomainConfig,
  type ExtractOptions,
  getLineTo,
  type IdKeyAttributes,
  KeyExtractor,
  type KeyMode,
  writeKeyEntries,
} from 'l10n-tools-core'
import {
  assertNoStyledText,
  getAndroidXmlStringContent,
  getDefaultValueAttr,
  getElementContentIndex,
  L10N_ATTR_PREFIX,
} from './element-utils.js'
import { parseDocument } from 'htmlparser2'
import { findOne } from 'domutils'
import { type Element, isTag } from 'domhandler'
import { assertBaseValuesKeyMode } from './base-values.js'

export { L10N_ATTR_PREFIX } from './element-utils.js'

/**
 * Extracts module name from module path for use in context.
 * - Strips leading ../ or ./ prefixes: ../features/auth -> features/auth
 * - Nested paths are preserved: features/auth -> features/auth
 */
export function getModuleName(modulePath: string): string {
  // Remove leading ../ or ./ prefixes
  return modulePath.replace(/^(\.\.\/)+/, '').replace(/^\.\//, '')
}

/**
 * Check if the given module is the default module (should omit prefix in context).
 */
export function isDefaultModule(module: string, defaultModule: string | undefined): boolean {
  if (defaultModule == null) return false
  return getModuleName(module) === getModuleName(defaultModule)
}

/** 공용 키에 쓸 수 있는 문자. 모든 플랫폼의 키 형식에서 변환 없이 쓸 수 있는 문자로 제한한다 */
export const ID_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/

export interface AndroidExtractOptions {
  /** 생략하면 `source` 로 동작한다 */
  keyMode?: KeyMode,
  /**
   * main `values/` 본문이 컴파일 결과인지(도메인에 `base-values-locale` 이 설정됐는지). true 이면 기본 문구를 `l10n:defaultValue` 에서만 읽고,
   * html 이 아닌 리소스의 문구 안 자식 요소를 오류로 처리한다. false 이면 `l10n:defaultValue` 가 없을 때 본문을 기본 문구로 읽는다.
   */
  bodyIsCompiled?: boolean,
}

export async function extractAndroidKeys(domainName: string, config: DomainConfig, keysPath: string, options?: ExtractOptions) {
  const modules = config.getModules()
  const baseValuesLocale = config.getBaseValuesLocale()
  if (baseValuesLocale != null) {
    assertBaseValuesKeyMode(options?.keyMode)
  }
  const extractor = createAndroidKeyExtractor(baseValuesLocale != null)
  const androidOptions: AndroidExtractOptions = { keyMode: options?.keyMode, bodyIsCompiled: baseValuesLocale != null }

  const defaultModule = config.getDefaultModule()
  if (defaultModule != null && modules.length === 0) {
    log.warn('extractKeys', `'default-module' is set to '${defaultModule}' but 'modules' is not configured; 'default-module' will be ignored`)
  }

  if (modules.length > 0) {
    // Multi-module mode
    log.info('extractKeys', 'extracting from multiple modules')
    for (const module of modules) {
      const srcPath = path.join(module, 'src', 'main', 'res', 'values', 'strings.xml')
      log.verbose('extractKeys', `processing '${srcPath}'`)
      try {
        const input = await fsp.readFile(srcPath, { encoding: 'utf-8' })
        extractAndroidStringsXml(extractor, srcPath, input, 1, module, defaultModule, androidOptions)
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
          log.warn('extractKeys', `strings.xml not found: ${srcPath}`)
          continue
        }
        throw err
      }
    }
  } else {
    // Single res-dir mode (backward compatibility)
    const resDir = config.getResDir()
    const srcPath = path.join(resDir, 'values', 'strings.xml')
    log.info('extractKeys', 'extracting from strings.xml file')
    log.verbose('extractKeys', `processing '${srcPath}'`)
    const input = await fsp.readFile(srcPath, { encoding: 'utf-8' })
    extractAndroidStringsXml(extractor, srcPath, input, 1, undefined, undefined, androidOptions)
  }

  await writeKeyEntries(keysPath, extractor.keys.toEntries())
}

/**
 * 본문이 컴파일 결과이면(`base-values-locale`) 등록된 키의 `l10n:defaultValue` 를 삭제할 수 있으므로, 같은 키의 기본 문구 비교에서 `null` 을 제외한다.
 */
export function createAndroidKeyExtractor(bodyIsCompiled: boolean): KeyExtractor {
  return new KeyExtractor({ ignoreNullDefaultValue: bodyIsCompiled })
}

export function extractAndroidStringsXml(
  extractor: KeyExtractor,
  filename: string,
  src: string,
  startLine: number = 1,
  module?: string,
  defaultModule?: string,
  options?: AndroidExtractOptions,
) {
  const root = parseDocument(src, { xmlMode: true, withStartIndices: true, withEndIndices: true })
  const resources = findOne(elem => elem.name == 'resources', root.children, false)
  if (resources == null) {
    return
  }
  const useIdKey = options?.keyMode === 'id'
  const bodyAsDefaultValue = !options?.bodyIsCompiled
  // Default module omits prefix in context for backward compatibility
  const usePrefix = module != null && !isDefaultModule(module, defaultModule)
  const moduleName = module && usePrefix ? getModuleName(module) : undefined
  for (const elem of resources.children) {
    if (!isTag(elem)) {
      continue
    }
    if (elem.attribs['translatable'] == 'false') {
      continue
    }

    if (elem.name == 'string') {
      const name = elem.attribs['name']
      const line = getLineTo(src, getElementContentIndex(elem), startLine)
      if (!bodyAsDefaultValue) {
        assertNoStyledText(elem, `${filename}:${line}`)
      }
      if (useIdKey) {
        const key = getIdKey(elem, filename, line)
        const idKey = getIdKeyAttributes(elem, bodyAsDefaultValue ? () => getAndroidXmlStringContent(src, elem) : null, filename, line)
        extractor.addMessage({ filename, line }, key, { idKey })
      } else {
        const context = moduleName ? `${moduleName}:${name}` : name
        extractor.addMessage({ filename, line }, getAndroidXmlStringContent(src, elem), { context })
      }
    } else if (elem.name == 'plurals') {
      const name = elem.attribs['name']
      const line = getLineTo(src, getElementContentIndex(elem), startLine)
      let itemElem = elem.children.filter(isTag).find(child => child.name == 'item' && child.attribs['quantity'] == 'other')
      if (itemElem == null) {
        itemElem = elem.children.filter(isTag).find(child => child.name == 'item')
      }
      if (itemElem == null) {
        log.warn('extractKeys', `missing item tag of plurals ${name}`)
        continue
      }
      const pluralItemElem = itemElem
      if (!bodyAsDefaultValue) {
        assertNoStyledText(elem, `${filename}:${line}`)
      }
      if (useIdKey) {
        const key = getIdKey(elem, filename, line)
        const idKey = getIdKeyAttributes(elem, bodyAsDefaultValue ? () => getAndroidXmlStringContent(src, pluralItemElem) : null, filename, line)
        extractor.addMessage({ filename, line }, key, { isPlural: true, idKey })
      } else {
        const context = moduleName ? `${moduleName}:${name}` : name
        extractor.addMessage({ filename, line }, getAndroidXmlStringContent(src, pluralItemElem), { isPlural: true, context })
      }
    }
  }
}

/**
 * 리소스의 공용 키. `l10n:key` 가 있으면 그 값, 없으면 리소스 이름이다.
 */
export function getResourceIdKey(attribs: Record<string, string | undefined>): string | undefined {
  return attribs[`${L10N_ATTR_PREFIX}key`] ?? attribs['name']
}

function getIdKey(elem: Element, filename: string, line: number): string {
  const key = getResourceIdKey(elem.attribs)
  if (key == null || !ID_KEY_PATTERN.test(key)) {
    throw new Error(`invalid key ${JSON.stringify(key)} at ${filename}:${line}: key must match ${ID_KEY_PATTERN.source}`)
  }
  return key
}

/**
 * `l10n:defaultValue` 는 본문과 같은 표기로 적는다. html 이 아닌 리소스는 Android 이스케이프(`\n`·`\'`)를 해석하고,
 * `format="html"` 리소스는 본문을 마크업 그대로 추출하므로 본문의 `&amp;` 는 속성에 `&amp;amp;` 로 적는다.
 * @param readBody 본문을 기본 문구로 읽는 함수. 본문 디코딩은 실패할 수 있으므로 `l10n:defaultValue` 가 없을 때만 호출한다
 */
function getIdKeyAttributes(elem: Element, readBody: (() => string) | null, filename: string, line: number): IdKeyAttributes {
  const draft = elem.attribs[`${L10N_ATTR_PREFIX}draft`]
  if (draft != null && draft !== 'true' && draft !== 'false') {
    throw new Error(`invalid ${L10N_ATTR_PREFIX}draft value ${JSON.stringify(draft)} at ${filename}:${line}: must be "true" or "false"`)
  }
  let defaultValueAttr: string | null
  try {
    defaultValueAttr = getDefaultValueAttr(elem)
  } catch (err) {
    throw new Error(`invalid ${L10N_ATTR_PREFIX}defaultValue at ${filename}:${line}: ${err instanceof Error ? err.message : String(err)}`)
  }
  return {
    defaultValue: defaultValueAttr ?? readBody?.() ?? null,
    draft: draft === 'true',
  }
}
