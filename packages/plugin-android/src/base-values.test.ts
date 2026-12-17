import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { DomainConfig, type KeyEntry, readKeyEntries, type TransEntry, writeAllTransEntries } from 'l10n-tools-core'
import { assertBaseValuesKeyMode, generateBaseValuesXml } from './base-values.js'
import { compileToAndroidXml } from './compiler.js'
import { extractAndroidKeys } from './extractor.js'
import { moveDefaultValues, verifyMovedDefaultValues } from './move-default-values.js'

const NS = 'xmlns:l10n="http://github.com/tpcint/l10n-tools"'

function trans(key: string, messages: TransEntry['messages']): TransEntry {
  return { context: null, key, messages, flag: null }
}

describe('generateBaseValuesXml', () => {
  it('writes the translation, then l10n:defaultValue, keeping everything else', () => {
    const src = `<?xml version="1.0" encoding="utf-8"?>
<resources ${NS}>
    <!-- 공개 버튼 -->
    <string
        name="publish_button"
        l10n:defaultValue="공개">공개</string>
    <string name="untranslated" l10n:defaultValue="미번역">미번역</string>
    <string name="changed_ko" l10n:defaultValue="새 문구">이전 문구</string>
    <string name="app_name" translatable="false">LIKEY</string>
    <string name="registered">등록된 키</string>
    <string name="empty"/>
</resources>
`
    const out = generateBaseValuesXml(src, [
      trans('publish_button', { other: 'Publish' }),
      trans('registered', { other: 'Registered' }),
      trans('empty', { other: 'Now filled' }),
      trans('app_name', { other: 'must not be used' }),
    ], 'strings.xml')
    assert.equal(out, `<?xml version="1.0" encoding="utf-8"?>
<resources ${NS}>
    <!-- 공개 버튼 -->
    <string
        name="publish_button"
        l10n:defaultValue="공개">Publish</string>
    <string name="untranslated" l10n:defaultValue="미번역">미번역</string>
    <string name="changed_ko" l10n:defaultValue="새 문구">새 문구</string>
    <string name="app_name" translatable="false">LIKEY</string>
    <string name="registered">Registered</string>
    <string name="empty">Now filled</string>
</resources>
`)
  })

  it('keeps the body when its extracted value equals l10n:defaultValue', () => {
    const src = `<resources ${NS}>
    <string name="quoted" l10n:defaultValue="&quot;공백&quot; 보존">"공백" 보존</string>
</resources>`
    assert.equal(generateBaseValuesXml(src, [], 'strings.xml'), src)
  })

  it('encodes the translation even when the extracted body equals it', () => {
    const src = '<resources>\n    <string name="quoted">Hello "world"</string>\n</resources>'
    assert.equal(generateBaseValuesXml(src, [trans('quoted', { other: 'Hello "world"' })], 'strings.xml'),
      '<resources>\n    <string name="quoted">Hello \\"world\\"</string>\n</resources>')
  })

  it('keeps the body and warns when there is neither a translation nor l10n:defaultValue', () => {
    const src = '<resources><string name="registered">등록된 키</string></resources>'
    assert.equal(generateBaseValuesXml(src, [], 'strings.xml'), src)
  })

  it('encodes html, CDATA and plain bodies', () => {
    const src = `<resources>
    <string name="html" format="html">한국어 <b>굵게</b></string>
    <string name="cdata"><![CDATA[관심사 & 해시태그]]></string>
    <string name="plain">평문</string>
</resources>`
    const out = generateBaseValuesXml(src, [
      trans('html', { other: 'Don\'t <font color=\'red\'>R&D</font>' }),
      trans('cdata', { other: 'Interests & hashtags' }),
      trans('plain', { other: 'It\'s <plain> & "quoted"\nnext' }),
    ], 'strings.xml')
    assert.equal(out, `<resources>
    <string name="html" format="html">Don\\'t <font color="red">R&amp;D</font></string>
    <string name="cdata"><![CDATA[Interests & hashtags]]></string>
    <string name="plain">It\\'s &lt;plain&gt; &amp; \\"quoted\\"\\nnext</string>
</resources>`)
  })

  it('writes every form of a plural translation that has other, otherwise l10n:defaultValue as other', () => {
    const src = `<resources ${NS}>
    <plurals name="left_days" l10n:defaultValue="%d일 남음">
        <item quantity="other">%d일 남음</item>
    </plurals>
    <plurals name="partial" l10n:defaultValue="%d개">
        <item quantity="other">%d개</item>
    </plurals>
</resources>`
    const out = generateBaseValuesXml(src, [
      trans('left_days', { other: '%d days left', one: '%d day left' }),
      trans('partial', { one: '%d item' }),
    ], 'strings.xml')
    assert.equal(out, `<resources ${NS}>
    <plurals name="left_days" l10n:defaultValue="%d일 남음">
        <item quantity="one">%d day left</item>
        <item quantity="other">%d days left</item>
    </plurals>
    <plurals name="partial" l10n:defaultValue="%d개">
        <item quantity="other">%d개</item>
    </plurals>
</resources>`)
  })

  it('updates only the resources of mergeKeys, matching by l10n:key', () => {
    const src = `<resources ${NS}>
    <string name="publish_cta" l10n:key="publish_button" l10n:defaultValue="공개">공개</string>
    <string name="other_key" l10n:defaultValue="다른 키">다른 키</string>
</resources>`
    const out = generateBaseValuesXml(src, [
      trans('publish_button', { other: 'Publish' }),
      trans('other_key', { other: 'Other' }),
    ], 'strings.xml', new Set(['publish_button']))
    assert.equal(out, `<resources ${NS}>
    <string name="publish_cta" l10n:key="publish_button" l10n:defaultValue="공개">Publish</string>
    <string name="other_key" l10n:defaultValue="다른 키">다른 키</string>
</resources>`)
  })

  it('throws for markup in a non-html resource', () => {
    const src = '<resources>\n    <string name="styled"><b>굵게</b></string>\n</resources>'
    assert.throws(() => generateBaseValuesXml(src, [], 'strings.xml'), /<b> in resource "styled" at strings\.xml:2 is not supported/)
  })

  it('requires id key mode', () => {
    assert.throws(() => assertBaseValuesKeyMode('source'), /base-values-locale requires id key mode, but the key mode is source/)
    assert.doesNotThrow(() => assertBaseValuesKeyMode('id'))
  })
})

describe('en fallback flow', () => {
  const MODULE_XMLS: Record<string, string> = {
    app: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <!-- 공통 -->
    <string name="app_name" translatable="false">LIKEY</string>
    <string name="publish_button">공개</string>
    <string name="login_to_facebook">Start with Facebook</string>
    <string name="sign_up_ask" format="html">계정이 없으신가요? <font color="#FF424D">회원가입</font></string>
    <string name="interest_title"><![CDATA[관심사 & 해시태그]]></string>
    <string name="escaped">&lt;b&gt;%1$s&lt;/b&gt;님의 \\'선물\\'</string>
    <string name="multi_line">첫 줄\\n둘째 줄</string>
    <plurals name="left_days">
        <item quantity="other">%d일 남음</item>
    </plurals>
</resources>
`,
    feature: `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools">
    <string name="publish_cta" tools:ignore="MissingTranslation">공개</string>
    <string name="feature_only">기능 문구</string>
</resources>
`,
  }
  const LOCALES = ['ko', 'en', 'ja']
  const EN: Record<string, TransEntry['messages']> = {
    publish_button: { other: 'Publish' },
    login_to_facebook: { other: 'Start with Facebook' },
    sign_up_ask: { other: 'Don\'t have an account? <font color="#FF424D">Sign up</font>' },
    interest_title: { other: 'Interests & hashtags' },
    left_days: { one: '%d day left', other: '%d days left' },
    publish_cta: { other: 'Publish now' },
  }

  let root: string
  let originals: Record<string, string>
  let keysAfterConversion: KeyEntry[]

  function srcPath(module: string, dir = 'values') {
    return path.join(root, module, 'src', 'main', 'res', dir, 'strings.xml')
  }

  function domainConfig(baseValuesLocale?: string): DomainConfig {
    const modules = Object.keys(MODULE_XMLS).map(module => path.join(root, module))
    return new DomainConfig({
      'type': 'android',
      'tag': 'android',
      'locales': LOCALES,
      modules,
      'base-values-locale': baseValuesLocale,
      'outputs': [{ type: 'android', modules }],
    })
  }

  async function extract(config: DomainConfig): Promise<KeyEntry[]> {
    const keysPath = path.join(root, `keys-${Math.random()}.json`)
    await extractAndroidKeys('android', config, keysPath, { keyMode: 'id' })
    return await readKeyEntries(keysPath)
  }

  async function writeTrans(keys: KeyEntry[]): Promise<string> {
    const transDir = await fsp.mkdtemp(path.join(root, 'trans-'))
    await writeAllTransEntries(transDir, {
      ko: keys.map(entry => trans(entry.key, { other: entry.idKey!.defaultValue! })),
      en: keys.filter(entry => EN[entry.key] != null).map(entry => trans(entry.key, EN[entry.key])),
      ja: keys.map(entry => trans(entry.key, { other: `[ja] ${entry.key}` })),
    })
    return transDir
  }

  before(async () => {
    root = await fsp.mkdtemp(path.join(os.tmpdir(), 'l10n-android-base-values-'))
    for (const [module, xml] of Object.entries(MODULE_XMLS)) {
      await fsp.mkdir(path.dirname(srcPath(module)), { recursive: true })
      await fsp.writeFile(srcPath(module), xml)
    }
    const keysBefore = await extract(domainConfig())
    originals = {}
    for (const module of Object.keys(MODULE_XMLS)) {
      const src = await fsp.readFile(srcPath(module), 'utf-8')
      originals[module] = src
      const result = moveDefaultValues(src, srcPath(module))
      assert.deepEqual(result.errors, [])
      assert.deepEqual(verifyMovedDefaultValues(src, result.output, srcPath(module)), [])
      await fsp.writeFile(srcPath(module), result.output)
    }
    keysAfterConversion = await extract(domainConfig('en'))
    assert.deepEqual(keysAfterConversion.map(entry => [entry.key, entry.idKey]), keysBefore.map(entry => [entry.key, entry.idKey]))
  })

  after(async () => {
    await fsp.rm(root, { recursive: true, force: true })
  })

  it('changes only the start tags when moving default values', async () => {
    const app = await fsp.readFile(srcPath('app'), 'utf-8')
    assert.equal(app.split('\n').length, originals.app.split('\n').length)
    assert.match(app, /<resources xmlns:l10n="http:\/\/github\.com\/tpcint\/l10n-tools">/)
    assert.match(app, /<string name="multi_line" l10n:defaultValue="첫 줄\\n둘째 줄">첫 줄\\n둘째 줄<\/string>/)
    assert.match(app, /<string name="sign_up_ask" format="html" l10n:defaultValue="계정이 없으신가요\? &lt;font color=&quot;#FF424D&quot;&gt;회원가입&lt;\/font&gt;">/)
    assert.match(app, /<plurals name="left_days" l10n:defaultValue="%d일 남음">/)
    assert.match(app, /<string name="app_name" translatable="false">LIKEY<\/string>/)
    assert.equal(moveDefaultValues(app, srcPath('app')).output, app)
  })

  it('compiles only the resources of mergeKeys into the main values in merge mode', async () => {
    const config = domainConfig('en')
    const transDir = await writeTrans(keysAfterConversion)
    const appBefore = await fsp.readFile(srcPath('app'), 'utf-8')
    const featureBefore = await fsp.readFile(srcPath('feature'), 'utf-8')
    await compileToAndroidXml('android', config.getCompilerConfigs()[0], transDir, {
      keyMode: 'id',
      baseValuesLocale: 'en',
      mergeKeys: new Set(['publish_button']),
    })

    const app = await fsp.readFile(srcPath('app'), 'utf-8')
    assert.equal(app, appBefore.replace('l10n:defaultValue="공개">공개</string>', 'l10n:defaultValue="공개">Publish</string>'))
    assert.notEqual(app, appBefore)
    assert.equal(await fsp.readFile(srcPath('feature'), 'utf-8'), featureBefore)
  })

  it('compiles the translation into the main values and keeps the default value', async () => {
    const config = domainConfig('en')
    const transDir = await writeTrans(keysAfterConversion)
    await compileToAndroidXml('android', config.getCompilerConfigs()[0], transDir, { keyMode: 'id', baseValuesLocale: 'en' })

    const app = await fsp.readFile(srcPath('app'), 'utf-8')
    assert.match(app, /<!-- 공통 -->/)
    assert.match(app, /l10n:defaultValue="공개">Publish<\/string>/)
    assert.match(app, /format="html" l10n:defaultValue="[^"]+">Don\\'t have an account\? <font color="#FF424D">Sign up<\/font><\/string>/)
    assert.match(app, /<string name="interest_title" l10n:defaultValue="관심사 &amp; 해시태그"><!\[CDATA\[Interests & hashtags\]\]><\/string>/)
    assert.match(app, /<string name="multi_line" l10n:defaultValue="첫 줄\\n둘째 줄">첫 줄\\n둘째 줄<\/string>/)
    assert.match(app, /<item quantity="one">%d day left<\/item>\n {8}<item quantity="other">%d days left<\/item>\n {4}<\/plurals>/)
    const feature = await fsp.readFile(srcPath('feature'), 'utf-8')
    assert.match(feature, /tools:ignore="MissingTranslation" l10n:defaultValue="공개">Publish now<\/string>/)
    assert.match(feature, /l10n:defaultValue="기능 문구">기능 문구<\/string>/)

    const ja = await fsp.readFile(srcPath('app', 'values-ja'), 'utf-8')
    assert.match(ja, /<string name="publish_button">\[ja\] publish_button<\/string>/)
    assert.equal(ja.includes('l10n:'), false)

    const keysAfterCompile = await extract(config)
    assert.deepEqual(keysAfterCompile.map(entry => [entry.key, entry.idKey]), keysAfterConversion.map(entry => [entry.key, entry.idKey]))

    await compileToAndroidXml('android', config.getCompilerConfigs()[0], transDir, { keyMode: 'id', baseValuesLocale: 'en' })
    assert.equal(await fsp.readFile(srcPath('app'), 'utf-8'), app)
  })

  it('rejects compiling the main values in source key mode', async () => {
    const config = domainConfig('en')
    await assert.rejects(
      compileToAndroidXml('android', config.getCompilerConfigs()[0], root, { keyMode: 'source', baseValuesLocale: 'en' }),
      /base-values-locale requires id key mode/,
    )
    await assert.rejects(extractAndroidKeys('android', config, path.join(root, 'keys.json')), /base-values-locale requires id key mode/)
  })
})
