import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  decodeAndroidStrings,
  decodeDefaultValueAttr,
  encodeAndroidHtmlBody,
  encodeAndroidTextBody,
  encodeDefaultValueAttr,
} from './android-xml-utils.js'
import { parseDocument } from 'htmlparser2'
import type { Element } from 'domhandler'

describe('encodeAndroidHtmlBody', () => {
  it('keeps markup and escapes unescaped apostrophes only', () => {
    assert.equal(encodeAndroidHtmlBody('Don\'t have an account? <font color="#FF424D">Sign up</font>'),
      'Don\\\'t have an account? <font color="#FF424D">Sign up</font>')
    assert.equal(encodeAndroidHtmlBody('Don\\\'t <b>stop</b>'), 'Don\\\'t <b>stop</b>')
  })

  it('does not apply android escapes to attribute values', () => {
    assert.equal(encodeAndroidHtmlBody('<font color=\'red\'>Red</font>'), '<font color="red">Red</font>')
    assert.equal(encodeAndroidHtmlBody('<a href="https://a.test/?a=1&b=2">link</a>'), '<a href="https://a.test/?a=1&amp;b=2">link</a>')
  })

  it('encodes text so that the body is valid XML', () => {
    assert.equal(encodeAndroidHtmlBody('<b>R&D</b> 점수 < 5'), '<b>R&amp;D</b> 점수 &lt; 5')
    assert.equal(encodeAndroidHtmlBody('<b>AT&amp;T</b>'), '<b>AT&amp;T</b>')
    assert.equal(encodeAndroidHtmlBody('a&nbsp;b'), 'a b')
  })

  it('keeps a less-than sign that does not start a tag', () => {
    assert.equal(encodeAndroidHtmlBody('<b>Save</b> <5% today'), '<b>Save</b> &lt;5% today')
    assert.equal(encodeAndroidHtmlBody('<b><![CDATA[a < 5]]></b>'), '<b><![CDATA[a < 5]]></b>')
    assert.equal(encodeAndroidHtmlBody('<b><![CDATA[Don\'t]]></b>'), '<b><![CDATA[Don\\\'t]]></b>')
  })

  it('keeps backslash sequences and double quotes', () => {
    assert.equal(encodeAndroidHtmlBody('<b>첫 줄</b>\\n둘째 "줄"'), '<b>첫 줄</b>\\n둘째 "줄"')
  })

  it('throws when the value cannot be written as XML', () => {
    assert.throws(() => encodeAndroidHtmlBody('<b x"y="1">x</b>'), /cannot encode html value/)
  })

  it('wraps the value in double quotes when it has leading or trailing whitespace', () => {
    assert.equal(encodeAndroidHtmlBody(' <b>x</b>'), '" <b>x</b>"')
  })
})

describe('l10n:defaultValue attribute', () => {
  function readAttr(xml: string): string {
    const doc = parseDocument(xml, { xmlMode: true })
    return (doc.children[0] as Element).attribs['l10n:defaultValue']
  }

  it('round-trips a non-html value with android escapes', () => {
    for (const value of ['첫 줄\n둘째 줄', 'Don\'t "quote" @me', ' 앞뒤 공백 ', 'a & b < c', 'tab\there']) {
      const xml = `<string l10n:defaultValue="${encodeDefaultValueAttr(value, false)}"/>`
      assert.equal(decodeDefaultValueAttr(readAttr(xml), false), value)
    }
    assert.equal(encodeDefaultValueAttr('첫 줄\n둘째 줄', false), '첫 줄\\n둘째 줄')
  })

  it('keeps html markup as written in the body', () => {
    const xml = `<string l10n:defaultValue="${encodeDefaultValueAttr('<b>AT&amp;T</b>', true)}"/>`
    assert.equal(xml, '<string l10n:defaultValue="&lt;b&gt;AT&amp;amp;T&lt;/b&gt;"/>')
    assert.equal(decodeDefaultValueAttr(readAttr(xml), true), '<b>AT&amp;T</b>')
  })
})

describe('encodeAndroidTextBody', () => {
  it('applies android escapes and XML entities', () => {
    assert.equal(encodeAndroidTextBody('Don\'t <stop> & "go"\n@home'), 'Don\\\'t &lt;stop&gt; &amp; \\"go\\"\\n\\@home')
  })
})

describe('decodeAndroidStrings', () => {
  it('reads four hex digits only after \\u', () => {
    assert.equal(decodeAndroidStrings('기간\\n2024년 12월'), '기간\n2024년 12월')
    assert.equal(decodeAndroidStrings(String.raw`It\'BEEF \"CAFE\" \@1234`), 'It\'BEEF "CAFE" @1234')
    assert.equal(decodeAndroidStrings('\\u00A9 2024'), '\u00a9 2024')
    assert.throws(() => decodeAndroidStrings('\\uZZ'), /invalid android unicode escape code/)
  })
})
