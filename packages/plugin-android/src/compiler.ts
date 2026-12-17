import fsp from 'node:fs/promises'
import log from 'npmlog'
import * as path from 'path'
import {
  type CompileOptions,
  type CompilerConfig,
  EntryCollection,
  extractLocaleFromTransPath,
  isErrnoException,
  type KeyMode,
  listTransPaths,
  readTransEntries,
  type TransEntry,
} from 'l10n-tools-core'
import {
  buildAndroidXml,
  containsAndroidXmlSpecialChars,
  createCDataNode,
  createTextNode,
  encodeAndroidHtmlBody,
  encodeAndroidStrings,
  findFirstTagNode,
  getAndroidXmlBuilder,
  getAndroidXmlParser,
  getAttrValue,
  isCDataNode,
  isTagNode,
  isTextNode,
  parseAndroidXml,
  type XMLNode,
  type XMLTagNode,
  type XMLTextNode,
} from './android-xml-utils.js'
import { getModuleName, isDefaultModule, L10N_ATTR_PREFIX } from './extractor.js'
import { assertBaseValuesKeyMode, generateBaseValuesXml } from './base-values.js'

export async function compileToAndroidXml(
  domainName: string,
  config: CompilerConfig,
  transDir: string,
  options?: CompileOptions,
) {
  const mergeKeys = options?.mergeKeys
  if (mergeKeys != null && mergeKeys.size === 0) {
    return
  }
  const keyMode = options?.keyMode ?? 'source'
  const baseValuesLocale = options?.baseValuesLocale
  if (baseValuesLocale != null) {
    assertBaseValuesKeyMode(keyMode)
  }
  const target: CompileTarget = { transDir, mergeKeys, keyMode, baseValuesLocale }

  const modules = config.getModules()

  if (modules.length > 0) {
    // Multi-module mode
    await compileMultiModule(modules, config, target)
  } else {
    // Single res-dir mode (backward compatibility)
    await compileSingleResDir(config, target)
  }
}

interface CompileTarget {
  transDir: string,
  /** 병합 모드에서 수정할 키. 없으면 전체 모드다 */
  mergeKeys: Set<string> | undefined,
  keyMode: KeyMode,
  baseValuesLocale: string | undefined,
}

/**
 * main `values/strings.xml` 의 본문을 `base-values-locale` 번역으로 출력한다. 번역 파일이 없으면 `l10n:defaultValue` 로 출력한다.
 */
async function compileBaseValues(resDir: string, srcXml: string, transPaths: string[], target: CompileTarget) {
  const baseTransPath = transPaths.find(transPath => extractLocaleFromTransPath(transPath) === target.baseValuesLocale)
  const transEntries = baseTransPath != null ? await readTransEntries(baseTransPath) : []
  const filename = path.join(resDir, 'values', 'strings.xml')
  const newSrcXml = generateBaseValuesXml(srcXml, transEntries, filename, target.mergeKeys)
  if (newSrcXml !== srcXml) {
    await writeXml(newSrcXml, resDir, null)
  }
}

async function compileSingleResDir(config: CompilerConfig, target: CompileTarget) {
  const { transDir, keyMode } = target
  const isMerge = target.mergeKeys != null
  const resDir = config.getResDir()
  const defaultLocale = config.getDefaultLocale()
  log.info('compile', `generating res files '${resDir}/values-{locale}/strings.xml'`)

  const parser = getAndroidXmlParser()
  const builder = getAndroidXmlBuilder()

  const srcXml = await readXml(resDir, null)
  const srcXmlJson = parseAndroidXml(parser, srcXml)
  const resNode = findFirstTagNode(srcXmlJson, 'resources')
  if (resNode == null) {
    throw new Error('no resources tag')
  }

  const transPaths = await listTransPaths(transDir)
  for (const transPath of transPaths) {
    const locale = extractLocaleFromTransPath(transPath)
    if (locale === defaultLocale) {
      // The default locale's xml is the source itself; in merge mode, do not rewrite it.
      if (isMerge) continue
      await writeXml(buildAndroidXml(builder, srcXmlJson), resDir, null)
    } else {
      const transEntries = await readTransEntries(transPath)
      const dstXml = await readXml(resDir, locale, '<?xml version="1.0" encoding="utf-8"?>\n<resources></resources>')
      const newDstXml = await generateAndroidXml(locale, transEntries, srcXml, dstXml, { merge: isMerge, keyMode })
      await writeXml(newDstXml, resDir, locale)
    }
  }
  if (target.baseValuesLocale != null) {
    await compileBaseValues(resDir, srcXml, transPaths, target)
  }
}

async function compileMultiModule(modules: string[], config: CompilerConfig, target: CompileTarget) {
  const { transDir, keyMode } = target
  const isMerge = target.mergeKeys != null
  const defaultLocale = config.getDefaultLocale()
  const defaultModule = config.getDefaultModule()
  log.info('compile', `generating res files for ${modules.length} modules`)

  const parser = getAndroidXmlParser()
  const builder = getAndroidXmlBuilder()

  const transPaths = await listTransPaths(transDir)

  for (const module of modules) {
    const resDir = path.join(module, 'src', 'main', 'res')
    log.verbose('compile', `processing module '${module}'`)

    let srcXml: string
    try {
      srcXml = await readXml(resDir, null)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        log.warn('compile', `strings.xml not found for module: ${module}`)
        continue
      }
      throw err
    }

    const srcXmlJson = parseAndroidXml(parser, srcXml)
    const resNode = findFirstTagNode(srcXmlJson, 'resources')
    if (resNode == null) {
      log.warn('compile', `no resources tag in module: ${module}`)
      continue
    }

    for (const transPath of transPaths) {
      const locale = extractLocaleFromTransPath(transPath)
      if (locale === defaultLocale) {
        if (isMerge) continue
        await writeXml(buildAndroidXml(builder, srcXmlJson), resDir, null)
      } else {
        const transEntries = await readTransEntries(transPath)
        // Filter entries for this module
        const moduleTransEntries = keyMode === 'id'
          ? filterTransEntriesForResources(transEntries, resNode)
          : filterTransEntriesForModule(transEntries, module, defaultModule)
        // In merge mode, skip module/locale combinations with no PR-scope entries —
        // otherwise an empty fallback XML would be written to a missing locale file,
        // creating a brand-new values-{locale}/strings.xml unrelated to the PR scope.
        if (isMerge && moduleTransEntries.length === 0) continue
        const dstXml = await readXml(resDir, locale, '<?xml version="1.0" encoding="utf-8"?>\n<resources></resources>')
        const newDstXml = await generateAndroidXml(locale, moduleTransEntries, srcXml, dstXml, { merge: isMerge, keyMode })
        await writeXml(newDstXml, resDir, locale)
      }
    }
    if (target.baseValuesLocale != null) {
      await compileBaseValues(resDir, srcXml, transPaths, target)
    }
  }
}

/** @internal exported for testing */
export function filterTransEntriesForModule(transEntries: TransEntry[], module: string, defaultModule?: string): TransEntry[] {
  if (isDefaultModule(module, defaultModule)) {
    // Default module entries have no prefix — filter to entries without any colon-based prefix
    return transEntries.filter(entry => entry.context != null && !entry.context.includes(':'))
  }
  const moduleName = getModuleName(module)
  const prefix = `${moduleName}:`
  return transEntries
    .filter(entry => entry.context?.startsWith(prefix))
    .map(entry => ({
      ...entry,
      // Strip module prefix from context for matching
      context: entry.context!.substring(prefix.length),
    }))
}

/**
 * 공용 키 항목 중 `values/strings.xml` 에 번역 대상 리소스가 있는 항목만 선별한다.
 * 공용 키에는 모듈 접두사가 없으므로, 모듈마다 자기 리소스의 키로 판정한다.
 * @internal exported for testing
 */
export function filterTransEntriesForResources(transEntries: TransEntry[], srcResNode: XMLTagNode): TransEntry[] {
  const keys = new Set<string>()
  for (const [key, nodes] of indexResources(srcResNode.resources, 'id')) {
    if (nodes.some(node => getAttrValue(node, 'translatable') !== 'false')) {
      keys.add(key)
    }
  }
  return transEntries.filter(entry => entry.context == null && keys.has(entry.key))
}

export interface GenerateAndroidXmlOptions {
  /**
   * When true, the output is produced by patching `dstXml` in place: only the
   * string/plurals entries that correspond to a `transEntry` are added/updated/removed,
   * and every other entry in `dstXml` (including its order) is preserved as-is.
   * When false (default), the output is rebuilt from `srcXml` as the authoritative
   * structure — every entry of dstXml is replaced.
   */
  merge?: boolean,
  /**
   * `id` 이면 `transEntry.key` 를 공용 키로 간주하고, 리소스의 `l10n:key`(없으면 리소스 이름)와 대응한다.
   * `source`(default) 이면 `transEntry.context` 를 리소스 이름으로 간주하고 대응한다.
   */
  keyMode?: KeyMode,
}

// 공개 API 시그니처가 Promise<string>이라 async를 유지한다.
// oxlint-disable-next-line typescript/require-await
export async function generateAndroidXml(
  locale: string,
  transEntries: TransEntry[],
  srcXml: string,
  dstXml: string,
  options?: GenerateAndroidXmlOptions,
) {
  const parser = getAndroidXmlParser()
  const builder = getAndroidXmlBuilder()

  const srcXmlJson = parseAndroidXml(parser, srcXml)
  const resNode = findFirstTagNode(srcXmlJson, 'resources')
  if (resNode == null) {
    throw new Error('no resources tag')
  }

  const dstXmlJson = parseAndroidXml(parser, dstXml)
  const dstResNode = findFirstTagNode(dstXmlJson, 'resources')
  if (dstResNode == null) {
    throw new Error('no resources tag')
  }

  const keyMode = options?.keyMode ?? 'source'
  if (options?.merge) {
    return patchAndroidXmlMerge(transEntries, keyMode, resNode, dstResNode, dstXmlJson, builder)
  }
  return rebuildAndroidXml(transEntries, keyMode, resNode, dstResNode, dstXmlJson, builder)
}

/**
 * 리소스에 대응하는 번역 항목의 조회 키. `id` 이면 공용 키, `source` 이면 리소스 이름(context)이다.
 */
function getResourceLookupKey(node: XMLTagNode, name: string, keyMode: KeyMode): string {
  if (keyMode === 'id') {
    return getAttrValue(node, `${L10N_ATTR_PREFIX}key`) ?? name
  }
  return name
}

function findTransEntry(trans: EntryCollection<TransEntry>, lookupKey: string, keyMode: KeyMode): TransEntry | null {
  return keyMode === 'id' ? trans.find(null, lookupKey) : trans.find(lookupKey, null)
}

/**
 * `l10n:` 속성을 제거한 노드를 반환한다. `values-xx` 에는 `xmlns:l10n` 선언이 없어서,
 * 속성을 그대로 복사하면 선언되지 않은 접두사가 된다.
 */
function withoutL10nAttrs(node: XMLTagNode): XMLTagNode {
  const attrs = node[':@']
  if (attrs == null) {
    return node
  }
  const attrPrefix = `@_${L10N_ATTR_PREFIX}`
  const entries = Object.entries(attrs).filter(([attrName]) => !attrName.startsWith(attrPrefix))
  if (entries.length === Object.keys(attrs).length) {
    return node
  }
  const { ':@': _, ...rest } = node
  if (entries.length === 0) {
    return rest
  }
  return { ...rest, ':@': Object.fromEntries(entries) }
}

function rebuildAndroidXml(
  transEntries: TransEntry[],
  keyMode: KeyMode,
  srcResNode: XMLTagNode,
  dstResNode: XMLTagNode,
  dstXmlJson: ReturnType<typeof parseAndroidXml>,
  builder: ReturnType<typeof getAndroidXmlBuilder>,
): string {
  const trans = EntryCollection.loadEntries(transEntries)
  const dstResources: XMLNode[] = []
  let passingText = false
  for (const node of srcResNode.resources) {
    if (isTextNode(node)) {
      if (passingText) {
        passingText = false
      } else {
        dstResources.push(node)
      }
      continue
    }

    if (isTagNode(node, 'string')) {
      // translatable="false" 인 태그는 스킵
      const translatable = getAttrValue(node, 'translatable')
      if (translatable == 'false') {
        passingText = true
        continue
      }
      const name = getAttrValue(node, 'name')
      if (name == null) {
        passingText = true
        continue
      }
      const transEntry = findTransEntry(trans, getResourceLookupKey(node, name, keyMode), keyMode)
      if (transEntry == null) {
        passingText = true
        continue
      }
      const value = transEntry.messages.other
      if (!value) {
        passingText = true
        continue
      }
      const valueNode = createValueNode(node, node.string, value)
      dstResources.push(withoutL10nAttrs({ ...node, string: [valueNode] }))
    } else if (isTagNode(node, 'plurals')) {
      const translatable = getAttrValue(node, 'translatable')
      if (translatable == 'false') {
        passingText = true
        continue
      }
      const name = getAttrValue(node, 'name')
      if (name == null) {
        passingText = true
        continue
      }
      const transEntry = findTransEntry(trans, getResourceLookupKey(node, name, keyMode), keyMode)
      if (transEntry == null) {
        passingText = true
        continue
      }
      if (Object.keys(transEntry.messages).length == 0) {
        passingText = true
        continue
      }
      const pluralsNode = buildPluralsNode(node, transEntry.messages)
      if (pluralsNode == null) {
        passingText = true
        continue
      }
      dstResources.push(pluralsNode)
    } else {
      dstResources.push(node)
    }
  }

  dstResNode.resources = dstResources
  return buildAndroidXml(builder, dstXmlJson)
}

function patchAndroidXmlMerge(
  transEntries: TransEntry[],
  keyMode: KeyMode,
  srcResNode: XMLTagNode,
  dstResNode: XMLTagNode,
  dstXmlJson: ReturnType<typeof parseAndroidXml>,
  builder: ReturnType<typeof getAndroidXmlBuilder>,
): string {
  const srcNodesByKey = indexResources(srcResNode.resources, keyMode)
  const dstResources = [...dstResNode.resources]

  for (const transEntry of transEntries) {
    const lookupKey = keyMode === 'id' ? transEntry.key : transEntry.context
    if (lookupKey == null) continue

    const srcNodes = srcNodesByKey.get(lookupKey)
    if (srcNodes == null) {
      // PR-scope key not found in default values — drop it from dst as well.
      // 공용 키는 리소스 이름을 알 수 없으므로 dst 를 수정하지 않는다.
      if (keyMode === 'source') {
        removeFromResourcesByName(dstResources, lookupKey)
      }
      continue
    }

    for (const srcNode of srcNodes) {
      const name = getAttrValue(srcNode, 'name')!
      if (isTagNode(srcNode, 'string')) {
        const translatable = getAttrValue(srcNode, 'translatable')
        if (translatable === 'false') continue
        const value = transEntry.messages.other
        if (!value) {
          removeFromResourcesByName(dstResources, name)
          continue
        }
        const newNode = withoutL10nAttrs({ ...srcNode, string: [createValueNode(srcNode, srcNode.string, value)] })
        replaceOrAppendByName(dstResources, name, newNode)
      } else if (isTagNode(srcNode, 'plurals')) {
        const translatable = getAttrValue(srcNode, 'translatable')
        if (translatable === 'false') continue
        if (Object.keys(transEntry.messages).length == 0) {
          removeFromResourcesByName(dstResources, name)
          continue
        }
        const pluralsNode = buildPluralsNode(srcNode, transEntry.messages)
        if (pluralsNode == null) continue
        replaceOrAppendByName(dstResources, name, pluralsNode)
      }
    }
  }

  dstResNode.resources = dstResources
  return buildAndroidXml(builder, dstXmlJson)
}

function buildPluralsNode(srcNode: XMLTagNode, messages: TransEntry['messages']): XMLTagNode | null {
  let plFirstTextNode: XMLTextNode | null = null
  let plLastTextNode: XMLTextNode | null = null
  const plurals = srcNode.plurals
  if (isTextNode(plurals[0])) {
    plFirstTextNode = plurals[0]
  }
  if (isTextNode(plurals[plurals.length - 1])) {
    plLastTextNode = plurals[plurals.length - 1] as XMLTextNode
  }

  let itemNode = findFirstTagNode(plurals, 'item', { quantity: 'other' })
  if (itemNode == null) {
    itemNode = findFirstTagNode(plurals, 'item')
  }
  if (itemNode == null) return null

  const dstPlurals: XMLNode[] = []
  for (const [key, value] of Object.entries(messages)) {
    if (plFirstTextNode != null) {
      dstPlurals.push({ ...plFirstTextNode })
    }
    const valueNode = createValueNode(itemNode, itemNode.item, value)
    dstPlurals.push({ ...itemNode, 'item': [valueNode], ':@': { '@_quantity': key } })
  }
  if (plLastTextNode != null) {
    dstPlurals.push({ ...plLastTextNode })
  }
  return withoutL10nAttrs({ ...srcNode, plurals: dstPlurals })
}

/**
 * 조회 키마다 대응하는 리소스 목록. 공용 키는 한 모듈의 여러 리소스가 같은 `l10n:key` 를 쓸 수 있으므로 모두 기록한다.
 * 원문 키 모드의 조회 키는 리소스 이름이므로 마지막 리소스 하나만 기록한다.
 */
function indexResources(resources: XMLNode[], keyMode: KeyMode): Map<string, XMLTagNode[]> {
  const map = new Map<string, XMLTagNode[]>()
  for (const node of resources) {
    if (isTextNode(node)) continue
    if (!isTagNode(node, 'string') && !isTagNode(node, 'plurals')) continue
    const name = getAttrValue(node, 'name')
    if (name == null) continue
    const lookupKey = getResourceLookupKey(node, name, keyMode)
    const nodes = keyMode === 'id' ? map.get(lookupKey) ?? [] : []
    nodes.push(node)
    map.set(lookupKey, nodes)
  }
  return map
}

function findIndexByName(resources: XMLNode[], name: string): number {
  for (let i = 0; i < resources.length; i++) {
    const node = resources[i]
    if (isTextNode(node)) continue
    if (!isTagNode(node, 'string') && !isTagNode(node, 'plurals')) continue
    if (getAttrValue(node, 'name') === name) return i
  }
  return -1
}

function replaceOrAppendByName(resources: XMLNode[], name: string, newNode: XMLTagNode): void {
  const idx = findIndexByName(resources, name)
  if (idx >= 0) {
    resources[idx] = newNode
    return
  }
  // Append: keep <resources> whitespace stable. Insert before any trailing whitespace
  // text node (so </resources> stays on its own line), preceded by an inter-element
  // whitespace node sampled from the existing children (so the new entry lines up
  // with the surrounding indentation).
  const indent = sampleInterElementWhitespace(resources) ?? '\n    '
  const lastIdx = resources.length - 1
  const last = lastIdx >= 0 ? resources[lastIdx] : null
  if (last != null && isTextNode(last)) {
    resources.splice(lastIdx, 0, createTextNode(indent), newNode)
  } else {
    resources.push(createTextNode(indent), newNode, createTextNode('\n'))
  }
}

function sampleInterElementWhitespace(resources: XMLNode[]): string | null {
  for (const node of resources) {
    if (!isTextNode(node)) continue
    // Look for an indentation pattern (newline followed by non-empty whitespace).
    // Skip pure '\n' which is typical of the closing </resources> margin.
    if (/^\n[ \t]+$/.test(node['#text'])) return node['#text']
  }
  return null
}

function removeFromResourcesByName(resources: XMLNode[], name: string): void {
  const idx = findIndexByName(resources, name)
  if (idx < 0) return
  // Also drop the immediately preceding text node (typically indentation/newline)
  // so we don't leave a dangling whitespace-only line where the entry was.
  if (idx > 0 && isTextNode(resources[idx - 1])) {
    resources.splice(idx - 1, 2)
  } else {
    resources.splice(idx, 1)
  }
}

function createValueNode(node: XMLTagNode, children: XMLNode[], value: string) {
  const format = getAttrValue(node, 'format')
  if (format === 'html') {
    return createTextNode(encodeAndroidHtmlBody(value))
  } else {
    // CDATA 노드인 경우 CDATA를 그대로 살려서 스트링만 교체
    if (children.some(node => isCDataNode(node))) {
      return createCDataNode(value)
    } else if (containsAndroidXmlSpecialChars(value)) {
      return createCDataNode(encodeAndroidStrings(value, false))
    } else {
      // 그 외의 경우는 android string encoding 하여 사용
      return createTextNode(encodeAndroidStrings(value, false))
    }
  }
}

async function readXml(resDir: string, locale: string | null, fallback?: string): Promise<string> {
  let targetPath: string
  if (locale == null) {
    targetPath = path.join(resDir, 'values', 'strings.xml')
  } else {
    targetPath = path.join(resDir, 'values-' + locale, 'strings.xml')
  }

  try {
    return await fsp.readFile(targetPath, { encoding: 'utf-8' })
  } catch (err) {
    if (fallback !== undefined && isErrnoException(err, 'ENOENT')) {
      return fallback
    }
    throw err
  }
}

async function writeXml(xml: string, resDir: string, locale: string | null) {
  let targetPath: string
  if (locale == null) {
    targetPath = path.join(resDir, 'values', 'strings.xml')
  } else {
    targetPath = path.join(resDir, 'values-' + locale, 'strings.xml')
  }
  await fsp.mkdir(path.dirname(targetPath), { recursive: true })
  await fsp.writeFile(targetPath, xml, { encoding: 'utf-8' })
}
