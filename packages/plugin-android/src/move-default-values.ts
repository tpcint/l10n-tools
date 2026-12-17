import { parseDocument } from 'htmlparser2'
import { findOne } from 'domutils'
import { type Element, isTag } from 'domhandler'
import { getLineTo, type KeyEntry } from 'l10n-tools-core'
import { encodeDefaultValueAttr } from './android-xml-utils.js'
import {
  appendStartTagAttribute,
  applyTextEdits,
  assertNoStyledText,
  getAndroidXmlStringContent,
  getDefaultValueAttr,
  getElementContentIndex,
  isHtmlResource,
  L10N_ATTR_PREFIX,
  L10N_NAMESPACE_URI,
  type TextEdit,
} from './element-utils.js'
import { createAndroidKeyExtractor, extractAndroidStringsXml } from './extractor.js'

export interface MoveDefaultValuesResult {
  /** 변환한 파일 내용. `errors` 가 있으면 저장하지 않는다 */
  output: string,
  converted: number,
  /** 건너뛴 사유별 건수 */
  skipped: Record<string, number>,
  /** 파일 저장 여부와 관계없는 확인 사항 */
  notices: string[],
  errors: string[],
}

/**
 * 본문의 추출값을 `l10n:defaultValue` 로 추가한다. 본문은 수정하지 않는다 — en 본문은 이후 컴파일러가 출력한다.
 */
export function moveDefaultValues(src: string, filename: string): MoveDefaultValuesResult {
  const result: MoveDefaultValuesResult = { output: src, converted: 0, skipped: {}, notices: [], errors: [] }
  const root = parseDocument(src, { xmlMode: true, withStartIndices: true, withEndIndices: true })
  const resources = findOne(elem => elem.name == 'resources', root.children, false)
  if (resources == null) {
    return result
  }
  const skip = (reason: string) => {
    result.skipped[reason] = (result.skipped[reason] ?? 0) + 1
  }
  const edits: TextEdit[] = []
  for (const elem of resources.children) {
    if (!isTag(elem) || (elem.name != 'string' && elem.name != 'plurals')) {
      continue
    }
    if (elem.attribs['translatable'] == 'false') {
      skip('translatable="false"')
      continue
    }
    const location = `${filename}:${getLineTo(src, getElementContentIndex(elem))}`
    try {
      assertNoStyledText(elem, location)
      const bodyElem = elem.name == 'string' ? elem : getPluralsBodyItem(elem)
      if (bodyElem == null) {
        result.errors.push(`missing item tag of plurals at ${location}`)
        continue
      }
      const body = getAndroidXmlStringContent(src, bodyElem)
      if (elem.name == 'plurals' && hasOtherPluralText(src, elem, body)) {
        result.notices.push(`plurals at ${location} has forms different from other; `
          + 'they are compiled only from the base-values-locale translation')
      }
      if (elem.attribs[`${L10N_ATTR_PREFIX}defaultValue`] != null) {
        skip(`has ${L10N_ATTR_PREFIX}defaultValue`)
        if (getDefaultValueAttr(elem) !== body) {
          result.notices.push(`${L10N_ATTR_PREFIX}defaultValue differs from the body at ${location}`)
        }
        continue
      }
      if (body === '') {
        skip('empty body')
        result.notices.push(`empty body at ${location}`)
        continue
      }
      edits.push(appendStartTagAttribute(src, elem, `${L10N_ATTR_PREFIX}defaultValue`, encodeDefaultValueAttr(body, isHtmlResource(elem))))
      result.converted++
    } catch (err) {
      result.errors.push(err instanceof Error ? err.message : String(err))
    }
  }
  if (edits.length > 0 && resources.attribs['xmlns:l10n'] == null) {
    edits.push(appendStartTagAttribute(src, resources, 'xmlns:l10n', L10N_NAMESPACE_URI))
  }
  result.output = applyTextEdits(src, edits)
  return result
}

/**
 * 기본 문구는 `other` 하나이므로, 문구가 다른 form 은 en 번역이 없으면 컴파일러가 출력하지 않는다.
 * 변환 명령은 번역을 조회하지 않으므로 확인 사항으로 기록한다.
 */
function hasOtherPluralText(src: string, elem: Element, body: string): boolean {
  return elem.children.filter(isTag).filter(child => child.name == 'item')
    .some(item => getAndroidXmlStringContent(src, item) !== body)
}

/** 추출기와 같이 `quantity="other"` item, 없으면 첫 item 이 기본 문구다 */
function getPluralsBodyItem(elem: Element): Element | undefined {
  const items = elem.children.filter(isTag).filter(child => child.name == 'item')
  return items.find(item => item.attribs['quantity'] == 'other') ?? items.at(0)
}

/**
 * 변환 전 파일을 지금 규칙(「`l10n:defaultValue` → 본문」)으로, 변환 후 파일을 본문이 컴파일 결과인 규칙(「`l10n:defaultValue` 만」)으로
 * 추출해 키·복수형 여부·기본 문구·`draft` 가 다른 항목을 반환한다. 빈 기본 문구는 syncer 가 등록하지 않으므로 `null` 과 같게 비교한다.
 */
export function verifyMovedDefaultValues(before: string, after: string, filename: string): string[] {
  const beforeEntries = extractIdKeys(before, filename, false)
  const afterEntries = extractIdKeys(after, filename, true)
  const mismatches: string[] = []
  for (const key of new Set([...beforeEntries.keys(), ...afterEntries.keys()])) {
    const a = beforeEntries.get(key)
    const b = afterEntries.get(key)
    if (a == null || b == null) {
      mismatches.push(`key ${JSON.stringify(key)} is ${a == null ? 'added' : 'removed'}`)
      continue
    }
    if (a.isPlural !== b.isPlural || (a.idKey?.defaultValue || null) !== (b.idKey?.defaultValue || null) || a.idKey?.draft !== b.idKey?.draft) {
      mismatches.push(`key ${JSON.stringify(key)} at ${a.references.map(ref => `${ref.file}:${ref.loc}`).join(', ')}: `
        + `${JSON.stringify(a.idKey?.defaultValue)} becomes ${JSON.stringify(b.idKey?.defaultValue)}`)
    }
  }
  return mismatches
}

function extractIdKeys(src: string, filename: string, bodyIsCompiled: boolean): Map<string, KeyEntry> {
  const extractor = createAndroidKeyExtractor(bodyIsCompiled)
  extractAndroidStringsXml(extractor, filename, src, 1, undefined, undefined, { keyMode: 'id', bodyIsCompiled })
  return new Map(extractor.keys.toEntries().map(entry => [entry.key, entry]))
}
