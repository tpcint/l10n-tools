# android en fallback (#484 1-2단계) 설계

공용 키 구조(#484)의 1-2단계 — android main `values/strings.xml` 의 본문을 en 으로 출력하고 한국어 기본 문구를 `l10n:defaultValue` 로 분리해, 심볼릭 링크 없이 en fallback 이 동작하게 하는 데 필요한 l10n-tools 기능의 설계다. 진행 상황은 #484 의 체크리스트 코멘트에 기록한다.

기준: l10n-tools `20be266`, likey-android develop `16791ec3c8` (2026-12-15 확인)

## 0. 요약

- **활성화 방법**: rc 도메인 설정 `"base-values-locale": "en"` (android 도메인 전용)
- **활성화하면**: 추출기는 본문을 기본 문구로 읽지 않고, 컴파일러는 main `values/strings.xml` 의 본문을 「en 번역 → `l10n:defaultValue` → 기존 본문 유지」 순으로 출력하고, syncer 는 `l10n:defaultValue` 가 없는 신규 공용 키를 오류로 처리한다
- **main `values/` 출력 방식**: 지금 컴파일러의 XML 왕복 변환은 주석을 제거하고 `&amp;` 를 `&` 로 바꾸므로 쓸 수 없다. 리소스 본문의 문자열 범위만 치환한다
- **변환 명령**: `l10n-android-move-default-values` (plugin-android 의 bin, `--dry-run` 지원, 저장 전에 추출 결과가 같은지 검증)
- **`l10n:defaultValue` 표기**: 본문과 같은 Android 이스케이프(`\n`·`\'`)로 해석

## 1. 확인한 현재 동작 (설계 근거)

1. likey-android rc(`tools/.l10nrc`)에 `default-locale` 이 없어 ko 는 `values-ko` 로 출력된다. 지금 main `values/` 를 수정하는 l10n-tools 경로는 없다
2. 컴파일러의 XML 왕복(`parseAndroidXml` → `buildAndroidXml`, fast-xml-parser)은 주석을 제거하고, 본문의 `&amp;` 를 `&` 로 출력해 잘못된 XML 을 만든다 (likey-android main `values/` 의 주석: app 15·presentation 19·chat 5·creator-switch 1)
3. likey-android main `values/strings.xml` 집계: `format="html"` app 8·custom-promotion 4, `<plurals>` app 1, `translatable="false"` app 108·presentation 17 외 소수, `l10n:defaultValue` 0
4. 본문이 이미 영어인 리소스가 있다 (app `login_to_facebook` = `Start with Facebook` 등)
5. 심볼릭 링크는 48개(24 모듈 × 빌드 소스셋 2개)이고 모두 커밋돼 있다. `LocalizationConventionPlugin` 은 링크가 없으면 빌드할 때 다시 생성한다
6. `KeyExtractor.addMessage` 는 같은 공용 키 항목의 `defaultValue`·`draft` 가 다르면 오류를 발생시킨다. `null` 과 값이 있는 경우도 다르다고 판정한다
7. syncer(`buildCreatingKey`)는 공용 키를 생성할 때 `defaultValue` 를 `defaultText: { other }` 로 등록하고, 이미 있는 키에는 `defaultValue` 를 쓰지 않는다
8. 「번역 반영」 버튼(workflow-storage `apply-pr-l10n`)은 `l10n sync --source PR-N`(병합 모드 컴파일) 뒤 결과를 커밋한다. 따라서 병합 모드에서도 main `values/` 본문을 갱신해야 PR 에 en 본문이 커밋된다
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

- 의미: main `values/strings.xml` 의 본문으로 출력할 locale. 설정하면 기본 문구는 `l10n:defaultValue` 에서만 읽는다. 이 문서의 「en 번역」은 이 설정의 locale 번역을 가리킨다
- 검증 (위반하면 명령 시작 시 오류)
  - 도메인 `type` 이 `android`
  - `locales` 에 포함된 locale
  - 출력 설정의 `default-locale` 과 함께 지정하지 않는다 (둘 다 main `values/` 를 출력한다)
  - `type: android` 출력 설정이 있고, 그 출력의 `modules`(없으면 `res-dir`)가 도메인의 추출 대상과 같다. 출력이 적으면 일부 모듈의 main 본문이 갱신되지 않고, 많으면 추출하지 않은 모듈의 본문까지 수정된다
  - 키 방식이 `id`. 오프라인 명령에서 키 방식 기록이 없어 `source` 로 판정된 경우도 오류이고, `l10n download` 를 먼저 실행하라고 안내한다
- 전달 경로: 추출기와 syncer 는 `DomainConfig` 에서 읽는다. 컴파일러는 `compileAll` 이 `CompileOptions.baseValuesLocale` 로 전달한다

검토한 대안

| 방식 | 장점 | 단점 |
|---|---|---|
| **rc 설정 (결정안)** | 한 곳에서 확인. 오프라인 명령도 rc 로 판정. syncer 가 `DomainConfig` 만으로 필수 검사 | rc 와 파일 상태가 다를 수 있다 (아래) |
| 서버 태그 설정 (`keyMode` 처럼) | — | 파일 형식은 리포 상태인데 서버 값으로 판정하면 변환 PR 머지 시점과 서버 설정 변경 시점이 달라진다 |
| 파일 표식 (`<resources l10n:baseValuesLocale="en">`) | 파일 변환과 표식이 같은 편집이라 불일치가 없다 | syncer 필수 검사에 표식 정보를 `KeyEntry` 로 전달해야 한다. 설정이 23개 파일에 분산된다 |

rc 와 파일 상태가 달라도 en 을 ko 로 등록하는 결과로 이어지지 않는다. rc 만 설정하면 등록된 키는 본문이 en 으로 바뀌고 등록되지 않은 리소스는 syncer 가 오류로 처리하며, 파일만 변환하면 지금 동작과 같다.

활성화 전·후 동작

| | 활성화 전 (설정 없음, 지금 동작) | 활성화 후 |
|---|---|---|
| 추출기의 기본 문구 | `l10n:defaultValue` → 없으면 본문 | `l10n:defaultValue` 만 (없으면 `null`) |
| 같은 공용 키의 속성 비교 | `null` 과 값도 다름으로 판정 | `null` 은 비교에서 제외 (§5) |
| 컴파일러 main `values/` | 수정하지 않는다 | 본문 출력 (§4) |
| 컴파일러 `values-xx/` | 지금과 같다 | 지금과 같다 |
| syncer 신규 공용 키 | `l10n:defaultValue` 가 없어도 생성 | 오류 (§6) |

## 3. `l10n:defaultValue` 의 표기

- 문제: 지금 규칙은 「속성을 XML 디코딩한 값 = 본문 추출값」이다. 본문 추출은 html 이 아니면 Android 이스케이프를 해석하므로, 개발자가 본문처럼 `l10n:defaultValue="첫 줄\n둘째 줄"` 로 적으면 백슬래시와 `n` 이 그대로 ko 로 등록된다. 1-2 부터는 개발자가 모든 새 리소스에 이 속성을 적는다
- 결정안: html 이 아닌 리소스의 `l10n:defaultValue` 는 XML 디코딩 뒤 `decodeAndroidStrings` 를 적용한다. `format="html"` 리소스는 지금처럼 XML 디코딩만 한다 (본문도 마크업 그대로 추출한다)
- 호환: `l10n:defaultValue` 는 공용 키 방식에서만 읽고, 공용 키 방식을 쓰는 android 태그는 likey-android 하나다. likey-android 의 `l10n:defaultValue` 사용은 0건이므로 기존 등록 결과에 영향이 없다

## 4. 컴파일러: main `values/` 본문 출력

- 대상: `base-values-locale` 이 설정된 도메인의 각 모듈 main `values/strings.xml`
  - 전체 모드: 번역 대상 리소스 전체
  - 병합 모드(`sync --source`·`_compile --source`): `mergeKeys` 에 해당하는 리소스만
  - 병합 모드의 제한: PR 에서 기존 키를 `l10n:key` 로 재사용한 리소스는 그 키가 `mergeKeys` 에 포함되지 않아, 다음 전체 동기화 전까지 main 본문이 갱신되지 않는다. `values-xx/` 에서 번역이 누락되는 #484 별도 과제와 같은 원인이므로 그 과제에서 함께 해결한다
- 본문 값
  - `<string>`: en 번역 → `l10n:defaultValue` → 기존 본문 유지 (둘 다 없으면 경고 로그를 기록한다)
  - `<plurals>`: en 번역의 form 전체를 `<item>` 으로 출력 → 없으면 `l10n:defaultValue` 를 `quantity="other"` item 하나로 출력 → 둘 다 없으면 기존 본문 유지. Android 는 해당 quantity 의 item 이 없으면 `other` 를 쓰므로, en 번역은 `other` form 이 있을 때만 사용한다
  - `translatable="false"`: 수정하지 않는다
  - `<string>` 을 `l10n:defaultValue` 로 출력할 때 기존 본문의 추출값이 그 값과 같으면 본문을 수정하지 않는다. 추출은 Android 표기의 일부(문장 중간의 공백 보존 따옴표, 줄바꿈 축약)를 문자 그대로의 값으로 바꾸므로, 다시 인코딩하면 화면 표시가 달라질 수 있다. 그래서 en 번역이 없는 리소스는 변환 뒤에도 본문이 바뀌지 않는다
- 출력 방식: 추출기와 같은 htmlparser2(`withStartIndices`·`withEndIndices`)로 각 리소스 본문의 문자열 범위를 구하고, 본문 문자열만 치환한다. 속성·리소스 순서·주석·들여쓰기·XML 선언은 원문 그대로 유지된다. 결과가 원문과 같으면 파일을 저장하지 않는다
  - `<plurals>` 는 내부 item 을 다시 생성한다. 첫 item 앞의 공백을 들여쓰기 표본으로 쓴다
  - 빈 요소 `<string name="x"/>` 는 `<string name="x">값</string>` 으로 바꾼다
- 본문 인코딩
  - `format="html"` 리소스: 값을 파싱해 태그 구조는 유지하고, 텍스트와 태그 속성 값을 디코딩한 뒤 다시 인코딩한다. 텍스트는 `&`·`<`·`>` 를 엔티티로 바꾸고 이스케이프되지 않은 작은따옴표를 `\'` 로 바꾼다. 속성 값은 XML 속성 값으로만 인코딩한다. XML 로 출력할 수 없는 값(잘못된 태그 이름 등)이면 컴파일이 실패한다. `values-xx` 출력도 같은 함수로 바꾼다 — 지금은 `<font color='red'>` 의 작은따옴표까지 `\'` 로 바뀐다
  - html 이 아닌 리소스의 문구 안 자식 요소(`<b>`·`<xliff:g>` 등)는 지원하지 않는다. 본문에 태그가 있는지로 판정하면 컴파일한 본문(en)에 태그가 없을 때 다음 컴파일에서 판정이 바뀌기 때문이다. `base-values-locale` 설정 뒤의 추출기·컴파일러와 변환 명령이 이런 리소스를 오류로 처리하므로, 스타일이 필요한 문구는 `format="html"` 로 바꾼다 (likey-android 0건)
  - 기존 본문이 CDATA: CDATA 를 유지한다
  - 그 외: `encodeAndroidStrings(value, false)` 뒤 `&`·`<`·`>` 를 엔티티로 바꾼다. `values-xx` 처럼 특수문자가 있다고 CDATA 로 바꾸지 않는다 — `values-xx` 는 main 본문이 CDATA 인지로 CDATA 여부를 정하기 때문이다
- `values-en/` 은 지금처럼 출력한다. main `values/` 와 내용이 같아지지만, 제거는 1-2 범위에서 제외한다

## 5. 같은 공용 키의 속성 비교

- 문제: 1-2 뒤에는 등록된 키의 `l10n:defaultValue` 를 삭제할 수 있고, 다른 모듈에서 `l10n:key` 로 키를 재사용한다. 한 리소스에만 `l10n:defaultValue` 가 있으면 지금 규칙(§1-6)으로는 추출이 실패한다
- 결정안: `base-values-locale` 설정 시 `defaultValue` 가 `null` 인 항목은 비교에서 제외하고, 둘 다 값이 있고 다를 때만 오류로 처리한다. keys 파일에 포함되는 값은 값이 있는 쪽이다. `draft`·복수형 여부 비교는 지금과 같다

## 6. syncer: `l10n:defaultValue` 필수 검사

- 위치: syncer-l10n-storage 가 생성 대상을 정한 뒤, 업로드 전. 생성 대상 전체를 확인해 한 번에 오류를 발생시킨다
- 조건: 도메인에 `base-values-locale` 이 설정돼 있고 생성할 공용 키의 `defaultValue` 가 없다. `l10n:draft="true"` 키도 해당한다
- 다른 태그의 기존 키: syncer 는 이 태그로 점유된 키만 조회하므로, 다른 플랫폼 태그에만 있는 공용 키를 재사용해도 생성 대상으로 판정한다. 후보가 있을 때만 프로젝트 전체 키(`listAllKeysToServe`)를 조회해 이미 있는 공용 키는 검사에서 제외한다
- 적용 명령: syncer 를 실행하는 `sync`·`upload`·`download`. `-n` 도 포함한다. PR 의 L10n 체크는 `pr-l10n.yml` 이 `check --source` 앞에 실행하는 `sync --source` 단계에서 머지 전에 실패한다
- 오프라인 명령(`update`·`_extractKeys`·`--source` 없는 `_compile`)은 키를 생성하지 않으므로 검사하지 않는다
- 오류 메시지 (기존 메시지처럼 영문)

  ```
  cannot create id keys without l10n:defaultValue (the body of values/strings.xml is compiled from en):
    publish_button at feature/wall/src/main/res/values/strings.xml:120
  add l10n:defaultValue with the base text, or set l10n:key to the previous resource name if the resource was renamed
  ```

## 7. 일회성 변환 명령

- 이름·형태: `l10n-android-move-default-values [-r rcfile] [-d domains] [--dry-run]`. plugin-android 의 bin 으로 둔다 (`l10n-android-diff-keys` 와 같은 방식). 대상 파일은 rc 의 `modules`(없으면 `res-dir`)로 정하며 추출기와 같다
- 실행 조건: 도메인에 `base-values-locale` 이 설정돼 있으면 실행을 거부한다. 설정 뒤에는 본문이 en 일 수 있어 en 을 기본 문구로 이동하게 된다. 따라서 순서는 변환 → rc 설정이다
- 리소스별 동작

  | 리소스 | 동작 |
  |---|---|
  | `translatable="false"` | 건너뛴다 |
  | `l10n:defaultValue` 가 이미 있음 | 수정하지 않는다. 본문 추출값과 다르면 그 리소스를 로그에 기록한다 |
  | `<string>` | 본문 추출값을 §3 규칙으로 인코딩해 시작 태그의 마지막 속성 뒤에 추가한다. `format="html"` 은 마크업을 엔티티로 이스케이프한다 |
  | html 이 아닌 리소스의 문구 안 자식 요소 | 오류. `format="html"` 로 바꾼 뒤 다시 실행한다 (§4) |
  | `<plurals>` | `quantity="other"` item(없으면 첫 item)의 추출값을 `<plurals>` 의 `l10n:defaultValue` 로 추가한다. ko 의 복수형은 `other` 하나이고 syncer 도 `defaultText: { other }` 하나로 등록한다. `other` 와 문구가 다른 form 은 en 번역이 없으면 출력되지 않으므로 로그에 기록한다 |
  | 본문이 비어 있음 | 건너뛰고 그 리소스를 로그에 기록한다 |

- 본문은 수정하지 않는다. en 본문은 이후 컴파일러가 출력한다
- `xmlns:l10n` 이 없으면 `<resources` 시작 태그에 선언을 추가한다
- 저장 전 검증: 변환 전 파일을 지금 규칙(「`l10n:defaultValue` → 본문」)으로, 변환 후 파일을 1-2 규칙(「`l10n:defaultValue` 만」)으로 추출해 키·복수형 여부·기본 문구·`draft` 가 모두 같을 때만 파일을 저장한다. 다르면 그 파일을 저장하지 않고 리소스 목록을 로그에 기록하고 종료 코드 1 로 끝난다
- 로그: 모듈별 변환 건수, 건너뛴 건수(사유별), 오류. `--dry-run` 은 같은 집계와 검증만 실행하고 파일을 저장하지 않는다
- 재실행: `l10n:defaultValue` 가 있는 리소스는 건너뛰므로 결과가 같다
- 본문이 이미 영어인 리소스(§1-4)도 본문을 그대로 `l10n:defaultValue` 로 이동한다. 등록된 키의 `l10n:defaultValue` 는 syncer 가 쓰지 않으므로 번역 저장소의 ko 는 바뀌지 않는다

## 8. 1-2 적용 뒤 개발자 작업 방식

| 작업 | 방법 |
|---|---|
| 새 리소스 추가 | `l10n:defaultValue` 에 한국어 문구를 적는다(필수). 본문도 같은 한국어로 적는다 — en 번역이 생기면 컴파일러가 en 으로 바꾼다 |
| ko 문구 수정 | 번역 저장소에서 ko 를 수정한다. en 번역이 없는 키는 그 키를 쓰는 모든 리소스의 `l10n:defaultValue` 를 같은 문구로 수정한다 — en 번역이 생기기 전까지 컴파일러가 이 값을 본문으로 출력한다 |
| en 문구 수정 | 번역 저장소에서 en 을 수정한다. 본문은 직접 수정하지 않는다 (컴파일할 때 덮어쓴다) |
| 리소스 이름 변경 | `l10n:key` 에 이전 이름을 지정한다. 이미 등록된 키이므로 `l10n:defaultValue` 는 없어도 된다 |
| 다른 리소스의 키 재사용 | `l10n:key` 만 지정한다. 본문은 기존 리소스의 본문과 같게 적는다 (§4 병합 모드의 제한) |
| 확정되지 않은 문구 | `l10n:draft="true"` 와 `l10n:defaultValue` 를 함께 지정한다 |
| `l10n:defaultValue` 삭제 | 키가 등록되고 en 번역이 생긴 뒤에는 삭제할 수 있다 |

likey-android README 「번역 키와 `l10n:` 속성」 절에서 바꿀 내용

- 「`values/strings.xml` 의 한국어 본문은 새 키의 ko 번역(기본 문구)으로 등록」 → 본문은 en(컴파일 결과)이고 기본 문구는 `l10n:defaultValue` 로 변경
- 「`l10n:defaultValue` 는 지금 쓰지 않습니다」 삭제. 속성 표에 `l10n:defaultValue` 행 추가 (새 리소스에 필수, 본문과 같은 Android 이스케이프, `format="html"` 은 마크업을 엔티티로 적음)
- 「같은 키를 쓰는 리소스는 본문이 모두 같아야」 → `l10n:defaultValue`(양쪽에 값이 있을 때)·`l10n:draft` 가 같아야로 변경
- 「기존 키의 문구를 바꾸려면 … 모든 리소스의 본문도 같은 문구로 수정」 → 위 표의 「ko 문구 수정」으로 변경
- Android Studio 미리보기는 en 으로 표시된다. 한국어 미리보기는 `@Preview(locale = "ko")` 로 확인한다
- 로컬 `l10n update` 가 main `values/` 의 본문도 수정한다

## 9. likey-android 적용 절차와 확인

선행: l10n-tools 릴리스 → likey-android l10n-tools 버전 업 PR. rc 에 `base-values-locale` 이 없으면 동작이 같으므로, 1-2 PR 과 분리해 문제가 생겼을 때 원인을 구분한다.

1. 적용 시점: `strings.xml` 을 수정한 열린 PR 수를 확인하고 #team-android 에 공지한다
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
5. 기기 확인: 지원하지 않는 언어(예: 독일어) 기기에서 en, ko 기기에서 ko 가 표시된다
6. 머지 뒤
   - 첫 전체 동기화의 산출물 커밋에 변경이 없는지 확인한다
   - 열린 PR 작성자에게 안내한다: develop 을 머지한 뒤 새 리소스에 `l10n:defaultValue` 를 추가한다(L10n 체크 오류 메시지가 대상 리소스를 표시한다)

## 10. 구현 범위

l10n-tools 변경은 한 PR 로 구현한다. rc 설정·추출기·컴파일러·변환 명령·syncer 가 같은 규칙(`l10n:defaultValue` 표기, 자식 요소 오류, html 인코딩)을 함께 쓰고, 변환 → 추출 → 컴파일 흐름은 모든 부분이 있어야 확인할 수 있기 때문이다. 릴리스 뒤 likey-android 버전 업 → 변환 PR 순서로 적용한다 (§9).

## 11. 결정 사항 (2026-12-15)

| 항목 | 결정 | 검토한 대안 |
|---|---|---|
| 판정 위치 | rc 도메인 설정 (§2) | 서버 태그 설정, 파일 표식 |
| 설정 이름 | `base-values-locale` | — |
| `l10n:defaultValue` 표기 | 본문과 같은 Android 이스케이프로 해석 (§3) | XML 디코딩만 (지금 규칙) |
| 같은 키 속성 비교 | `null` 은 비교에서 제외 (§5) | 지금처럼 `null` 과 값도 다름으로 판정 |
| 필수 검사를 실행하는 명령 | `download` 포함, syncer 를 실행하는 모든 명령에서 오류 (§6) | `download` 는 경고만 |
| 변환 명령 형태 | plugin-android bin (§7) | `l10n` 하위 명령 |
| 본문이 번역 저장소의 ko 와 다른 리소스 | 본문을 `l10n:defaultValue` 로 이동 (§7) | 캐시의 ko 번역을 `l10n:defaultValue` 값으로 사용 |
| `values-en/` | 유지 (§4) | 1-2 에서 함께 제거 |
| 구현 PR | 한 PR (§10) | 기능별 4개 PR |
