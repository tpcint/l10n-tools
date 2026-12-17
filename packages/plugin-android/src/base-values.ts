import log from 'npmlog'
import { parseDocument } from 'htmlparser2'
import { findOne } from 'domutils'
import { type Element, isTag, isText } from 'domhandler'
import { EntryCollection, getLineTo, type KeyMode, type TransEntry, type TransPluralKey } from 'l10n-tools-core'
import { encodeAndroidHtmlBody, encodeAndroidTextBody } from './android-xml-utils.js'
import {
  applyTextEdits,
  assertNoStyledText,
  getAndroidXmlStringContent,
  getDefaultValueAttr,
  getElementContentIndex,
  isCDataContent,
  isHtmlResource,
  L10N_ATTR_PREFIX,
  replaceElementContent,
  type TextEdit,
} from './element-utils.js'

/**
 * `base-values-locale` 은 공용 키 방식에서만 쓸 수 있다. 원문 키 방식이면 본문(en)이 원문 키가 된다.
 */
export function assertBaseValuesKeyMode(keyMode: KeyMode | undefined): void {
  if (keyMode !== 'id') {
    throw new Error(`base-values-locale requires id key mode, but the key mode is ${keyMode ?? 'source'}. `
      + 'If the tag uses id keys, run \'l10n download\' first')
  }
}

const PLURAL_KEYS: TransPluralKey[] = ['zero', 'one', 'two', 'few', 'many', 'other']

/**
 * main `values/strings.xml` 의 본문을 `base-values-locale` 번역으로 출력한다.
 * 본문 값은 「번역 → `l10n:defaultValue` → 기존 본문 유지」 순이다. 주석·속성·리소스 순서를 유지하도록 본문 문자열만 치환한다.
 * @param baseTransEntries `base-values-locale` 의 번역 항목
 * @param mergeKeys 지정하면 이 키를 쓰는 리소스만 수정한다
 */
export function generateBaseValuesXml(
  src: string,
  baseTransEntries: TransEntry[],
  filename: string,
  mergeKeys?: Set<string>,
): string {
  const root = parseDocument(src, { xmlMode: true, withStartIndices: true, withEndIndices: true })
  const resources = findOne(elem => elem.name == 'resources', root.children, false)
  if (resources == null) {
    return src
  }
  const trans = EntryCollection.loadEntries(baseTransEntries)
  const edits: TextEdit[] = []
  for (const elem of resources.children) {
    if (!isTag(elem) || (elem.name != 'string' && elem.name != 'plurals')) {
      continue
    }
    const name = elem.attribs['name']
    if (name == null || elem.attribs['translatable'] == 'false') {
      continue
    }
    const key = elem.attribs[`${L10N_ATTR_PREFIX}key`] ?? name
    if (mergeKeys != null && !mergeKeys.has(key)) {
      continue
    }
    const location = `${filename}:${getLineTo(src, getElementContentIndex(elem))}`
    assertNoStyledText(elem, location)
    const messages = trans.find(null, key)?.messages
    const edit = elem.name == 'string'
      ? buildStringEdit(src, elem, messages, location)
      : buildPluralsEdit(src, elem, messages, location)
    if (edit != null) {
      edits.push(edit)
    }
  }
  return applyTextEdits(src, edits)
}

/**
 * `l10n:defaultValue` 를 출력할 때는 기존 본문의 추출값이 그 값과 같으면 본문을 수정하지 않는다.
 * 추출은 Android 표기의 일부(문장 중간의 공백 보존 따옴표, 줄바꿈 축약)를 문자 그대로의 값으로 바꾸므로, 다시 인코딩하면 화면 표시가 달라질 수 있다.
 * 번역은 `values-xx` 와 같이 항상 인코딩해 출력한다.
 */
function buildStringEdit(src: string, elem: Element, messages: TransEntry['messages'] | undefined, location: string): TextEdit | null {
  const translation = messages?.other
  if (translation) {
    return replaceElementContent(src, elem, encodeBody(src, elem, translation))
  }
  const defaultValue = readDefaultValue(elem, location)
  if (!defaultValue) {
    log.warn('compile', `no base-values-locale translation nor ${L10N_ATTR_PREFIX}defaultValue for ${location}; keeping the body`)
    return null
  }
  if (readBody(src, elem) === defaultValue) {
    return null
  }
  return replaceElementContent(src, elem, encodeBody(src, elem, defaultValue))
}

/**
 * Android 는 해당 quantity 의 item 이 없으면 `other` 를 쓰고, `other` 도 없으면 조회가 실패한다.
 * 그래서 번역은 `other` 가 있을 때만 쓰고, 없으면 `l10n:defaultValue` 를 `other` item 하나로 출력한다.
 */
function buildPluralsEdit(src: string, elem: Element, messages: TransEntry['messages'] | undefined, location: string): TextEdit | null {
  const items = elem.children.filter(isTag).filter(child => child.name == 'item')
  const template = items.find(item => item.attribs['quantity'] == 'other') ?? items.at(0)
  if (template == null) {
    log.warn('compile', `missing item tag of plurals at ${location}`)
    return null
  }
  let forms: [TransPluralKey, string][]
  if (messages?.other) {
    forms = PLURAL_KEYS.filter(quantity => messages[quantity]).map(quantity => [quantity, messages[quantity]!])
  } else {
    const defaultValue = readDefaultValue(elem, location)
    if (!defaultValue) {
      log.warn('compile', `no base-values-locale translation nor ${L10N_ATTR_PREFIX}defaultValue for ${location}; keeping the body`)
      return null
    }
    forms = [['other', defaultValue]]
  }
  const first = elem.children.at(0)
  const last = elem.children.at(-1)
  const indent = first != null && isText(first) && /^\s+$/.test(first.data) ? first.data : '\n        '
  const closing = last != null && isText(last) && /^\s+$/.test(last.data) ? last.data : '\n    '
  const body = forms
    .map(([quantity, value]) => `${indent}<item quantity="${quantity}">${encodeBody(src, template, value)}</item>`)
    .join('') + closing
  return replaceElementContent(src, elem, body)
}

function readDefaultValue(elem: Element, location: string): string | null {
  try {
    return getDefaultValueAttr(elem)
  } catch (err) {
    throw new Error(`invalid ${L10N_ATTR_PREFIX}defaultValue at ${location}: ${err instanceof Error ? err.message : String(err)}`)
  }
}

function readBody(src: string, elem: Element): string | null {
  try {
    return getAndroidXmlStringContent(src, elem)
  } catch {
    return null
  }
}

/** 기존 본문이 CDATA 면 CDATA 를 유지한다. `values-xx` 출력이 main 본문의 CDATA 여부를 따르므로 CDATA 로 바꾸지 않는다 */
function encodeBody(src: string, elem: Element, value: string): string {
  if (isHtmlResource(elem)) {
    return encodeAndroidHtmlBody(value)
  }
  if (isCDataContent(src, elem)) {
    return `<![CDATA[${value}]]>`
  }
  return encodeAndroidTextBody(value)
}
