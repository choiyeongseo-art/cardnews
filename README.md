# 부산 덕질 스튜디오

부산 팝업·전시 공지, 기사, YouTube 설명·자막을 인스타그램 카드뉴스로 편집합니다. 카드 규격은 1080 × 1350 px입니다.

## 실행

Node.js 22 이상에서 다음 명령을 실행한 뒤 http://127.0.0.1:4177/ 을 엽니다.

```sh
node build.mjs
node --env-file-if-exists=.env server.mjs
```

공지·기사·자막은 추출 결과를 검토한 뒤 카드에 반영합니다. 접근이 제한된 원문은 본문을 붙여넣고, 제공되지 않는 자막은 SRT/VTT를 추가하세요. YouTube 응답에서 실제로 자막을 확보한 경우에만 자동 자막 분석을 수행합니다. 출구와 도보 시간은 지도나 행사장 안내에서 확인한 값을 정보 검토 화면에 넣으세요.

서면 삼정타워와 롯데백화점 부산본점은 공식 교통 및 매장 안내를 검토 후보로 제공합니다. 링크를 열어 출구와 층수를 확인한 뒤 반영할 수 있습니다.

PNG·ZIP은 발행에, Markdown·TXT·JSON은 ChatGPT에서 카피를 편집하는 데 사용할 수 있습니다. Figma는 가져오기 플러그인과 레이어 ZIP을 사용하고, Canva에는 편집용 PPTX를 올립니다. 작업물은 브라우저에 자동 저장되며 프로젝트 백업을 불러올 수 있습니다.

## 배포와 Canva 연동

`node build.mjs`로 Cloudflare Worker용 `dist/server/index.js`와 GitHub Pages용 `dist/pages`를 생성합니다. 정적 배포에서는 공개 웹 리더를 통한 본문 수집과 사용자 본문·자막 입력을 쓸 수 있습니다. YouTube 자막의 자동 확보와 Canva OAuth는 서버 배포에서 동작합니다.

Canva 직접 가져오기를 사용하려면 OAuth 통합에서 `design:content:write` 권한과 콜백 URL을 등록하고 서버에 `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`, `CANVA_REDIRECT_URI`를 설정하세요. 계정 연동 없이 PPTX로 옮길 수 있습니다.
