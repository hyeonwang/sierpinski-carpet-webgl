# WebGL Sierpinski Carpet

컴퓨터 그래픽스 과제로 WebGL을 이용하여 Sierpinski Carpet을 구현한 프로젝트입니다.

## 기능
- Sierpinski Carpet 렌더링
- 분할 횟수 조절
- 색상 변경
- 정사각형을 삼각형 2개로 분할하여 WebGL에서 렌더링

## 실행 방법
`index.html` 파일을 브라우저에서 실행합니다.

## 구현 개요
정사각형을 3x3으로 분할한 뒤 가운데 정사각형을 제외하고,
나머지 8개의 정사각형에 대해 같은 과정을 재귀적으로 반복합니다.
분할이 끝난 정사각형은 WebGL에서 렌더링하기 위해 두 개의 삼각형으로 나누어 points 배열에 저장합니다.