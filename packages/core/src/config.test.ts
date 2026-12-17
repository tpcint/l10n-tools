import { afterEach, beforeEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import {
  CompilerConfig,
  type L10nConf,
  L10nStorageConfig,
  overrideL10nStorageProjectId,
  parseL10nConf,
} from './config.js'

describe('L10nStorageConfig', () => {
  const savedSpaceUrl = process.env.TPC_SPACE_URL
  beforeEach(() => {
    delete process.env.TPC_SPACE_URL
  })
  afterEach(() => {
    if (savedSpaceUrl === undefined) {
      delete process.env.TPC_SPACE_URL
    } else {
      process.env.TPC_SPACE_URL = savedSpaceUrl
    }
  })

  describe('getWebUrl', () => {
    it('falls back to the default when neither env nor config is set', () => {
      const sc = new L10nStorageConfig({ projectId: 'p' })
      assert.equal(sc.getWebUrl(), 'https://space.tpcground.com')
    })

    it('uses config web-url over the default', () => {
      const sc = new L10nStorageConfig({ 'projectId': 'p', 'web-url': 'https://space.example.com' })
      assert.equal(sc.getWebUrl(), 'https://space.example.com')
    })

    it('prefers TPC_SPACE_URL env over config and default', () => {
      process.env.TPC_SPACE_URL = 'https://env.example.com'
      const sc = new L10nStorageConfig({ 'projectId': 'p', 'web-url': 'https://space.example.com' })
      assert.equal(sc.getWebUrl(), 'https://env.example.com')
    })

    it('treats an empty env var as unset and falls back', () => {
      process.env.TPC_SPACE_URL = ''
      const sc = new L10nStorageConfig({ 'projectId': 'p', 'web-url': 'https://space.example.com' })
      assert.equal(sc.getWebUrl(), 'https://space.example.com')
    })

    it('strips trailing slashes', () => {
      const sc = new L10nStorageConfig({ 'projectId': 'p', 'web-url': 'https://space.example.com//' })
      assert.equal(sc.getWebUrl(), 'https://space.example.com')
    })
  })

  describe('getTranslationLink', () => {
    it('builds a tag/source scoped link with a literal slash', () => {
      const sc = new L10nStorageConfig({ projectId: 'proj-123' })
      assert.equal(
        sc.getTranslationLink('backend', 'PR-7676'),
        'https://space.tpcground.com/l10n/translations?project=proj-123&tagSource=backend/PR-7676',
      )
    })

    it('uses the resolved web url', () => {
      process.env.TPC_SPACE_URL = 'https://env.example.com/'
      const sc = new L10nStorageConfig({ projectId: 'proj-123' })
      assert.equal(
        sc.getTranslationLink('email', 'PR-1'),
        'https://env.example.com/l10n/translations?project=proj-123&tagSource=email/PR-1',
      )
    })
  })
})

describe('CompilerConfig.getScanSrcDirs', () => {
  it('falls back to [src-dir] when scan-src-dirs is omitted', () => {
    const cc = new CompilerConfig({ 'type': 'ios', 'src-dir': '/a' } as never)
    assert.deepEqual(cc.getScanSrcDirs(), ['/a'])
  })

  it('returns the explicit scan-src-dirs list when set', () => {
    const cc = new CompilerConfig({
      'type': 'ios',
      'src-dir': '/a',
      'scan-src-dirs': ['/a', '/b'],
    } as never)
    assert.deepEqual(cc.getScanSrcDirs(), ['/a', '/b'])
  })

  it('allows scan-src-dirs to differ from src-dir (decoupled output vs scan)', () => {
    const cc = new CompilerConfig({
      'type': 'ios',
      'src-dir': '/output',
      'scan-src-dirs': ['/scan1', '/scan2'],
    } as never)
    assert.deepEqual(cc.getScanSrcDirs(), ['/scan1', '/scan2'])
  })

  it('throws when scan-src-dirs is an explicit empty array', () => {
    const cc = new CompilerConfig({
      'type': 'ios',
      'src-dir': '/a',
      'scan-src-dirs': [],
    } as never)
    assert.throws(() => cc.getScanSrcDirs(), /must not be empty/)
  })
})

describe('overrideL10nStorageProjectId', () => {
  it('replaces the l10n-storage projectId and separates the cache of each domain by project', () => {
    const rc: L10nConf = {
      'domains': {
        app: { type: 'android', tag: 'android', locales: ['en'], outputs: [] },
        web: { 'type': 'vue-i18n', 'tag': 'web', 'locales': ['en'], 'outputs': [], 'cache-dir': 'l10n-cache' },
      },
      'sync-target': 'l10n-storage',
      'l10n-storage': { projectId: 'prod', source: 'main' },
    }
    const overridden = overrideL10nStorageProjectId(rc, 'rehearsal')
    assert.deepEqual(overridden['l10n-storage'], { projectId: 'rehearsal', source: 'main' })
    assert.equal(overridden.domains['app']['cache-dir'], path.join('.l10n-tools', 'projects', 'rehearsal'))
    assert.equal(overridden.domains['web']['cache-dir'], path.join('l10n-cache', 'projects', 'rehearsal'))
    assert.equal(rc['l10n-storage']?.projectId, 'prod')
    assert.equal(rc.domains['app']['cache-dir'], undefined)
  })

  it('throws when the rc file has no l10n-storage', () => {
    assert.throws(() => overrideL10nStorageProjectId({ domains: {} }, 'rehearsal'), /requires l10n-storage/)
  })
})

describe('base-values-locale', () => {
  function androidDomain(overrides: Record<string, unknown> = {}, outputOverrides: Record<string, unknown> = {}) {
    return {
      'type': 'android',
      'tag': 'android',
      'locales': ['ko', 'en', 'ja'],
      'modules': ['app', 'feature/wall'],
      'base-values-locale': 'en',
      'outputs': [{ type: 'android', modules: ['./feature/wall', 'app'], ...outputOverrides }],
      ...overrides,
    }
  }

  it('accepts an android domain whose output has the same modules', () => {
    const rc = parseL10nConf({ domains: { android: androidDomain() } })
    assert.equal(rc.domains.android['base-values-locale'], 'en')
  })

  it('accepts res-dir domains with the same res-dir', () => {
    parseL10nConf({ domains: { android: androidDomain({ 'modules': undefined, 'res-dir': 'app/src/main/res' }, { 'modules': undefined, 'res-dir': 'app/src/main/res/' }) } })
  })

  it('throws for a non-android domain', () => {
    assert.throws(() => parseL10nConf({ domains: { web: androidDomain({ type: 'typescript' }) } }), /domain web: base-values-locale is supported only for android domains/)
  })

  it('throws when the locale is not in locales', () => {
    assert.throws(() => parseL10nConf({ domains: { android: androidDomain({ 'base-values-locale': 'de' }) } }), /base-values-locale "de" is not in locales/)
  })

  it('throws when used with default-locale', () => {
    assert.throws(() => parseL10nConf({ domains: { android: androidDomain({}, { 'default-locale': 'ko' }) } }), /cannot be used with default-locale/)
  })

  it('throws when the output modules differ from the domain modules', () => {
    assert.throws(() => parseL10nConf({ domains: { android: androidDomain({}, { modules: ['app'] }) } }), /same modules \(or res-dir\)/)
    assert.throws(() => parseL10nConf({ domains: { android: androidDomain({}, { 'modules': undefined, 'res-dir': 'app/src/main/res' }) } }), /same modules \(or res-dir\)/)
  })

  it('throws when there is no android output', () => {
    assert.throws(() => parseL10nConf({ domains: { android: androidDomain({ outputs: [] }) } }), /requires an android output/)
  })
})
