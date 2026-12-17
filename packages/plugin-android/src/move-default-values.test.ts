import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { moveDefaultValues, verifyMovedDefaultValues } from './move-default-values.js'

const NS = 'xmlns:l10n="http://github.com/tpcint/l10n-tools"'

describe('moveDefaultValues', () => {
  it('adds l10n:defaultValue after the last attribute and declares the namespace', () => {
    const src = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="a">에이</string>
    <string
        name="b"
        format="html"><b>비</b></string>
    <string name="c" translatable="false">씨</string>
    <string name="empty"></string>
</resources>`
    const result = moveDefaultValues(src, 'strings.xml')
    assert.equal(result.output, `<?xml version="1.0" encoding="utf-8"?>
<resources ${NS}>
    <string name="a" l10n:defaultValue="에이">에이</string>
    <string
        name="b"
        format="html" l10n:defaultValue="&lt;b&gt;비&lt;/b&gt;"><b>비</b></string>
    <string name="c" translatable="false">씨</string>
    <string name="empty"></string>
</resources>`)
    assert.equal(result.converted, 2)
    assert.deepEqual(result.skipped, { 'translatable="false"': 1, 'empty body': 1 })
    assert.deepEqual(result.notices, ['empty body at strings.xml:8'])
    assert.deepEqual(result.errors, [])
    assert.deepEqual(verifyMovedDefaultValues(src, result.output, 'strings.xml'), [])
  })

  it('keeps an existing l10n:defaultValue and reports it when it differs from the body', () => {
    const src = `<resources ${NS}>
    <string name="same" l10n:defaultValue="같음">같음</string>
    <string name="differs" l10n:defaultValue="한국어">English</string>
</resources>`
    const result = moveDefaultValues(src, 'strings.xml')
    assert.equal(result.output, src)
    assert.deepEqual(result.skipped, { 'has l10n:defaultValue': 2 })
    assert.deepEqual(result.notices, ['l10n:defaultValue differs from the body at strings.xml:3'])
  })

  it('reports markup in a non-html resource as an error', () => {
    const src = '<resources>\n    <string name="styled">a <b>b</b></string>\n</resources>'
    const result = moveDefaultValues(src, 'strings.xml')
    assert.deepEqual(result.errors, ['<b> in resource "styled" at strings.xml:2 is not supported: set format="html" to use markup'])
  })

  it('reports plurals whose forms differ from other', () => {
    const src = `<resources>
    <plurals name="same">
        <item quantity="one">%d개</item>
        <item quantity="other">%d개</item>
    </plurals>
    <plurals name="differs">
        <item quantity="one">%d item</item>
        <item quantity="other">%d items</item>
    </plurals>
</resources>`
    const result = moveDefaultValues(src, 'strings.xml')
    assert.equal(result.converted, 2)
    assert.deepEqual(result.errors, [])
    assert.deepEqual(result.notices, ['plurals at strings.xml:6 has forms different from other; they are compiled only from the base-values-locale translation'])
  })

  it('reports keys whose default value changes after the conversion', () => {
    const before = '<resources><string name="a">에이</string></resources>'
    const after = `<resources ${NS}><string name="a" l10n:defaultValue="다름">에이</string></resources>`
    assert.deepEqual(verifyMovedDefaultValues(before, after, 'strings.xml'), ['key "a" at strings.xml:1: "에이" becomes "다름"'])
  })
})
