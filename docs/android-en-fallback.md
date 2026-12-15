# android en fallback (#484 1-2단계) 설계

공용 키 구조(#484)의 1-2단계 — android main `values/strings.xml` 의 본문을 en 으로 출력하고 한국어 기본 문구를 `l10n:defaultValue` 로 분리해, 심볼릭 링크 없이 en fallback 이 동작하게 하는 데 필요한 l10n-tools 기능의 설계다. 진행 상황은 #484 의 체크리스트 코멘트에 기록한다.

기준: l10n-tools `20be266`, likey-android develop `16791ec3c8` (2026-12-15 확인)

## 0. 요약

- **활성화 방법**: rc 도메인 설정 `"base-values-locale": "en"` (android 도메인 전용)
- **활성화하면**: 추출기는 본문을 기본 문구로 읽지 않고, 컴파일러는 main `values/strings.xml` 의 본문을 「en 번역 → `l10n:defaultValue` → 기존 본문 유지」 순으로 출력하고, syncer 는 `l10n:defaultValue` 가 없는 신규 공용 키를 오류로 처리한다
- **main `values/` 출력 방식**: 지금 컴파일러의 XML 왕복 변환은 주석을 제거하고 `&amp;` 를 `&` 로 바꾸므로 쓸 수 없다. 리소스 본문의 문자열 범위만 치환한다
- **변환 명령**: `l10n-android-move-default-values` (plugin-android 의 bin, `--dry-run` 지원, 저장 전에 추출 결과가 같은지 검증)
- **선행 변경**: `l10n:defaultValue` 를 본문과 같은 Android 이스케이프(`\n`·`\'`)로 해석
- **구현 PR**: 4개 (§10)

## 1. 확인한 현재 동작 (설계 근거)

1. likey-android rc(`tools/.l10nrc`)에 `default-locale` 이 없다. 그래서 컴파일러의 `locale === defaultLocale` 분기(main `values/` 를 다시 저장하는 경로)에 해당하는 locale 이 없고, ko 는 `values-ko` 로 출력된다. 지금 main `values/` 를 수정하는 l10n-tools 경로는 없다
2. 컴파일러의 XML 왕복(`parseAndroidXml` → `buildAndroidXml`, fast-xml-parser)을 직접 실행해 확인한 결과:
   - 주석이 제거된다 (likey-android main `values/` 의 주석: app 15·presentation 19·chat 5·creator-switch 1)
   - 본문의 `&amp;` 가 `&` 로 출력돼 잘못된 XML 이 된다
   - 여러 줄 속성이 한 줄로, `<string name="c"/>` 가 `<string name="c"></string>` 으로 바뀐다
3. likey-android main `values/strings.xml` 집계: `format="html"` app 8·custom-promotion 4, CDATA 0, `<plurals>` app 1, `<xliff:g>` 0, `tools:` 속성 0, `translatable="false"` app 108·presentation 17 외 소수, `l10n:defaultValue` 0
4. 본문이 이미 영어인 리소스가 있다 (app `login_to_facebook` = `Start with Facebook` 등)
5. 심볼릭 링크는 48개(24 모듈 × 빌드 소스셋 2개)이고 모두 커밋돼 있다. `LocalizationConventionPlugin` 은 링크가 없으면 빌드할 때 다시 생성한다
6. `KeyExtractor.addMessage` 는 같은 공용 키 항목의 `defaultValue`·`draft` 가 다르면 오류를 발생시킨다. `null` 과 값이 있는 경우도 다르다고 판정한다
7. syncer(`buildCreatingKey`)는 공용 키를 생성할 때 `defaultValue` 를 `defaultText: { other }` 로 등록하고, 없으면 `defaultText` 없이 생성한다. 이미 있는 키에는 `defaultValue` 를 쓰지 않는다
8. 「번역 반영」 버튼(workflow-storage `apply-pr-l10n`)은 `l10n sync --source PR-N`(병합 모드 컴파일) 뒤 `git add :/` 로 커밋한다. 따라서 병합 모드에서도 main `values/` 본문을 갱신해야 PR 에 en 본문이 커밋된다
9. rc 스키마는 `z.strictObject` 다. 새 설정을 모르는 이전 버전 l10n-tools 는 rc 검증에서 실패하므로, 1-2 를 적용한 리포를 이전 버전으로 실행해 en 본문을 ko 로 등록하는 경우는 생기지 않는다

## 2. 활성화 방법과 판정 위치

**결정안: rc 도메인 설정 `base-values-locale`**

```json
"likey-android": {
  "type": "android",
  "base-values-locale": "en",
  ...
}
```

- 의미: main `values/strings.xml` 의 본문으로 출력할 locale. 컴파일러는 이 locale 의 번역을 본문으로 출력하고, 설정하면 기본 문구는 `l10n:defaultValue` 에서만 읽는다. 이 문서에서 본문 출력에 쓰는 「en 번역」은 이 설정의 locale 번역을 가리킨다 (likey-android 는 `en`)
- 검증 (위반하면 명령 시작 시 오류)
  - 도메인 `type` 이 `android`
  - `locales` 에 포함된 locale
  - 출력 설정의 `default-locale` 과 함께 지정하지 않는다 (둘 다 main `values/` 를 출력한다)
  - `type: android` 출력 설정이 있고, 그 출력의 `modules`(없으면 `res-dir`)가 도메인의 추출 대상(`modules`, 없으면 `res-dir`)과 같다. 도메인과 출력의 경로는 rc 에 따로 적으므로, 출력이 적으면 일부 모듈의 main 본문이 갱신되지 않고, 많으면 추출하지 않은 모듈의 main 본문까지 수정된다
  - 키 방식이 `id`. 원문 키 방식이면 본문(en)이 원문 키가 되므로 오류로 처리한다. 오프라인 명령에서 키 방식 기록이 없어 `source` 로 판정된 경우도 오류이고, `l10n download` 를 먼저 실행하라고 안내한다
- 전달 경로: 추출기와 syncer 는 `DomainConfig` 에서 읽는다. 컴파일러는 출력 설정(`CompilerConfig`)이 도메인 설정과 따로 있으므로 `compileAll` 이 `CompileOptions.baseValuesLocale` 로 전달한다

검토한 대안

| 방식 | 장점 | 단점 |
|---|---|---|
| **rc 설정 (결정안)** | 한 곳에서 확인. 오프라인 명령도 rc 로 판정. syncer 가 `DomainConfig` 만으로 필수 검사 | rc 와 파일 상태가 다를 수 있다 (아래) |
| 서버 태그 설정 (`keyMode` 처럼) | — | 파일 형식은 리포 상태인데 서버 값으로 판정하면 변환 PR 머지 시점과 서버 설정 변경 시점이 달라진다. 오프라인 명령은 기록이 필요하다 |
| 파일 표식 (`<resources l10n:baseValuesLocale="en">`) | 파일 변환과 표식이 같은 편집이라 불일치가 없다. 모듈별 적용 가능 | syncer 필수 검사에 표식 정보를 `KeyEntry` 로 전달해야 한다 (keys 파일 형식 변경). 설정이 23개 파일에 분산된다 |

rc 와 파일 상태가 다른 경우의 결과

- rc 를 설정했지만 파일을 변환하지 않은 경우: 등록된 키는 컴파일러가 본문을 en 으로 바꾸고, 한국어는 `values-ko`·번역 저장소에만 있다. 이는 「등록 뒤 `l10n:defaultValue` 삭제」와 같은 유효한 상태다. 등록되지 않은 리소스는 syncer 가 오류로 처리한다
- 파일을 변환했지만 rc 를 설정하지 않은 경우: 지금 동작과 같다 (`l10n:defaultValue` 를 기본 문구로 읽고 `values/` 는 수정하지 않는다)
- 어느 쪽도 en 을 ko 로 등록하는 결과로 이어지지 않으므로 rc 방식을 선택한다

활성화 전·후 동작

| | 활성화 전 (설정 없음, 지금 동작) | 활성화 후 |
|---|---|---|
| 추출기의 기본 문구 | `l10n:defaultValue` → 없으면 본문 | `l10n:defaultValue` 만 (없으면 `null`) |
| 같은 공용 키의 속성 비교 | `null` 과 값도 다름으로 판정 | `null` 은 비교에서 제외 (§5) |
| 컴파일러 main `values/` | 수정하지 않는다 | 본문 출력 (§4) |
| 컴파일러 `values-xx/` | 지금과 같다 | 지금과 같다 |
| syncer 신규 공용 키 | `l10n:defaultValue` 가 없어도 생성 | 오류 (§6) |

## 3. `l10n:defaultValue` 의 표현 (선행 변경)

- 문제: 지금 규칙은 「속성을 XML 디코딩한 값 = 본문 추출값」이다. 본문 추출은 html 이 아니면 Android 이스케이프(`\n`·`\'`·`\"`·`\@`·`\uXXXX`)를 해석한다. 그래서 개발자가 본문처럼 `l10n:defaultValue="첫 줄\n둘째 줄"` 로 적으면 백슬래시와 `n` 이 그대로 ko 로 등록되고, 개행은 `&#10;` 로만 적을 수 있다. 1-2 부터는 개발자가 모든 새 리소스에 이 속성을 적는다
- 결정안: html 이 아닌 리소스의 `l10n:defaultValue` 는 XML 디코딩 뒤 `decodeAndroidStrings` 를 적용한다. 본문과 같은 이스케이프로 적으면 된다. `format="html"` 리소스는 지금처럼 XML 디코딩만 한다 (본문도 마크업 그대로 추출한다)
- 호환: `l10n:defaultValue` 는 공용 키 방식에서만 읽고, 공용 키 방식을 쓰는 android 태그는 likey-android 하나다. likey-android 의 `l10n:defaultValue` 사용은 0건이고 README 가 「지금 쓰지 않습니다」로 안내하므로 기존 등록 결과에 영향이 없다. `C:\users` 처럼 잘못된 Android 이스케이프를 포함한 값은 본문이면 지금도 추출과 aapt2 에서 오류이고, 이 변경 뒤에는 속성에서도 같은 오류가 된다
- 표현할 수 없는 값: CDATA 본문은 Android 이스케이프를 해석하지 않고 추출하므로, `\n` 두 글자를 그대로 포함한 CDATA 본문은 속성으로 표현할 수 없다. 변환 명령이 그 리소스를 오류 로그에 기록한다 (likey-android CDATA 0건)

## 4. 컴파일러: main `values/` 본문 출력

- 대상: `base-values-locale` 이 설정된 도메인의 각 모듈 main `values/strings.xml`
  - 전체 모드: 번역 대상 리소스 전체
  - 병합 모드(`sync --source`·`_compile --source`): `mergeKeys` 에 해당하는 리소스만
  - 병합 모드의 제한: PR 에서 기존 키를 `l10n:key` 로 재사용하거나 이름만 바꾼 리소스는 그 키가 PR 의 `mergeKeys` 에 포함되지 않아, 다음 전체 동기화 전까지 main 본문도 갱신되지 않는다. `values-xx/` 에서 번역이 누락되는 #484 별도 과제(main 이 점유한 키의 재사용)와 같은 원인이므로 그 과제에서 함께 해결한다. 1-2 구현은 `mergeKeys` 를 그대로 따르므로, 그 과제가 재사용 키를 `mergeKeys` 에 포함하면 main 본문도 같은 경로로 갱신된다. 그때까지 개발자는 재사용하는 리소스의 본문을 기존 리소스의 본문과 같게 적는다 (§8)
- 본문 값
  - `<string>`: en 번역 `other` → `l10n:defaultValue` → 기존 본문 유지 (둘 다 없으면 경고 로그를 기록한다)
  - `<plurals>`: en 번역의 form 전체를 `<item>` 으로 출력 → 없으면 `l10n:defaultValue` 를 `quantity="other"` item 하나로 출력 → 둘 다 없으면 기존 본문 유지. Android 는 해당 quantity 의 item 이 없으면 `other` 를 쓰고, `other` 도 없으면 조회가 실패한다. 그래서 en 번역은 `other` form 이 있을 때만 사용하고, `one` 만 있는 부분 번역은 en 번역이 없는 것으로 간주한다. `values-xx/`(`values-en/` 포함)의 부분 번역 출력은 지금 동작과 같고 1-2 범위에서 제외한다 — likey-android 의 복수형 리소스는 1건이고 모든 locale 번역에 `other` 가 있다
  - `translatable="false"`: 수정하지 않는다
  - `<string>` 을 `l10n:defaultValue` 로 출력할 때 기존 본문의 추출값이 `l10n:defaultValue` 와 같으면 본문을 수정하지 않는다. `<plurals>` 는 추출값을 `other` item 하나에서만 읽으므로 이 규칙을 적용하지 않고 항상 item 을 다시 생성한다. 추출은 Android 표기의 일부(문장 중간의 공백 보존 따옴표, 본문 안의 실제 줄바꿈이 공백으로 축약되는 것, `@string/…` 참조)를 문자 그대로의 값으로 바꾸므로, 다시 인코딩하면 화면 표시가 달라질 수 있다. 변환 명령은 본문을 그대로 두고 그 추출값을 `l10n:defaultValue` 에 지정하므로, en 번역이 없는 리소스는 변환 뒤에도 본문이 바뀌지 않는다 (likey-android main `values/` 의 번역 대상 리소스 중 문장 중간에 따옴표가 있는 본문 8건, 여러 줄 본문 2건, 참조 0건)
- 출력 방식: 추출기와 같은 htmlparser2(`withStartIndices`·`withEndIndices`)로 각 리소스 본문의 문자열 범위를 구하고, 파일 뒤쪽 리소스부터 본문 문자열만 치환한다. 속성·리소스 순서·주석·`tools:` 속성·들여쓰기·여러 줄 속성·XML 선언은 원문 그대로 유지된다. 결과가 원문과 같으면 파일을 저장하지 않는다
  - `<plurals>` 는 내부 item 을 다시 생성한다. 첫 item 앞의 공백을 들여쓰기 표본으로 쓴다
  - 빈 요소 `<string name="x"/>` 는 `<string name="x">값</string>` 으로 바꾼다
- 본문 인코딩
  - `format="html"` 리소스: 값을 htmlparser2 로 파싱해 태그 구조는 유지하고, 텍스트 노드와 태그 속성 값은 디코딩한 문자열을 다시 인코딩한다
    - 텍스트 노드: 엔티티를 디코딩한 뒤 `&`·`<`·`>` 를 XML 엔티티로 인코딩한다. html 값은 출처(번역 저장소의 번역·`l10n:defaultValue`)와 관계없이 Android 표기로 간주한다 — 백슬래시 시퀀스(`\n`·`\'` 등)는 그대로 두고, 이스케이프되지 않은 작은따옴표만 `\'` 로 이스케이프한다. 작은따옴표 앞에 연속된 백슬래시가 홀수 개일 때만 이스케이프된 것으로 간주한다 (`\\'` 는 백슬래시 문자 뒤의 이스케이프되지 않은 따옴표다). 큰따옴표는 위치와 관계없이 Android 의 공백 보존 표기로 간주해 그대로 출력하고, 문자로 표시할 큰따옴표는 값에 `\"` 로 적는다. 값의 앞뒤에 공백이 있으면 `encodeAndroidStrings` 처럼 값 전체를 큰따옴표로 감싼다. 지금 `values-xx` 출력(`encodeAndroidStrings(value, true)`)도 번역의 백슬래시를 그대로 출력하는 같은 가정이고, html 리소스의 본문은 원문 키 방식에서 해석 없이 원문으로 등록됐으므로 번역에도 `\n` 이 포함될 수 있다. 번역은 작은따옴표를 이스케이프 없이 저장하는 경우가 있다(likey-android `values-xx` 의 html 리소스는 `Don\'t` 처럼 한 번만 이스케이프돼 출력된다). 문자 그대로의 백슬래시는 번역에도 `\\` 로 적는다
    - 태그 속성 값: 엔티티를 디코딩한 뒤 XML 속성 값으로 인코딩한다 (`?a=1&b=2` → `?a=1&amp;b=2`). Android 이스케이프는 적용하지 않는다
    - 디코딩한 뒤 다시 인코딩하므로 `&nbsp;`·`&apos;`·`R&D`·`점수 < 5` 같은 입력도 같은 규칙으로 인코딩된다
    - 출력한 본문은 XML 로 파싱해 확인하고, 파싱할 수 없으면 그 리소스를 오류 로그에 기록하고 컴파일이 실패한다 (번역 반영 워크플로가 「컴파일 오류」로 표시한다)
    - 마크업 여부를 `format` 속성으로만 판정하므로 컴파일을 반복해도 판정이 바뀌지 않는다
    - 지금 `values-xx` 출력은 값 전체에 `encodeAndroidStrings(value, true)` 를 적용해 `<font color='red'>` 의 작은따옴표까지 `\'` 로 바뀌므로, 같은 인코딩 함수로 함께 수정한다 (likey-android 의 html 리소스는 큰따옴표 속성만 써서 지금은 발생하지 않는다)
  - html 이 아닌 리소스의 문구 안 자식 요소(`<b>`·`<xliff:g>` 등)는 지원하지 않는다. 대상은 `<string>` 의 본문과 `<plurals>` 각 `<item>` 의 본문이고, `<plurals>` 의 구조 요소인 `<item>` 은 해당하지 않는다. 본문에 자식 요소가 있는지로 판정하면 컴파일한 본문(en)에 태그가 없을 때 다음 컴파일에서 판정이 바뀌고, 지금 `values-xx` 출력도 이런 값을 CDATA 로 감싸 태그를 문자 그대로 표시한다. 변환 명령과, `base-values-locale` 설정 뒤의 추출기·컴파일러가 이런 리소스를 오류로 처리하므로(새로 추가한 리소스도 추출에서 실패하고, 추출을 실행하지 않는 `_compile --source` 는 컴파일러가 main 본문을 읽을 때 실패한다), 스타일이 필요한 문구는 `format="html"` 로 바꾼다 (likey-android 0건)
  - 기존 본문이 CDATA: CDATA 를 유지한다
  - 그 외: `encodeAndroidStrings(value, false)` 뒤 `&`·`<`·`>` 를 엔티티로 이스케이프한다. 백슬래시는 지금 `encodeAndroidStrings` 가 이스케이프하지 않고 `decodeAndroidStrings` 가 해석하지 않으며 `values-xx` 출력도 같으므로 1-2 범위에서 제외한다. `decodeAndroidStrings` 를 바꾸면 원문 키 도메인의 추출 키도 바뀌기 때문이다 (likey-android 의 모든 `strings.xml` 에 백슬래시 문자열 0건). `values-xx` 처럼 특수문자가 있다고 CDATA 로 바꾸지 않는다 — `values-xx` 는 main 본문이 CDATA 인지로 CDATA 여부를 정하므로(`createValueNode` 의 `children.some(isCDataNode)`), main 본문을 CDATA 로 바꾸면 `values-xx` 출력도 바뀐다
- `values-en/` 은 지금처럼 출력한다. main `values/` 와 내용이 같아지지만, 제거는 1-2 범위에서 제외한다

## 5. 같은 공용 키의 속성 비교

- 문제: 1-2 뒤에는 등록된 키의 `l10n:defaultValue` 를 삭제할 수 있고, 다른 모듈에서 `l10n:key` 로 키를 재사용한다. 한 리소스에만 `l10n:defaultValue` 가 있으면 지금 규칙(§1-6)으로는 추출이 실패한다
- 결정안: `base-values-locale` 설정 시 `defaultValue` 가 `null` 인 항목은 비교에서 제외하고, 둘 다 값이 있고 다를 때만 오류로 처리한다. keys 파일에 포함되는 값은 값이 있는 쪽이다 (지금은 먼저 추가된 항목의 값을 사용한다). `draft`·복수형 여부 비교는 지금과 같다

## 6. syncer: `l10n:defaultValue` 필수 검사

- 위치: syncer-l10n-storage `buildKeyChanges` 에서 공용 키를 생성 대상으로 판정한 지점. 생성 대상 전체를 확인해 한 번에 오류를 발생시킨다
- 조건: 도메인에 `base-values-locale` 이 설정돼 있고 생성할 공용 키의 `defaultValue` 가 없다. `l10n:draft="true"` 키도 해당한다
- 다른 태그의 기존 키: syncer 는 이 태그로 점유된 키만 조회(`listKeysToServeByTag`)하므로, 다른 플랫폼 태그에만 있는 공용 키를 재사용해도 생성 대상으로 판정하고 서버가 태그를 추가한다. 이 키를 신규 키로 오판하지 않도록, 후보가 있을 때만 프로젝트 전체 키(`listAllKeysToServe`)를 조회해 이미 있는 공용 키는 검사에서 제외한다. 어느 태그에서도 점유되지 않은 키는 이 조회에 포함되지 않아 신규 키로 판정된다 — `l10n:defaultValue` 를 추가하면 해결되고, 서버의 기존 번역은 바뀌지 않는다. 태그를 추가한 sync 에서는 그 키의 번역이 이 태그의 조회 결과에 아직 없어 캐시에 저장되지 않고, 다음 sync 에서 저장된다. `values-xx/` 도 같은 지금 동작이고 develop 머지마다 전체 동기화가 실행되므로 1-2 범위에서 제외한다
- 적용 명령: syncer 를 실행하는 `sync`·`upload`·`download`. `-n` 도 포함한다. `check` 는 `--force-sync` 를 지정했거나 번역 캐시가 없을 때만 syncer 를 실행하므로 그때만 해당한다
  - PR 의 L10n 체크는 `pr-l10n.yml` 이 `check --source` 앞에 실행하는 `sync --source` 단계에서 머지 전에 실패한다
  - `download` 도 실패로 처리한다. 잘못된 키 이름이 모든 명령의 추출에서 실패하는 것과 같은 파일 오류이기 때문이다
- 오프라인 명령(`update`·`_extractKeys`·`--source` 없는 `_compile`): 키를 생성하지 않으므로 검사하지 않는다. 컴파일러가 en 번역과 `l10n:defaultValue` 가 모두 없는 리소스의 본문을 유지하고 경고 로그를 기록한다
- 오류 메시지 (기존 메시지처럼 영문)

  ```
  cannot create id keys without l10n:defaultValue (the body of values/strings.xml is compiled from en):
    publish_button at feature/wall/src/main/res/values/strings.xml:120
  add l10n:defaultValue with the base text, or set l10n:key to the previous resource name if the resource was renamed
  ```

## 7. 일회성 변환 명령

- 이름·형태: `l10n-android-move-default-values [-r rcfile] [-d domains] [--dry-run]`. plugin-android 의 bin 으로 둔다 (`l10n-android-diff-keys` 와 같은 방식). 대상 파일은 rc 의 `modules`(없으면 `res-dir`)로 정하며 추출기와 같다
- 실행 조건: 도메인에 `base-values-locale` 이 설정돼 있으면 실행을 거부한다. 설정 뒤에는 등록된 키의 본문이 en 일 수 있어 en 을 기본 문구로 이동하게 된다. 따라서 순서는 변환 → rc 설정이다
- 리소스별 동작

  | 리소스 | 동작 |
  |---|---|
  | `translatable="false"` | 건너뛴다 |
  | `l10n:defaultValue` 가 이미 있음 | 수정하지 않는다. 본문 추출값과 다르면 그 리소스를 로그에 기록한다 |
  | `<string>` | 본문 추출값(`getAndroidXmlStringContent`)을 §3 규칙으로 인코딩해 시작 태그의 마지막 속성 뒤에 추가한다 |
  | `format="html"` | 마크업을 엔티티로 이스케이프한다. 본문의 `&amp;` 는 `&amp;amp;` 가 된다 |
  | CDATA | 추출값을 인코딩한다. 표현할 수 없으면 오류 (§3) |
  | html 이 아닌 리소스의 문구 안 자식 요소(`<b>`·`<xliff:g>` 등, `<plurals>` 의 `<item>` 은 제외) | 오류. `format="html"` 로 바꾼 뒤 다시 실행한다 (§4) |
  | `<plurals>` | `quantity="other"` item(없으면 첫 item)의 추출값을 `<plurals>` 의 `l10n:defaultValue` 로 추가한다. item 별 기본 문구는 두지 않는다 — ko 의 복수형은 `other` 하나이고 syncer 도 `defaultText: { other }` 하나로 등록한다 (#484 확정) |
  | 본문이 비어 있음 | 건너뛰고 그 리소스를 로그에 기록한다 |

- 본문은 수정하지 않는다. en 본문은 이후 컴파일러가 출력한다
- `xmlns:l10n` 이 없으면 `<resources` 시작 태그에 선언을 추가한다 (likey-android 는 tpcint/likey-android#2424 로 선언돼 있다)
- 저장 전 검증: 변환 전 파일을 지금 규칙(「`l10n:defaultValue` → 본문」)으로, 변환 후 파일을 1-2 규칙(「`l10n:defaultValue` 만」)으로 추출해 키·복수형 여부·기본 문구·`draft` 가 모두 같을 때만 파일을 저장한다. 빈 기본 문구(`""`)는 `null` 과 같게 비교한다 — syncer 는 빈 기본 문구로 `defaultText` 를 등록하지 않으므로(`buildCreatingKey` 의 `if (idKey.defaultValue)`) 두 값의 결과가 같다. 다르면 그 파일을 저장하지 않고 리소스 목록을 로그에 기록하고 종료 코드 1 로 끝난다
- 로그: 모듈별 변환 건수, 건너뛴 건수(사유별), 오류. `--dry-run` 은 같은 집계와 검증만 실행하고 파일을 저장하지 않는다
- 재실행: `l10n:defaultValue` 가 있는 리소스는 건너뛰므로 결과가 같다
- 본문이 이미 영어인 리소스(§1-4)도 본문을 그대로 `l10n:defaultValue` 로 이동한다. 등록된 키의 `l10n:defaultValue` 는 syncer 가 쓰지 않으므로 번역 저장소의 ko 는 바뀌지 않는다

## 8. 1-2 적용 뒤 개발자 작업 방식

| 작업 | 방법 |
|---|---|
| 새 리소스 추가 | `l10n:defaultValue` 에 한국어 문구를 적는다(필수). 본문도 같은 한국어로 적는다 — en 번역이 생기면 컴파일러가 en 으로 바꾼다 |
| ko 문구 수정 | 번역 저장소에서 ko 를 수정한다. en 번역이 없는 키는 그 키를 쓰는 모든 리소스의 `l10n:defaultValue` 를 같은 문구로 수정한다(속성을 삭제한 리소스에는 다시 추가한다) — en 번역이 생기기 전까지 컴파일러가 이 값을 본문으로 출력하므로, 삭제하면 기존 본문(이전 문구)이 유지된다. en 번역이 있는 키는 수정하거나 삭제한다 |
| en 문구 수정 | 번역 저장소에서 en 을 수정한다. 본문은 직접 수정하지 않는다 (컴파일할 때 덮어쓴다) |
| 리소스 이름 변경 | `l10n:key` 에 이전 이름을 지정한다. 이미 등록된 키이므로 `l10n:defaultValue` 는 없어도 된다. `l10n:key` 를 누락하면 번역이 없는 신규 키가 생성된다(`renamed-key` 경고). 그 리소스의 `l10n:defaultValue` 를 삭제한 상태면 L10n 체크가 실패한다 |
| 다른 리소스의 키 재사용 | `l10n:key` 만 지정한다. 본문은 기존 리소스의 본문과 같게 적는다 — 병합 모드 컴파일은 이 리소스의 본문을 갱신하지 않고, 머지 뒤 전체 동기화에서 컴파일러가 출력한다 (§4) |
| 확정되지 않은 문구 | `l10n:draft="true"` 와 `l10n:defaultValue` 를 함께 지정한다 |
| `l10n:defaultValue` 삭제 | 키가 등록된 뒤에는 삭제할 수 있다. en 번역이 없는 키에서 삭제하면 이후 ko 를 수정해도 main 본문이 갱신되지 않으므로, en 번역이 생긴 뒤 삭제한다 |

likey-android README 「번역 키와 `l10n:` 속성」 절에서 바꿀 내용

- 「`values/strings.xml` 의 한국어 본문은 새 키의 ko 번역(기본 문구)으로 등록」 → 본문은 en(컴파일 결과)이고 기본 문구는 `l10n:defaultValue` 로 변경
- 「`l10n:defaultValue` 는 지금 쓰지 않습니다」 삭제. 속성 표에 `l10n:defaultValue` 행 추가 (새 리소스에 필수, 본문과 같은 Android 이스케이프, `format="html"` 은 마크업을 엔티티로 적음)
- 「같은 키를 쓰는 리소스는 본문이 모두 같아야」 → `l10n:defaultValue`(양쪽에 값이 있을 때)·`l10n:draft` 가 같아야로 변경
- 「기존 키의 문구를 바꾸려면 … 모든 리소스의 본문도 같은 문구로 수정」 → 위 표의 「ko 문구 수정」으로 변경
- Android Studio 미리보기는 en 으로 표시된다. 한국어 미리보기는 `@Preview(locale = "ko")` 로 확인한다
- 로컬 `l10n update` 가 main `values/` 의 본문도 수정한다
- 「전환 뒤부터 적용」 안내는 1-1 확인 항목에서 삭제한다 (#484 체크리스트)

## 9. likey-android 적용 절차와 확인

선행: l10n-tools 릴리스 → likey-android l10n-tools 버전 업 PR. rc 에 `base-values-locale` 이 없으면 동작이 같으므로, 1-2 PR 과 분리해 문제가 생겼을 때 원인을 구분한다.

1. 적용 시점: `strings.xml` 을 수정한 열린 PR 수를 확인하고(`gh pr list` 와 PR 별 변경 파일), #team-android 에 공지한다
2. 기준 산출물: 변환 전 develop 에서 APK 를 빌드하고, `aapt2 dump resources` 로 기본 설정과 각 locale 의 문자열을 추출한다
3. 변환 PR (하나의 PR, 단계별 커밋)
   1. `npx l10n-android-move-default-values --dry-run` 으로 집계를 확인한 뒤 실행한다
      - 확인: `git diff --numstat` 에서 각 `strings.xml` 의 추가·삭제 줄 수가 같다. 본문(`>…</string>`) 변경이 없다
   2. rc 에 `"base-values-locale": "en"` 을 추가하고 `npx l10n download` → `npx l10n update` 를 실행한다. main `values/` 본문이 en 으로 바뀐다
      - 확인: `values-xx/` 변경 0건, `npx l10n -n sync` 의 생성 키 0건·오류 0건
   3. 심볼릭 링크 48개와 `LocalizationConventionPlugin`(및 각 모듈의 플러그인 적용 선언)을 삭제한다. 플러그인을 유지하면 빌드할 때 링크를 다시 만든다
   4. README 를 §8 대로 수정한다
4. APK 비교: 2와 같은 빌드 변형으로 빌드해 비교한다. 모든 설정의 문자열이 같아야 한다
   - 변환 전 기본 리소스 = `values-en` 링크(en 번역이 있는 리소스) + main 한국어 본문(en 번역이 없는 리소스)
   - 변환 후 기본 리소스 = en 번역 → `l10n:defaultValue`(= 변환 전 한국어 본문)
   - 다른 항목이 있으면 원인을 확인한다
5. 기기 확인: 지원하지 않는 언어(예: 독일어) 기기에서 en, ko 기기에서 ko 가 표시된다
6. 머지 뒤
   - 첫 전체 동기화의 산출물 커밋에 변경이 없는지 확인한다
   - 열린 PR 작성자에게 안내한다: develop 을 머지한 뒤 새 리소스에 `l10n:defaultValue` 를 추가한다(L10n 체크 오류 메시지가 대상 리소스를 표시한다). `strings.xml` 충돌은 develop 쪽 본문을 쓰고 자기 리소스만 다시 추가한다

## 10. 구현 PR 분할

| 순서 | PR | 내용 |
|---|---|---|
| 1 | `feat(plugin-android)` | `l10n:defaultValue` 를 본문과 같은 Android 이스케이프로 해석 (§3). 독립 |
| 2 | `feat(core)` | `base-values-locale` rc 설정·검증·`l10nrc.schema.json` 생성, 추출기 연결(`bodyAsDefaultValue`, html 이 아닌 리소스의 자식 요소 오류), 같은 키 비교의 `null` 제외(§5), syncer 필수 검사(§6). 이 PR 만 릴리스돼도 en 을 ko 로 등록하는 경우는 생기지 않는다 (컴파일러는 아직 `values/` 를 수정하지 않는다) |
| 3 | `feat(plugin-android)` | 컴파일러의 main `values/` 본문 출력, 전체·병합 모드 (§4) |
| 4 | `feat(plugin-android)` | 변환 명령 (§7) |

- 순서: 1 → 2 → 3·4 (3·4 는 병렬 가능). README(l10n-tools)는 각 PR 에 포함한다
- 4개를 모두 머지한 뒤 릴리스 → likey-android 버전 업 → 변환 PR

## 11. 결정 사항 (2026-12-15)

| 항목 | 결정 | 검토한 대안 |
|---|---|---|
| 판정 위치 | rc 도메인 설정 (§2) | 서버 태그 설정, 파일 표식 |
| 설정 이름 | `base-values-locale` | — |
| `l10n:defaultValue` 표현 | 본문과 같은 Android 이스케이프로 해석 (§3) | XML 디코딩만 (지금 규칙) |
| 같은 키 속성 비교 | `null` 은 비교에서 제외 (§5) | 지금처럼 `null` 과 값도 다름으로 판정 |
| 필수 검사를 실행하는 명령 | `download` 포함, syncer 를 실행하는 모든 명령에서 오류 (§6) | `download` 는 경고만 |
| 변환 명령 형태 | plugin-android bin (§7) | `l10n` 하위 명령 |
| 본문이 번역 저장소의 ko 와 다른 리소스 | 본문을 `l10n:defaultValue` 로 이동 (§7) | 캐시의 ko 번역을 `l10n:defaultValue` 값으로 사용 |
| `values-en/` | 유지 (§4) | 1-2 에서 함께 제거 |
