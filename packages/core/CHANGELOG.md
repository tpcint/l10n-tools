# Changelog

## [8.8.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.7.1...l10n-tools-core-v8.8.0) (2026-12-18)


### Features

* android base-values-locale 로 main values 본문을 en 으로 출력 ([#506](https://github.com/tpcint/l10n-tools/issues/506)) ([892c77e](https://github.com/tpcint/l10n-tools/commit/892c77ed69b67b88b553a04f5c683056636e72f0))

## [8.7.1](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.7.0...l10n-tools-core-v8.7.1) (2026-11-20)


### Bug Fixes

* **cli:** 동기화 대상에 접속하지 않는 명령도 태그의 공용 키 방식으로 추출 ([#496](https://github.com/tpcint/l10n-tools/issues/496)) ([e2d0205](https://github.com/tpcint/l10n-tools/commit/e2d0205ab342e1aab34f8c61deed0c06f6331cb8))

## [8.7.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.6.0...l10n-tools-core-v8.7.0) (2026-11-20)


### Features

* **cli:** 공용 키 이관 명령 migrate-keys 와 프로젝트 지정 옵션 추가 ([#494](https://github.com/tpcint/l10n-tools/issues/494)) ([d742042](https://github.com/tpcint/l10n-tools/commit/d742042f01a47bf0e982f45b34b29bb84474938b))

## [8.6.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.5.0...l10n-tools-core-v8.6.0) (2026-11-19)


### Features

* **syncer-l10n-storage:** 공용 키 방식 태그의 sync 지원 ([#489](https://github.com/tpcint/l10n-tools/issues/489)) ([52dbb3f](https://github.com/tpcint/l10n-tools/commit/52dbb3f3d0297fa53e1b19b4ade2564f6fe6bcd3))

## [8.5.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.4.3...l10n-tools-core-v8.5.0) (2026-11-19)


### Features

* **plugin-android:** 공용 키 모드 추출기·컴파일러 추가 ([#487](https://github.com/tpcint/l10n-tools/issues/487)) ([77b520b](https://github.com/tpcint/l10n-tools/commit/77b520bfc66323e65a89f38065ed5a8b9be970bf))

## [8.4.3](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.4.2...l10n-tools-core-v8.4.3) (2026-11-16)


### Code Refactoring

* rc 설정 스키마를 zod 로 이관하고 ts-json-schema-generator·ajv 를 제거한다 ([#478](https://github.com/tpcint/l10n-tools/issues/478)) ([ead5a09](https://github.com/tpcint/l10n-tools/commit/ead5a09ece0d7be192a2febbfe882d6d3215ff78))

## [8.4.2](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.4.1...l10n-tools-core-v8.4.2) (2026-07-27)


### Code Refactoring

* eslint를 oxlint로 교체하고 type-aware 룰 대응 ([#412](https://github.com/tpcint/l10n-tools/issues/412)) ([b2663b4](https://github.com/tpcint/l10n-tools/commit/b2663b4186fc1ee8334d656fd0bc1c5918eb262c))

## [8.4.1](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.4.0...l10n-tools-core-v8.4.1) (2026-06-12)


### Miscellaneous Chores

* **deps:** bump tinyglobby from 0.2.16 to 0.2.17 ([#371](https://github.com/tpcint/l10n-tools/issues/371)) ([357be0b](https://github.com/tpcint/l10n-tools/commit/357be0b621b267282c5a5c9239bcacdfd5fa0047))

## [8.4.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.3.0...l10n-tools-core-v8.4.0) (2026-06-02)


### Features

* **plugin-ios:** scan-src-dirs로 genstrings 스캔 루트와 출력 디렉토리 분리 ([#368](https://github.com/tpcint/l10n-tools/issues/368)) ([8d76072](https://github.com/tpcint/l10n-tools/commit/8d760728ad74e93039a18daa3f53e23b8c3225e4))

## [8.3.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.2.0...l10n-tools-core-v8.3.0) (2026-05-31)


### Features

* **cli:** add `check --report <path>` for untranslated key reporting ([#365](https://github.com/tpcint/l10n-tools/issues/365)) ([1f45126](https://github.com/tpcint/l10n-tools/commit/1f451262aa35eba5fe89421dc1772a551a89df92))

## [8.2.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.1.0...l10n-tools-core-v8.2.0) (2026-05-05)


### Features

* **cli:** merge _compile --source output into existing files ([#321](https://github.com/tpcint/l10n-tools/issues/321)) ([5fb6685](https://github.com/tpcint/l10n-tools/commit/5fb668594d3abc7d86d31efa3c41944478beb73f))

## [8.1.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v8.0.0...l10n-tools-core-v8.1.0) (2026-05-05)


### Features

* add --source filter to check and _compile ([#318](https://github.com/tpcint/l10n-tools/issues/318)) ([f273e76](https://github.com/tpcint/l10n-tools/commit/f273e7684458010dceb66b0af6e6c12f31f919bb))

## [8.0.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.9.1...l10n-tools-core-v8.0.0) (2026-04-28)


### ⚠ BREAKING CHANGES

* **core:** drop PHP gettext support ([#308](https://github.com/tpcint/l10n-tools/issues/308))

### Features

* **core:** drop PHP gettext support ([#308](https://github.com/tpcint/l10n-tools/issues/308)) ([8f8e2b3](https://github.com/tpcint/l10n-tools/commit/8f8e2b320aa0d4bc2fc7125a7167bd2c611688cd))


### Tests

* add unit tests for core, compilers, and plugin-ios helpers ([#307](https://github.com/tpcint/l10n-tools/issues/307)) ([58c5c00](https://github.com/tpcint/l10n-tools/commit/58c5c009a242914f5f396c186490046337018878))

## [7.9.1](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.9.0...l10n-tools-core-v7.9.1) (2026-04-16)


### Bug Fixes

* **core:** skip write-back in upload command to prevent cache corruption ([#293](https://github.com/tpcint/l10n-tools/issues/293)) ([e715bda](https://github.com/tpcint/l10n-tools/commit/e715bdaa43a03af4e91338562ac8955fda19bdaa))

## [7.9.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.8.0...l10n-tools-core-v7.9.0) (2026-04-11)


### Features

* **extractor-vue:** support extra-expr-attrs config for custom directives ([#289](https://github.com/tpcint/l10n-tools/issues/289)) ([1892f48](https://github.com/tpcint/l10n-tools/commit/1892f48f36ccdcbd38938912549d5c51c76d5314))

## [7.8.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.7.0...l10n-tools-core-v7.8.0) (2026-04-11)


### Features

* **cli:** add plugins command to list installed plugins ([#287](https://github.com/tpcint/l10n-tools/issues/287)) ([42396b1](https://github.com/tpcint/l10n-tools/commit/42396b15f9cd29b8a00e7ebde7fa844d0921d90d))

## [7.7.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.6.0...l10n-tools-core-v7.7.0) (2026-04-11)


### Miscellaneous Chores

* **deps:** bump tinyglobby from 0.2.15 to 0.2.16 ([#281](https://github.com/tpcint/l10n-tools/issues/281)) ([2308a2d](https://github.com/tpcint/l10n-tools/commit/2308a2d31e3b84eb504638c6f5ace3273da40330))


### Features

* **syncer-l10n-storage:** add locale-sync-map and --source CLI option ([#286](https://github.com/tpcint/l10n-tools/issues/286)) ([a985d27](https://github.com/tpcint/l10n-tools/commit/a985d27f66d9d88ff35002e739ba40d17a6092a6))


### Code Refactoring

* run tests from source via tsx with --conditions source ([#284](https://github.com/tpcint/l10n-tools/issues/284)) ([d6e5306](https://github.com/tpcint/l10n-tools/commit/d6e53063fff07143283893a14ee871f13eaf0247))

## [7.6.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.5.0...l10n-tools-core-v7.6.0) (2026-04-09)


### Features

* **core:** support L10N_SYNC_TARGET env var to override sync target ([#278](https://github.com/tpcint/l10n-tools/issues/278)) ([5b21ec8](https://github.com/tpcint/l10n-tools/commit/5b21ec8dcb20c63717bf81ce3b6e565d97a125e5))

## [7.5.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.4.1...l10n-tools-core-v7.5.0) (2026-04-09)


### Features

* add syncer-l10n-storage for tpc-agent l10n-storage ([#276](https://github.com/tpcint/l10n-tools/issues/276)) ([7ef2c24](https://github.com/tpcint/l10n-tools/commit/7ef2c24825cca5992fe1c440d8d74639676b5729))

## [7.4.1](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.4.0...l10n-tools-core-v7.4.1) (2026-03-28)


### Miscellaneous Chores

* **deps-dev:** bump ts-json-schema-generator from 2.5.0 to 2.9.0 ([#253](https://github.com/tpcint/l10n-tools/issues/253)) ([a9e311e](https://github.com/tpcint/l10n-tools/commit/a9e311ecfd1541dbdea556671dc2bd18bb177747))

## [7.4.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.3.0...l10n-tools-core-v7.4.0) (2026-03-02)


### Features

* **plugin-android:** add default-module option to omit context prefix ([#247](https://github.com/tpcint/l10n-tools/issues/247)) ([e50e064](https://github.com/tpcint/l10n-tools/commit/e50e06494504f91c39ce853866980638b1fefdbd))

## [7.3.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.2.1...l10n-tools-core-v7.3.0) (2026-02-13)


### Miscellaneous Chores

* replace ts-node with tsx for test runner ([#227](https://github.com/tpcint/l10n-tools/issues/227)) ([d3581db](https://github.com/tpcint/l10n-tools/commit/d3581db9cebdd801dc4e7a79e99943b23252599e))


### Features

* **cli:** add download command for download-only sync ([#231](https://github.com/tpcint/l10n-tools/issues/231)) ([e8e53f0](https://github.com/tpcint/l10n-tools/commit/e8e53f003d68400c72814cf10361a0a35223c6e2))

## [7.2.1](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.2.0...l10n-tools-core-v7.2.1) (2026-02-05)


### Miscellaneous Chores

* **deps-dev:** bump ts-json-schema-generator from 2.4.0 to 2.5.0 ([#216](https://github.com/tpcint/l10n-tools/issues/216)) ([9c813a8](https://github.com/tpcint/l10n-tools/commit/9c813a8680d6734a1b4d89bbeee25a81e5679ac6))

## [7.2.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.1.0...l10n-tools-core-v7.2.0) (2026-02-04)


### Features

* **plugin-android:** add multi-module support ([#210](https://github.com/tpcint/l10n-tools/issues/210)) ([a4edc5d](https://github.com/tpcint/l10n-tools/commit/a4edc5da10b0aab618760c59b710c44980883bac))

## [7.1.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v7.0.0...l10n-tools-core-v7.1.0) (2026-02-04)


### Features

* add comment extraction for iOS and upload comments on new keys ([#209](https://github.com/tpcint/l10n-tools/issues/209)) ([286bfdd](https://github.com/tpcint/l10n-tools/commit/286bfdd3ddbaf15050e0f5bdb9f058dca7037a03))

## [7.0.0](https://github.com/tpcint/l10n-tools/compare/l10n-tools-core-v6.3.0...l10n-tools-core-v7.0.0) (2026-02-03)


### ⚠ BREAKING CHANGES

* plugin architecture and monorepo refactoring ([#197](https://github.com/tpcint/l10n-tools/issues/197))

### Miscellaneous Chores

* cleanup-version ([#199](https://github.com/tpcint/l10n-tools/issues/199)) ([3d7257c](https://github.com/tpcint/l10n-tools/commit/3d7257c056a4868ad8f64a92320d75c7bebc695d))


### Features

* plugin architecture and monorepo refactoring ([#197](https://github.com/tpcint/l10n-tools/issues/197)) ([183e72c](https://github.com/tpcint/l10n-tools/commit/183e72c582c2091a9a04c656811705d3cdec5ada))
