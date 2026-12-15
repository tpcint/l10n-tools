import { type Element, isTag } from 'domhandler'
import { decode as decodeHtmlEntities } from 'he'
import { containsAndroidXmlSpecialChars, decodeAndroidStrings, decodeDefaultValueAttr } from './android-xml-utils.js'

/** `l10n:` 속성의 접두사. 네임스페이스 URI 가 아니라 접두사로 판별한다 */
export const L10N_ATTR_PREFIX = 'l10n:'

/** `l10n:` 속성의 네임스페이스 URI */
export const L10N_NAMESPACE_URI = 'http://github.com/tpcint/l10n-tools'

export function getElementContent(src: string, elem: Element) {
  if (elem.children.length === 0) {
    return ''
  }
  const start = elem.children.at(0)!.startIndex!
  const end = elem.children.at(-1)!.endIndex!
  return src.substring(start, end + 1)
}

export function getElementContentIndex(elem: Element) {
  if (elem.children.length === 0) {
    return elem.endIndex! + 1
  }
  return elem.children.at(0)!.startIndex!
}

export function isHtmlResource(elem: Element): boolean {
  return elem.attribs['format'] == 'html'
}

export function isCDataContent(src: string, elem: Element): boolean {
  return getElementContent(src, elem).trim().startsWith('<![CDATA[')
}

/** 리소스 본문에서 추출하는 문구. html 리소스는 마크업 그대로, 그 외는 Android 이스케이프를 해석한 값이다 */
export function getAndroidXmlStringContent(src: string, elem: Element): string {
  if (isHtmlResource(elem)) {
    return getElementContent(src, elem).trim()
  }
  let content = getElementContent(src, elem).trim()
  if (content.startsWith('<![CDATA[')) {
    content = content.substring(9, content.length - 3)
  } else {
    content = decodeAndroidStrings(content)
    if (containsAndroidXmlSpecialChars(content)) {
      content = decodeHtmlEntities(content)
    }
  }
  return content
}

/** 리소스의 `l10n:defaultValue`. 없으면 null */
export function getDefaultValueAttr(elem: Element): string | null {
  const value = elem.attribs[`${L10N_ATTR_PREFIX}defaultValue`]
  return value != null ? decodeDefaultValueAttr(value, isHtmlResource(elem)) : null
}

/**
 * html 이 아닌 리소스의 문구 안 자식 요소(`<b>`·`<xliff:g>` 등)를 오류로 처리한다. `<plurals>` 는 각 `<item>` 의 본문을 확인한다.
 * main `values/` 본문을 컴파일 결과로 출력하면 본문에 태그가 있는지가 컴파일할 때마다 바뀌므로, 스타일이 필요한 문구는 `format="html"` 로 적는다.
 */
export function assertNoStyledText(elem: Element, location: string): void {
  const bodies = elem.name == 'plurals'
    ? elem.children.filter(isTag).filter(child => child.name == 'item')
    : [elem]
  for (const body of bodies) {
    if (isHtmlResource(body) || isHtmlResource(elem)) {
      continue
    }
    const child = body.children.find(isTag)
    if (child != null) {
      throw new Error(`<${child.name}> in resource ${JSON.stringify(elem.attribs['name'])} at ${location} is not supported: `
        + 'set format="html" to use markup')
    }
  }
}

/** 요소의 본문을 `text` 로 바꾸는 치환. 빈 요소(`<string name="x"/>`)는 시작·종료 태그로 바꾼다 */
export function replaceElementContent(src: string, elem: Element, text: string): TextEdit {
  if (elem.children.length > 0) {
    return { start: elem.children.at(0)!.startIndex!, end: elem.children.at(-1)!.endIndex! + 1, text }
  }
  const end = elem.endIndex!
  if (src[end - 1] == '/') {
    return { start: end - 1, end: end + 1, text: `>${text}</${elem.name}>` }
  }
  const closeStart = src.lastIndexOf('</', end)
  return { start: closeStart, end: closeStart, text }
}

/** 시작 태그의 마지막 속성 뒤에 속성을 추가하는 치환 */
export function appendStartTagAttribute(src: string, elem: Element, name: string, encodedValue: string): TextEdit {
  let quote: string | null = null
  let index = elem.startIndex!
  for (; index < src.length; index++) {
    const c = src[index]
    if (quote != null) {
      if (c == quote) quote = null
    } else if (c == '"' || c == '\'') {
      quote = c
    } else if (c == '>') {
      break
    }
  }
  let insertAt = src[index - 1] == '/' ? index - 1 : index
  while (/\s/.test(src[insertAt - 1])) {
    insertAt--
  }
  return { start: insertAt, end: insertAt, text: ` ${name}="${encodedValue}"` }
}

export interface TextEdit {
  start: number,
  end: number,
  text: string,
}

/** 겹치지 않는 치환을 뒤쪽부터 적용한다 */
export function applyTextEdits(src: string, edits: TextEdit[]): string {
  let result = src
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    result = result.substring(0, edit.start) + edit.text + result.substring(edit.end)
  }
  return result
}
