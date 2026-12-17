#!/usr/bin/env node

import fsp from 'node:fs/promises'
import path from 'node:path'
import { L10nConfig, parseL10nConf } from 'l10n-tools-core'
import { moveDefaultValues, verifyMovedDefaultValues } from './move-default-values.js'

const USAGE = 'Usage: l10n-android-move-default-values [-r rcfile] [-d domains] [--dry-run]'

function parseArgs(args: string[]): { rcfile: string, domains: string[] | null, dryRun: boolean } {
  let rcfile = '.l10nrc'
  let domains: string[] | null = null
  let dryRun = false
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '-r' || arg === '--rcfile' || arg === '-d' || arg === '--domains') {
      const value = args[++i]
      if (value == null) {
        throw new Error(`${arg} requires a value\n${USAGE}`)
      }
      if (arg === '-r' || arg === '--rcfile') {
        rcfile = value
      } else {
        domains = value.split(',')
      }
    } else if (arg === '--dry-run') {
      dryRun = true
    } else {
      throw new Error(`unknown argument ${arg}\n${USAGE}`)
    }
  }
  return { rcfile, domains, dryRun }
}

async function main(): Promise<boolean> {
  const { rcfile, domains, dryRun } = parseArgs(process.argv.slice(2))
  const config = new L10nConfig(parseL10nConf(JSON.parse(await fsp.readFile(rcfile, { encoding: 'utf-8' }))))
  const domainNames = domains ?? config.getDomainNames().filter(name => config.getDomainConfig(name)?.getType() === 'android')

  let failed = false
  for (const domainName of domainNames) {
    const domainConfig = config.getDomainConfig(domainName)
    if (domainConfig == null || domainConfig.getType() !== 'android') {
      throw new Error(`no android domain ${domainName} in ${rcfile}`)
    }
    // base-values-locale 설정 뒤에는 등록된 키의 본문이 en 일 수 있어, en 을 기본 문구로 이동하게 된다
    if (domainConfig.getBaseValuesLocale() != null) {
      throw new Error(`domain ${domainName} already has base-values-locale; run this command before setting it`)
    }
    const modules = domainConfig.getModules()
    const srcPaths = modules.length > 0
      ? modules.map(module => path.join(module, 'src', 'main', 'res', 'values', 'strings.xml'))
      : [path.join(domainConfig.getResDir(), 'values', 'strings.xml')]

    for (const srcPath of srcPaths) {
      let src: string
      try {
        src = await fsp.readFile(srcPath, { encoding: 'utf-8' })
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
          console.warn(`${srcPath}: not found`)
          continue
        }
        throw err
      }
      const result = moveDefaultValues(src, srcPath)
      const mismatches = result.errors.length === 0 ? verifyMovedDefaultValues(src, result.output, srcPath) : []
      const skipped = Object.entries(result.skipped).map(([reason, count]) => `${reason} ${count}`).join(', ')
      console.log(`${srcPath}: converted ${result.converted}${skipped ? `, skipped ${skipped}` : ''}`)
      for (const notice of result.notices) {
        console.log(`  ${notice}`)
      }
      for (const error of [...result.errors, ...mismatches]) {
        console.error(`  error: ${error}`)
      }
      if (result.errors.length > 0 || mismatches.length > 0) {
        console.error(`  ${srcPath} is not saved`)
        failed = true
        continue
      }
      if (!dryRun && result.output !== src) {
        await fsp.writeFile(srcPath, result.output, { encoding: 'utf-8' })
      }
    }
  }
  return !failed
}

try {
  if (!await main()) {
    process.exit(1)
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
}
