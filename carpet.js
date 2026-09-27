"use strict";

var gl;
var program;
var bufferId;
var colorLoc;

var points = [];
var level = 3;
var carpetColor = [0.12, 0.53, 0.90, 1.0];

window.onload = function init() {
    var canvas = document.getElementById("gl-canvas");

    gl = canvas.getContext("webgl");

    if (!gl) {
        alert("WebGL을 사용할 수 없습니다.");
        return;
    }

    // WebGL 기본 설정
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(1.0, 1.0, 1.0, 1.0);

    // shader 준비
    program = initShaders(gl, "vertex-shader", "fragment-shader");
    gl.useProgram(program);

    // 정점 데이터를 넣을 buffer 생성
    bufferId = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);

    var vPosition = gl.getAttribLocation(program, "vPosition");
    gl.vertexAttribPointer(vPosition, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vPosition);

    colorLoc = gl.getUniformLocation(program, "uColor");

    // 처음 화면 그리기
    makeCarpet();
    render();

    // 분할 횟수 slider 이벤트
    document.getElementById("level").oninput = function () {
        level = Number(this.value);
        document.getElementById("level-text").innerHTML = level;

        makeCarpet();
        render();
    };

    // 색상 선택 이벤트
    document.getElementById("color").oninput = function () {
        carpetColor = hexToColor(this.value);
        render();
    };
};


// Sierpinski Carpet 전체를 다시 만드는 함수
function makeCarpet() {
    points = [];

    // clip 좌표계 안에 여백을 조금 두고 정사각형을 배치
    var startX = -0.9;
    var startY = -0.9;
    var size = 1.8;

    divideSquare(startX, startY, size, level);

    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);

    var squareCount = points.length / 12;
    var triangleCount = points.length / 6;

    document.getElementById("info").innerHTML =
        "분할 횟수: " + level +
        " / 정사각형 수: " + squareCount +
        " / 삼각형 수: " + triangleCount;
}


// 정사각형을 3x3으로 나누고 가운데를 제외한 8칸만 다시 분할한다
function divideSquare(x, y, size, count) {
    if (count === 0) {
        addSquare(x, y, size);
        return;
    }

    var smallSize = size / 3.0;

    for (var row = 0; row < 3; row++) {
        for (var col = 0; col < 3; col++) {

            // 가운데 정사각형은 비워 둔다
            if (row === 1 && col === 1) {
                continue;
            }

            var nextX = x + col * smallSize;
            var nextY = y + row * smallSize;

            divideSquare(nextX, nextY, smallSize, count - 1);
        }
    }
}


// WebGL은 삼각형으로 그리므로 정사각형 하나를 삼각형 두 개로 저장한다
function addSquare(x, y, size) {
    var x0 = x;
    var y0 = y;
    var x1 = x + size;
    var y1 = y + size;

    // triangle 1
    points.push(x0, y0);
    points.push(x1, y0);
    points.push(x1, y1);

    // triangle 2
    points.push(x0, y0);
    points.push(x1, y1);
    points.push(x0, y1);
}


function render() {
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.uniform4fv(colorLoc, carpetColor);

    // points에는 x,y가 번갈아 들어가므로 정점 개수는 points.length / 2
    gl.drawArrays(gl.TRIANGLES, 0, points.length / 2);
}


// HTML color input의 #RRGGBB 값을 WebGL에서 쓰는 0~1 RGB 값으로 바꾼다
function hexToColor(hex) {
    var r = parseInt(hex.substring(1, 3), 16) / 255.0;
    var g = parseInt(hex.substring(3, 5), 16) / 255.0;
    var b = parseInt(hex.substring(5, 7), 16) / 255.0;

    return [r, g, b, 1.0];
}


// 아래 두 함수는 HTML 안의 shader 코드를 읽어서 WebGL program으로 만드는 부분
function initShaders(gl, vertexId, fragmentId) {
    var vertexShader = loadShader(gl, vertexId, gl.VERTEX_SHADER);
    var fragmentShader = loadShader(gl, fragmentId, gl.FRAGMENT_SHADER);

    var shaderProgram = gl.createProgram();

    gl.attachShader(shaderProgram, vertexShader);
    gl.attachShader(shaderProgram, fragmentShader);
    gl.linkProgram(shaderProgram);

    if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) {
        alert("Shader 연결 실패: " + gl.getProgramInfoLog(shaderProgram));
        return null;
    }

    return shaderProgram;
}


function loadShader(gl, shaderId, shaderType) {
    var shaderScript = document.getElementById(shaderId);
    var shaderSource = shaderScript.textContent;

    var shader = gl.createShader(shaderType);

    gl.shaderSource(shader, shaderSource);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        alert("Shader 컴파일 실패: " + gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }

    return shader;
}