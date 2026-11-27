"use strict";

const TO_RADIAN = Math.PI / 180;
const EARTH_RADIUS_METERS = 6371000;
const HEIGHT_SCALE = 45;

// 고도가 낮은 바다부터 높은 산까지 사용할 색을 정해 둔다.
const COLOR_STOPS = [
    [-9500, [0.03, 0.13, 0.27]],
    [-4500, [0.05, 0.29, 0.54]],
    [-1, [0.20, 0.59, 0.72]],
    [0, [0.26, 0.53, 0.29]],
    [850, [0.47, 0.61, 0.32]],
    [3000, [0.66, 0.51, 0.34]],
    [6000, [0.94, 0.91, 0.84]]
];

function terrainColor(height) {
    for (let i = 1; i < COLOR_STOPS.length; i++) {
        const [high, next] = COLOR_STOPS[i];
        if (height <= high) {
            const [low, previous] = COLOR_STOPS[i - 1];
            const t = Math.max(0, (height - low) / (high - low));
            return previous.map((value, channel) => value + t * (next[channel] - value));
        }
    }
    return COLOR_STOPS[COLOR_STOPS.length - 1][1];
}

function makeGlobe(grid, exaggeration) {
    const rings = grid.length - 2;
    const width = grid[0].length - 1;
    const positions = [];
    const colors = [];
    const triangles = [];

    function addPoint(latitude, longitude, height) {
        const phi = latitude * TO_RADIAN;
        const lambda = longitude * TO_RADIAN;
        const radius = 1 + exaggeration * height / EARTH_RADIUS_METERS;
        const horizontal = radius * Math.cos(phi);

        positions.push(horizontal * Math.sin(lambda), radius * Math.sin(phi),
            horizontal * Math.cos(lambda));
        colors.push(...terrainColor(height));
    }

    // 남극과 북극은 각각 정점 하나만 만든다.
    addPoint(-90, 0, grid[0][0]);
    for (let row = 1; row <= rings; row++) {
        for (let col = 0; col < width; col++) {
            addPoint(-90 + row * 2, -180 + col * 2, grid[row][col]);
        }
    }
    const north = positions.length / 3;
    addPoint(90, 0, grid[grid.length - 1][0]);

    // 경도 양 끝은 같은 지점이라 마지막 열 다음에 첫 열을 붙인다.
    for (let col = 0; col < width; col++) {
        const next = (col + 1) % width;
        triangles.push(0, 1 + next, 1 + col);
        for (let ring = 0; ring < rings - 1; ring++) {
            const a = 1 + ring * width + col;
            const b = 1 + ring * width + next;
            const c = a + width;
            const d = b + width;
            triangles.push(a, b, c, b, d, c);
        }
        const last = 1 + (rings - 1) * width;
        triangles.push(last + col, last + next, north);
    }

    return {
        positions: new Float32Array(positions),
        colors: new Float32Array(colors),
        normals: calculateNormals(positions, triangles),
        triangles: new Uint16Array(triangles)
    };
}

function calculateNormals(positions, triangles) {
    const normals = new Float32Array(positions.length);
    for (let i = 0; i < triangles.length; i += 3) {
        const a = triangles[i] * 3;
        const b = triangles[i + 1] * 3;
        const c = triangles[i + 2] * 3;

        // 삼각형의 두 변 u, v를 구하고 외적한다.
        const ux = positions[b] - positions[a];
        const uy = positions[b + 1] - positions[a + 1];
        const uz = positions[b + 2] - positions[a + 2];
        const vx = positions[c] - positions[a];
        const vy = positions[c + 1] - positions[a + 1];
        const vz = positions[c + 2] - positions[a + 2];

        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        for (const index of [a, b, c]) {
            normals[index] += nx;
            normals[index + 1] += ny;
            normals[index + 2] += nz;
        }
    }

    // 면 법선을 더한 벡터의 길이를 1로 맞춘다.
    for (let i = 0; i < normals.length; i += 3) {
        const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
        normals[i] /= length;
        normals[i + 1] /= length;
        normals[i + 2] /= length;
    }
    return normals;
}

var gl;
var globe, smoothGlobe;
var positionBuffer, normalBuffer;
var modelViewLoc, lightLoc;
var paused = false;
var lastTime = null;
var spin = -95 * TO_RADIAN;
var lightAngle = 0.48;
var movingLight;

window.onload = function init() {
    var canvas = document.getElementById("gl-canvas");
    var status = document.getElementById("status");

    try {
        gl = canvas.getContext("webgl");
        if (!gl) throw new Error("이 환경에서 WebGL을 사용할 수 없습니다.");
        if (typeof earthElevation === "undefined") throw new Error("고도 파일을 찾을 수 없습니다.");

        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0.039, 0.067, 0.110, 1);
        gl.enable(gl.DEPTH_TEST);

        // 교안 예제와 같이 셰이더를 연결한 뒤 정점 버퍼를 설정한다.
        var program = initShaders(gl, "vertex-shader", "fragment-shader");
        gl.useProgram(program);

        globe = makeGlobe(earthElevation, HEIGHT_SCALE);
        smoothGlobe = makeGlobe(earthElevation, 0);

        positionBuffer = bindAttribute(program, "vPosition", globe.positions);
        normalBuffer = bindAttribute(program, "vNormal", globe.normals);
        bindAttribute(program, "vColor", globe.colors);

        var indexBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, globe.triangles, gl.STATIC_DRAW);

        modelViewLoc = gl.getUniformLocation(program, "modelViewMatrix");
        lightLoc = gl.getUniformLocation(program, "lightDirection");
        var projectionLoc = gl.getUniformLocation(program, "projectionMatrix");

        gl.uniformMatrix4fv(projectionLoc, false, new Float32Array([
            0.86, 0,    0,     0,
            0,    0.86, 0,     0,
            0,    0,   -0.45,  0,
            0,    0,    0,     1
        ]));

        var pause = document.getElementById("pause");
        var relief = document.getElementById("relief");
        movingLight = document.getElementById("moving-light");

        pause.onclick = function () {
            paused = !paused;
            pause.textContent = paused ? "다시 시작" : "일시 정지";
        };

        relief.onchange = function () {
            var mesh = this.checked ? globe : smoothGlobe;
            gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
            gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
        };

        status.textContent = "정점 16,022개 · 삼각형 32,040개";
        requestAnimationFrame(render);
    } catch (error) {
        status.textContent = error.message;
        console.error(error);
    }
};

function initShaders(gl, vertexId, fragmentId) {
    function compile(type, id) {
        var shader = gl.createShader(type);
        gl.shaderSource(shader, document.getElementById(id).textContent);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(shader));
        }
        return shader;
    }

    var program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexId));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentId));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program));
    }
    return program;
}


function bindAttribute(program, name, values) {
    var buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
    var location = gl.getAttribLocation(program, name);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(location);
    return buffer;
}

function rotationMatrix(angle) {
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    var ct = Math.cos(-0.23);
    var st = Math.sin(-0.23);

    // Y축 자전 뒤 X축 기울기를 적용한 행렬이다.
    return new Float32Array([
        c,  st * s, -ct * s, 0,
        0,  ct,      st,     0,
        s, -st * c,  ct * c, 0,
        0,  0,       0,      1
    ]);
}

function render(time) {
    var dt = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;

    if (!paused) {
        spin = (spin + dt * 0.35) % (2 * Math.PI);
        if (movingLight.checked) {
            lightAngle = (lightAngle + dt * 0.53) % (2 * Math.PI);
        }
    }

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(modelViewLoc, false, rotationMatrix(spin));
    gl.uniform3f(lightLoc, Math.sin(lightAngle), 0.45, Math.cos(lightAngle));
    gl.drawElements(gl.TRIANGLES, globe.triangles.length, gl.UNSIGNED_SHORT, 0);
    requestAnimationFrame(render);
}
