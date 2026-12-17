// Plugin types and registry
export type {
  L10nPlugin,
  PluginFactory,
  ExtractorPlugin,
  ExtractorFunc,
  ExtractOptions,
  KeyMode,
  CompilerPlugin,
  CompilerFunc,
  CompileOptions,
  SyncerPlugin,
  SyncerFunc,
  SyncerOptions,
  SyncerKeySnapshot,
  SyncerSourceFilterFunc,
  SyncerKeyModeFunc,
  SyncerKeyWarning,
  SyncerKeyWarningsFunc,
  SyncerKeyMigration,
  SyncerKeyMigrationFunc,
  SyncerKeyMigrationOptions,
  SyncerKeyMigrationResult,
  SyncerKeyMigrationRollbackFunc,
} from './plugin-types.js'

export { pluginRegistry } from './plugin-registry.js'

// Configuration
export {
  L10nConfig,
  DomainConfig,
  CompilerConfig,
  LokaliseConfig,
  L10nStorageConfig,
  type DomainType,
  type CompilerType,
  type SyncTarget,
  type ProgramOptions,
  type LokalisePlatform,
  type KeywordConfig,
  type L10nConf,
  L10nConfSchema,
  parseL10nConf,
  overrideL10nStorageProjectId,
} from './config.js'

// Entry types and utilities
export {
  type KeyEntry,
  type IdKeyAttributes,
  type TransEntry,
  type TransMessages,
  type TransPluralKey,
  type KeyReference,
  readKeyEntries,
  readTransEntries,
  readAllTransEntries,
  writeKeyEntries,
  writeTransEntries,
  writeAllTransEntries,
  checkTransEntrySpecs,
  getPluralKeys,
} from './entry.js'

export { EntryCollection } from './entry-collection.js'
export { KeyEntryBuilder } from './key-entry-builder.js'
export { KeyExtractor, type KeyExtractorOptions, getLineTo } from './key-extractor.js'

// Utilities
export {
  fileExists,
  getKeysPath,
  getTransPath,
  listTransPaths,
  extractLocaleFromTransPath,
  isErrnoException,
  getTempDir,
  execWithLog,
} from './utils.js'

export { getKeyModeRecordPath, readKeyModeRecord, removeKeyModeRecord, writeKeyModeRecord } from './key-mode-record.js'

export { updateTrans, getSrcPaths } from './common.js'

// Extractor, compiler, syncer functions
export { extractKeys } from './extractor.js'
export { compileAll } from './compiler.js'
export { syncTransToTarget } from './syncer.js'
export { materializeSnapshotsToTempDir } from './source-filter.js'
