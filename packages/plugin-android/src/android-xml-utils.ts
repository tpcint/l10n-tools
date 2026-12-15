import { XMLBuilder, XMLParser } from 'fast-xml-parser'
import { parseDocument } from 'htmlparser2'
import { type ChildNode, isCDATA, isComment, isTag, isText } from 'domhandler'
import { decode as decodeHtmlEntities } from 'he'

type Alphabet =
  'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' |
  'k' | 'l' | 'm' | 'n' | 'o' | 'p' | 'q' | 'r' | 's' | 't' |
  'u' | 'v' | 'w' | 'x' | 'y' | 'z'
type XMLNodeList = XMLNode[]

export type XMLNode = XMLTextNode | XMLCDataNode | XMLTagNode

export type XMLTextNode = {
  '#text': string,
}

export type XMLCDataNode = {
  '#cdata': [{
    '#text': string,
  }],
}

export type XMLTagNode = {
  [tagName: `${Alphabet}${string}`]: XMLNodeList,
  ':@'?: {
    [nameKey: `@_${string}`]: string,
  },
}

export function getAndroidXmlParser(): XMLParser {
  return new XMLParser({
    ignoreAttributes: false,
    alwaysCreateTextNode: true,
    preserveOrder: true,
    trimValues: false,
    cdataPropName: '#cdata',
  })
}

export function getAndroidXmlBuilder(): XMLBuilder {
  return new XMLBuilder({
    ignoreAttributes: false,
    preserveOrder: true,
    processEntities: false,
    cdataPropName: '#cdata',
  })
}

export function parseAndroidXml(parser: XMLParser, src: string): XMLNodeList {
  const srcJson = parser.parse(src) as XMLNodeList
  for (const [i, child] of srcJson.entries()) {
    if ('?xml' in child) {
      srcJson.splice(i + 1, 0, createTextNode('\n'))
      break
    }
  }
  return srcJson
}

export function buildAndroidXml(builder: XMLBuilder, xmlJson: XMLNodeList): string {
  return builder.build(xmlJson)
}

export function findFirstTagNode(nodeList: XMLNodeList, tagName: string, attrs?: { [attrName: string]: string }): XMLTagNode | null {
  for (const node of nodeList) {
    if (isTagNode(node, tagName)) {
      if (attrs != null) {
        let matchAttrs = true
        for (const [attrName, attrValue] of Object.entries(attrs)) {
          if (getAttrValue(node, attrName) != attrValue) {
            matchAttrs = false
            break
          }
        }
        if (!matchAttrs) {
          continue
        }
      }
      return node
    }
  }
  return null
}

export function isTextNode(node: XMLNode): node is XMLTextNode {
  return '#text' in node
}

export function isCDataNode(node: XMLNode): node is XMLCDataNode {
  return '#cdata' in node
}

export function isTagNode(node: XMLNode, tagName: string): node is XMLTagNode {
  return tagName in node
}

export function getAttrValue(node: XMLTagNode, attrName: string): string | null {
  return node[':@']?.[`@_${attrName}`] ?? null
}

export function createTextNode(text: string): XMLTextNode {
  return { '#text': text }
}

export function createCDataNode(text: string): XMLCDataNode {
  return { '#cdata': [createTextNode(text)] }
}

export function encodeAndroidStrings(value: string, isHtml: boolean): string {
  const searchRegex = isHtml ? /'/g : /[\n'"@]/g
  value = value.replace(searchRegex, m => {
    switch (m) {
      case '"':
      case '\'':
      case '@':
        return '\\' + m
      case '\n':
        return '\\n'
      default:
        throw new Error(`unknown android escape code: ${m}`)
    }
  })
  if (value.match(/(^\s|\s$)/)) {
    value = '"' + value + '"'
  }
  return value
}

export function containsAndroidXmlSpecialChars(value: string): boolean {
  return /[<>&]/.test(value)
}

export function decodeAndroidStrings(value: string): string {
  if (value.startsWith('"') && value.endsWith('"')) {
    value = value.substring(1, value.length - 1)
  }
  return value.replace(/\\(["'@nu])([0-9A-F]{4})?/g, (m: string, p1: string, p2: string | undefined) => {
    switch (p1) {
      case '"':
      case '\'':
      case '@':
        return p1
      case 'n':
        return '\n'
      case 'u':
        if (!p2 || p2.length != 4) {
          throw new Error(`invalid android unicode escape code: ${p1}${p2} of '${value}'`)
        }
        return String.fromCharCode(parseInt(p2, 16))
      default:
        throw new Error(`unknown android escape code: ${p1} of '${value}'`)
    }
  })
}

/** XML 텍스트에 그대로 쓸 수 없는 `&`·`<`·`>` 를 엔티티로 바꾼다 */
export function escapeXmlText(value: string): string {
  return value.replace(/[&<>]/g, m => m === '&' ? '&amp;' : m === '<' ? '&lt;' : '&gt;')
}

/** 큰따옴표로 감싸는 XML 속성 값으로 바꾼다. 탭·줄바꿈은 XML 파서가 공백으로 바꾸므로 문자 참조로 적는다 */
export function escapeXmlAttr(value: string): string {
  return value.replace(/[&<>"\t\n\r]/g, m => {
    switch (m) {
      case '&': return '&amp;'
      case '<': return '&lt;'
      case '>': return '&gt;'
      case '"': return '&quot;'
      default: return `&#${m.charCodeAt(0)};`
    }
  })
}

/**
 * `l10n:defaultValue` 속성을 XML 디코딩한 값을 기본 문구로 바꾼다.
 * html 이 아닌 리소스는 본문과 같은 Android 이스케이프(`\n`·`\'`)로 적고, html 리소스는 본문처럼 마크업 그대로 적는다.
 */
export function decodeDefaultValueAttr(value: string, isHtml: boolean): string {
  return isHtml ? value : decodeAndroidStrings(value)
}

/** {@link decodeDefaultValueAttr} 로 읽으면 `value` 가 되는 XML 속성 값 */
export function encodeDefaultValueAttr(value: string, isHtml: boolean): string {
  return escapeXmlAttr(isHtml ? value : encodeAndroidStrings(value, false))
}

/** html 이 아닌 리소스의 본문. CDATA 로 감싸지 않은 본문에 쓴다 */
export function encodeAndroidTextBody(value: string): string {
  return escapeXmlText(encodeAndroidStrings(value, false))
}

/**
 * `format="html"` 리소스의 본문. 값은 출처와 관계없이 Android 표기로 간주한다.
 * 태그 구조는 그대로 두고 텍스트와 속성 값만 디코딩한 뒤 다시 인코딩하므로, `R&D`·`&nbsp;` 같은 입력도 올바른 XML 이 된다.
 * - 텍스트: 백슬래시 시퀀스와 큰따옴표(공백 보존 표기)는 그대로 두고, 이스케이프되지 않은 작은따옴표만 `\'` 로 바꾼다
 * - 속성 값: XML 속성 값으로만 인코딩한다. Android 이스케이프는 속성에 적용되지 않는다
 */
export function encodeAndroidHtmlBody(value: string): string {
  // 태그를 시작하지 않는 `<`(`<5%`)는 파서가 텍스트에서 삭제하므로 미리 엔티티로 바꾼다
  const doc = parseDocument(value.replace(/<(?![A-Za-z_/!?])/g, '&lt;'), { xmlMode: true, decodeEntities: false })
  let body: string
  try {
    body = doc.children.map(serializeHtmlNode).join('')
  } catch (err) {
    throw new Error(`cannot encode html value ${JSON.stringify(value)}: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (/(^\s|\s$)/.test(value)) {
    body = '"' + body + '"'
  }
  return body
}

/** 텍스트·속성 값은 인코딩하므로, 태그·속성 이름만 확인하면 직렬화 결과가 올바른 XML 이다 */
const XML_NAME_PATTERN = /^[A-Za-z_:][\w.:-]*$/

function assertXmlName(name: string): string {
  if (!XML_NAME_PATTERN.test(name)) {
    throw new Error(`invalid XML name ${JSON.stringify(name)}`)
  }
  return name
}

function serializeHtmlNode(node: ChildNode): string {
  if (isText(node)) {
    return escapeXmlText(escapeAndroidApostrophes(decodeEntityReferences(node.data)))
  }
  if (isTag(node)) {
    assertXmlName(node.name)
    const attrs = Object.entries(node.attribs)
      .map(([name, attrValue]) => ` ${assertXmlName(name)}="${escapeXmlAttr(decodeEntityReferences(attrValue))}"`)
      .join('')
    if (node.children.length === 0) {
      return `<${node.name}${attrs}/>`
    }
    return `<${node.name}${attrs}>${node.children.map(serializeHtmlNode).join('')}</${node.name}>`
  }
  if (isCDATA(node)) {
    return `<![CDATA[${node.children.map(child => isText(child) ? child.data : '').join('')}]]>`
  }
  if (isComment(node)) {
    if (node.data.includes('--')) {
      throw new Error('comment must not contain "--"')
    }
    return `<!--${node.data}-->`
  }
  return ''
}

/** 세미콜론으로 끝나는 엔티티 참조만 디코딩한다. `&notices` 처럼 끝나지 않은 이름은 문자 그대로 둔다 */
function decodeEntityReferences(text: string): string {
  return text.replace(/&(?:#\d+|#x[0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/g, m => decodeHtmlEntities(m))
}

/** 작은따옴표 앞에 연속된 백슬래시가 홀수 개면 이미 이스케이프된 것이다 (`\\'` 는 백슬래시 문자 뒤의 따옴표) */
function escapeAndroidApostrophes(text: string): string {
  return text.replace(/(\\*)'/g, (m: string, backslashes: string) => backslashes.length % 2 === 1 ? m : `${backslashes}\\'`)
}
