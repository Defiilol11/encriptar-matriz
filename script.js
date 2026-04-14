const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let soundEnabled = true;

let currentMode = "encrypt";
let currentSize = 3;
let MOD = 97;

const PROFILE_PRESETS = {
    ascii97: {
        id: "ascii97",
        name: "ASCII completo",
        description: "Rango ASCII desde 32 con 97 simbolos",
        mode: "ascii-range",
        base: 32,
        size: 97,
        padChar: " ",
        normalizeUpper: false,
    },
    es31: {
        id: "es31",
        name: "Espanol tecnico 31",
        description: "A-Z, N con tilde, espacio y puntuacion basica",
        mode: "custom",
        alphabet: "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ .,?",
        padChar: " ",
        normalizeUpper: true,
    },
    en26: {
        id: "en26",
        name: "English 26",
        description: "A-Z",
        mode: "custom",
        alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
        padChar: "A",
        normalizeUpper: true,
    },
    en27: {
        id: "en27",
        name: "English 27",
        description: "A-Z y espacio",
        mode: "custom",
        alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ ",
        padChar: " ",
        normalizeUpper: true,
    },
    pt31: {
        id: "pt31",
        name: "Portugues tecnico 31",
        description: "A-Z, C cedilla, espacio y puntuacion basica",
        mode: "custom",
        alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZÇ .,?",
        padChar: " ",
        normalizeUpper: true,
    },
    de31: {
        id: "de31",
        name: "Deutsch 31",
        description: "A-Z, vocales umlaut, esszett y espacio",
        mode: "custom",
        alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜß ",
        padChar: " ",
        normalizeUpper: true,
    },
    ru34: {
        id: "ru34",
        name: "Ruso 34",
        description: "Alfabeto ruso completo y espacio",
        mode: "custom",
        alphabet: "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ ",
        padChar: " ",
        normalizeUpper: true,
    },
    gr25: {
        id: "gr25",
        name: "Griego 25",
        description: "Alfabeto griego y espacio",
        mode: "custom",
        alphabet: "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ ",
        padChar: " ",
        normalizeUpper: true,
    },
    alnum37: {
        id: "alnum37",
        name: "Alfanumerico 37",
        description: "A-Z, 0-9 y espacio",
        mode: "custom",
        alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ",
        padChar: " ",
        normalizeUpper: true,
    },
    hex16: {
        id: "hex16",
        name: "Hexadecimal 16",
        description: "Digitos hexadecimales",
        mode: "custom",
        alphabet: "0123456789ABCDEF",
        padChar: "0",
        normalizeUpper: true,
    },
    base64: {
        id: "base64",
        name: "Base64 64",
        description: "Tabla base64 clasica",
        mode: "custom",
        alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
        padChar: "A",
        normalizeUpper: false,
    },
};

let customProfile = {
    id: "custom-json",
    name: "Personalizado JSON",
    description: "Perfil definido por el usuario",
    mode: "custom",
    alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ ",
    padChar: " ",
    normalizeUpper: true,
};

let activeProfile = null;
let activeAlphabetChars = [];
let activeIndexMap = new Map();
let machineModeEnabled = false;
let savedPages = [];
let lastInverseForPdf = null;
let lastPdfMeta = null;
let machineKeyMap = new Map();

const MACHINE_LAYOUT = [
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "Backspace"],
    ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ñ", "Enter"],
    ["z", "x", "c", "v", "b", "n", "m", ",", ".", "-"],
    [" "]
];

function toggleSound() {
    soundEnabled = !soundEnabled;
    const btn = document.getElementById("sound-toggle");
    btn.innerText = soundEnabled ? "Sonido: ON" : "Sonido: OFF";

    if (soundEnabled && audioCtx.state === "suspended") {
        audioCtx.resume();
    }

    playSound("click");
}

function createNoiseBuffer(seconds) {
    const frameCount = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, frameCount, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < frameCount; i++) {
        data[i] = Math.random() * 2 - 1;
    }

    return buffer;
}

function playNoiseBurst(start, duration, gainFrom, gainTo, filterFreq) {
    const source = audioCtx.createBufferSource();
    source.buffer = createNoiseBuffer(duration);

    const filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(filterFreq, start);
    filter.Q.value = 1.2;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(gainFrom, start);
    gain.gain.linearRampToValueAtTime(gainTo, start + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    source.start(start);
    source.stop(start + duration);
}

function playSound(type) {
    if (!soundEnabled) {
        return;
    }

    if (audioCtx.state === "suspended") {
        audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === "type") {
        // Simula golpe metalico corto de tecla fisica.
        osc.type = "square";
        osc.frequency.setValueAtTime(180 + Math.random() * 70, now);
        gainNode.gain.setValueAtTime(0.045, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
        osc.start(now);
        osc.stop(now + 0.03);

        playNoiseBurst(now, 0.03, 0.03, 0.001, 2900 + Math.random() * 500);
        return;
    }

    if (type === "process") {
        // Sonido de carro y campana.
        osc.type = "triangle";
        osc.frequency.setValueAtTime(780, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);
        gainNode.gain.setValueAtTime(0.06, now);
        gainNode.gain.linearRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);

        playNoiseBurst(now + 0.03, 0.11, 0.04, 0.001, 1200);
        return;
    }

    if (type === "error") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(130, now);
        gainNode.gain.setValueAtTime(0.05, now);
        gainNode.gain.linearRampToValueAtTime(0, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.16);
        return;
    }

    if (type === "eject") {
        // Friccion de papel/rodillo para "nueva hoja".
        playNoiseBurst(now, 0.36, 0.08, 0.001, 950);
        return;
    }

    osc.type = "sine";
    osc.frequency.setValueAtTime(640, now);
    gainNode.gain.setValueAtTime(0.022, now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.08);
}

function mod(n, m) {
    return ((n % m) + m) % m;
}

function gcd(a, b) {
    let x = Math.abs(a);
    let y = Math.abs(b);

    while (y !== 0) {
        const temp = y;
        y = x % y;
        x = temp;
    }

    return x;
}

function modInverse(a, m) {
    const normalized = mod(a, m);

    if (normalized === 0) {
        return null;
    }

    let t = 0;
    let newT = 1;
    let r = m;
    let newR = normalized;

    while (newR !== 0) {
        const q = Math.floor(r / newR);
        [t, newT] = [newT, t - q * newT];
        [r, newR] = [newR, r - q * newR];
    }

    if (r !== 1) {
        return null;
    }

    return t < 0 ? t + m : t;
}

function identityMatrix(size) {
    const matrix = [];

    for (let row = 0; row < size; row++) {
        const line = Array(size).fill(0);
        line[row] = 1;
        matrix.push(line);
    }

    return matrix;
}

function cloneMatrix(mx) {
    return mx.map((row) => [...row]);
}

function swapRows(mx, a, b) {
    [mx[a], mx[b]] = [mx[b], mx[a]];
}

function swapCols(mx, a, b) {
    for (let row = 0; row < mx.length; row++) {
        [mx[row][a], mx[row][b]] = [mx[row][b], mx[row][a]];
    }
}

function addRowMultiple(mx, target, source, factor, modulus) {
    for (let col = 0; col < mx[target].length; col++) {
        mx[target][col] = mod(mx[target][col] + factor * mx[source][col], modulus);
    }
}

function addColMultiple(mx, target, source, factor, modulus) {
    for (let row = 0; row < mx.length; row++) {
        mx[row][target] = mod(mx[row][target] + factor * mx[row][source], modulus);
    }
}

function scaleRow(mx, row, factor, modulus) {
    for (let col = 0; col < mx[row].length; col++) {
        mx[row][col] = mod(mx[row][col] * factor, modulus);
    }
}

function scaleCol(mx, col, factor, modulus) {
    for (let row = 0; row < mx.length; row++) {
        mx[row][col] = mod(mx[row][col] * factor, modulus);
    }
}

function randomInt(max) {
    return Math.floor(Math.random() * max);
}

function getUnits(modulus) {
    const units = [];

    for (let i = 1; i < modulus; i++) {
        if (gcd(i, modulus) === 1) {
            units.push(i);
        }
    }

    return units;
}

function generateInvertibleMatrix(size, modulus) {
    const units = getUnits(modulus);

    if (units.length === 0) {
        throw new Error("No hay unidades invertibles para este modulo.");
    }

    const matrix = identityMatrix(size);
    const steps = size * 10 + 24;

    for (let i = 0; i < steps; i++) {
        const op = randomInt(6);
        const a = randomInt(size);
        let b = randomInt(size);

        while (b === a) {
            b = randomInt(size);
        }

        const factor = randomInt(modulus);
        const scale = units[randomInt(units.length)];

        if (op === 0) {
            swapRows(matrix, a, b);
            continue;
        }

        if (op === 1) {
            addRowMultiple(matrix, a, b, factor, modulus);
            continue;
        }

        if (op === 2) {
            scaleRow(matrix, a, scale, modulus);
            continue;
        }

        if (op === 3) {
            swapCols(matrix, a, b);
            continue;
        }

        if (op === 4) {
            addColMultiple(matrix, a, b, factor, modulus);
            continue;
        }

        scaleCol(matrix, a, scale, modulus);
    }

    return matrix;
}

function inverseMatrix(mx) {
    const n = mx.length;
    const mat = cloneMatrix(mx);
    const inv = identityMatrix(n);

    for (let col = 0; col < n; col++) {
        let pivot = -1;

        for (let row = col; row < n; row++) {
            const value = mod(mat[row][col], MOD);
            if (value !== 0 && modInverse(value, MOD) !== null) {
                pivot = row;
                break;
            }
        }

        if (pivot === -1) {
            return null;
        }

        if (pivot !== col) {
            swapRows(mat, pivot, col);
            swapRows(inv, pivot, col);
        }

        const pivotVal = mod(mat[col][col], MOD);
        const invPivot = modInverse(pivotVal, MOD);

        if (invPivot === null) {
            return null;
        }

        for (let k = 0; k < n; k++) {
            mat[col][k] = mod(mat[col][k] * invPivot, MOD);
            inv[col][k] = mod(inv[col][k] * invPivot, MOD);
        }

        for (let row = 0; row < n; row++) {
            if (row === col) {
                continue;
            }

            const factor = mod(mat[row][col], MOD);

            for (let k = 0; k < n; k++) {
                mat[row][k] = mod(mat[row][k] - factor * mat[col][k], MOD);
                inv[row][k] = mod(inv[row][k] - factor * inv[col][k], MOD);
            }
        }
    }

    return inv;
}

function determinantMod(mx) {
    const n = mx.length;
    const mat = cloneMatrix(mx);
    let det = 1;
    let sign = 1;

    for (let col = 0; col < n; col++) {
        let pivot = -1;

        for (let row = col; row < n; row++) {
            const value = mod(mat[row][col], MOD);
            if (value !== 0 && modInverse(value, MOD) !== null) {
                pivot = row;
                break;
            }
        }

        if (pivot === -1) {
            return 0;
        }

        if (pivot !== col) {
            swapRows(mat, pivot, col);
            sign *= -1;
        }

        const pivotVal = mod(mat[col][col], MOD);
        const invPivot = modInverse(pivotVal, MOD);

        if (invPivot === null) {
            return null;
        }

        det = mod(det * pivotVal, MOD);

        for (let row = col + 1; row < n; row++) {
            const factor = mod(mat[row][col] * invPivot, MOD);

            for (let k = col; k < n; k++) {
                mat[row][k] = mod(mat[row][k] - factor * mat[col][k], MOD);
            }
        }
    }

    if (sign < 0) {
        det = mod(-det, MOD);
    }

    return det;
}

function sanitizeMatrixInput(inputEl) {
    const parsed = Number.parseInt(inputEl.value, 10);
    const value = Number.isNaN(parsed) ? 0 : mod(parsed, MOD);
    inputEl.value = value;
}

function getMatrix() {
    const matrix = [];

    for (let row = 0; row < currentSize; row++) {
        const line = [];

        for (let col = 0; col < currentSize; col++) {
            const input = document.getElementById(`k${row}${col}`);
            const parsed = Number.parseInt(input.value, 10);
            const value = Number.isNaN(parsed) ? 0 : mod(parsed, MOD);
            input.value = value;
            line.push(value);
        }

        matrix.push(line);
    }

    return matrix;
}

function writeMatrix(matrix) {
    for (let row = 0; row < currentSize; row++) {
        for (let col = 0; col < currentSize; col++) {
            const input = document.getElementById(`k${row}${col}`);
            input.value = mod(matrix[row][col], MOD);
        }
    }
}

function setKeyStatus(message, ok) {
    const status = document.getElementById("key-status");
    status.innerText = message;
    status.className = `status ${ok ? "status-ok" : "status-error"}`;
}

function buildMatrixInput(regenerate = true) {
    currentSize = Number.parseInt(document.getElementById("matrix-size").value, 10);

    const container = document.getElementById("dynamic-matrix-container");
    let html = `<div class="matrix-grid" style="grid-template-columns: repeat(${currentSize}, minmax(0, 1fr));">`;

    for (let row = 0; row < currentSize; row++) {
        for (let col = 0; col < currentSize; col++) {
            html += `<input type="number" id="k${row}${col}" class="matrix-cell" min="0" max="${MOD - 1}" value="0">`;
        }
    }

    html += "</div>";
    container.innerHTML = html;

    const inputs = container.querySelectorAll(".matrix-cell");
    inputs.forEach((inputEl) => {
        inputEl.addEventListener("input", () => {
            playSound("type");
            sanitizeMatrixInput(inputEl);
            checkKey();
        });
    });

    if (regenerate) {
        generateRandomKey();
        return;
    }

    checkKey();
}

function generateRandomKey() {
    playSound("click");

    try {
        const matrix = generateInvertibleMatrix(currentSize, MOD);
        writeMatrix(matrix);
        checkKey();
    } catch (error) {
        setKeyStatus(`Error al generar llave: ${error.message}`, false);
    }
}

function checkKey() {
    const container = document.getElementById("dynamic-matrix-container");
    if (!container || !container.querySelector(".matrix-cell")) {
        return false;
    }

    const matrix = getMatrix();
    const inverse = inverseMatrix(matrix);

    const processBtn = document.getElementById("process-btn");

    if (!inverse) {
        setKeyStatus(`Llave invalida para mod ${MOD}.`, false);
        processBtn.disabled = true;
        return false;
    }

    const det = determinantMod(matrix);
    const detLabel = det === null ? "n/a" : det;

    setKeyStatus(`Llave valida | det ${detLabel} | mod ${MOD}`, true);
    processBtn.disabled = false;
    return true;
}

function setMode(mode) {
    currentMode = mode;
    playSound("click");

    const encryptBtn = document.getElementById("tab-encrypt");
    const decryptBtn = document.getElementById("tab-decrypt");

    encryptBtn.classList.remove("active");
    decryptBtn.classList.remove("active");

    if (mode === "encrypt") {
        encryptBtn.classList.add("active");
        document.getElementById("input-label").innerText = "Texto a encriptar";
        document.getElementById("process-btn").innerText = "Ejecutar encriptacion";
    } else {
        decryptBtn.classList.add("active");
        document.getElementById("input-label").innerText = "Texto a desencriptar";
        document.getElementById("process-btn").innerText = "Ejecutar desencriptacion";
    }

    document.getElementById("output-text").value = "";
    document.getElementById("viz-panel").classList.add("hidden");
    checkKey();
}

function normalizeInputText(text) {
    if (activeProfile.mode === "custom" && activeProfile.normalizeUpper) {
        return text.toUpperCase();
    }

    return text;
}

function charToNum(char) {
    if (activeProfile.mode === "ascii-range") {
        const code = char.charCodeAt(0);
        if (code < activeProfile.base || code >= activeProfile.base + activeProfile.size) {
            return mod(activeProfile.padChar.charCodeAt(0) - activeProfile.base, MOD);
        }

        return code - activeProfile.base;
    }

    const candidate = activeProfile.normalizeUpper ? char.toUpperCase() : char;
    if (activeIndexMap.has(candidate)) {
        return activeIndexMap.get(candidate);
    }

    const fallback = activeProfile.normalizeUpper
        ? activeProfile.padChar.toUpperCase()
        : activeProfile.padChar;

    if (activeIndexMap.has(fallback)) {
        return activeIndexMap.get(fallback);
    }

    return 0;
}

function numToChar(value) {
    if (activeProfile.mode === "ascii-range") {
        return String.fromCharCode(mod(value, MOD) + activeProfile.base);
    }

    return activeAlphabetChars[mod(value, MOD)] || activeProfile.padChar;
}

function matrixVectorMultiply(matrix, vector) {
    const result = Array(currentSize).fill(0);

    for (let row = 0; row < currentSize; row++) {
        let sum = 0;

        for (let col = 0; col < currentSize; col++) {
            sum += matrix[row][col] * vector[col];
        }

        result[row] = mod(sum, MOD);
    }

    return result;
}

function escapeHtml(value) {
    return value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function renderMatrix(matrix) {
    const rows = Array.isArray(matrix[0]) ? matrix : matrix.map((item) => [item]);
    const cols = rows[0].length;

    let html = `<div class="render-matrix" style="--cols: ${cols};">`;

    for (let row = 0; row < rows.length; row++) {
        for (let col = 0; col < cols; col++) {
            html += `<div class="render-cell">${rows[row][col]}</div>`;
        }
    }

    html += "</div>";
    return html;
}

function processText() {
    if (!checkKey()) {
        playSound("error");
        return;
    }

    const inputEl = document.getElementById("input-text");
    const rawInput = inputEl.value;

    if (!rawInput) {
        playSound("error");
        return;
    }

    let text = normalizeInputText(rawInput);
    const padChar = activeProfile.padChar;

    while (text.length % currentSize !== 0) {
        text += padChar;
    }

    const keyMatrix = getMatrix();
    let processMatrix = keyMatrix;
    const inverseForKey = inverseMatrix(keyMatrix);

    if (!inverseForKey) {
        playSound("error");
        alert("La matriz llave no es invertible para el modulo actual.");
        return;
    }

    if (currentMode === "decrypt") {
        processMatrix = inverseForKey;
        lastInverseForPdf = null;
        lastPdfMeta = null;
    } else {
        lastInverseForPdf = inverseForKey;
        lastPdfMeta = {
            mode: currentMode,
            matrixSize: currentSize,
            mod: MOD,
            profile: activeProfile.name,
        };
    }

    let output = "";
    const blockSamples = [];
    const totalBlocks = text.length / currentSize;

    for (let offset = 0; offset < text.length; offset += currentSize) {
        const block = text.slice(offset, offset + currentSize).split("");
        const vector = block.map((char) => charToNum(char));
        const resultVector = matrixVectorMultiply(processMatrix, vector);
        const outBlock = resultVector.map((value) => numToChar(value));

        output += outBlock.join("");

        if (blockSamples.length < 6) {
            blockSamples.push({
                inputBlock: block.join(""),
                vector,
                resultVector,
                outputBlock: outBlock.join(""),
            });
        }
    }

    document.getElementById("output-text").value = output;
    renderVisualization(processMatrix, blockSamples, totalBlocks);
    playSound("process");
}

function renderVisualization(processMatrix, samples, totalBlocks) {
    const panel = document.getElementById("viz-panel");
    const container = document.getElementById("viz-content");

    panel.classList.remove("hidden");

    const matrixLabel = currentMode === "encrypt" ? "Matriz K" : "Matriz inversa K^-1";

    let html = `
        <article class="viz-step">
            <h3>${matrixLabel} (mod ${MOD})</h3>
            ${renderMatrix(processMatrix)}
            <p>Bloques procesados: ${totalBlocks}</p>
        </article>
    `;

    samples.forEach((sample, idx) => {
        html += `
            <article class="viz-step">
                <h3>Bloque ${idx + 1}: "${escapeHtml(sample.inputBlock)}"</h3>
                ${renderMatrix(sample.vector)}
                <p>Resultado numerico</p>
                ${renderMatrix(sample.resultVector)}
                <p>Salida: "${escapeHtml(sample.outputBlock)}"</p>
            </article>
        `;
    });

    if (totalBlocks > samples.length) {
        html += `
            <article class="viz-step">
                <p>Se muestran ${samples.length} bloques de ${totalBlocks} para mantener la interfaz ligera.</p>
            </article>
        `;
    }

    container.innerHTML = html;
}

function transferText() {
    const output = document.getElementById("output-text").value;
    if (!output) {
        return;
    }

    playSound("click");
    document.getElementById("input-text").value = output;
    document.getElementById("output-text").value = "";
    syncPaperView();

    if (currentMode === "encrypt") {
        setMode("decrypt");
        return;
    }

    setMode("encrypt");
}

async function copyInputToClipboard() {
    const inputEl = document.getElementById("input-text");
    if (!inputEl.value) {
        return;
    }

    playSound("click");

    try {
        await navigator.clipboard.writeText(inputEl.value);
        return;
    } catch (_) {
        inputEl.select();
        document.execCommand("copy");
    }
}

async function pasteFromClipboard() {
    const inputEl = document.getElementById("input-text");

    try {
        const clipboardText = await navigator.clipboard.readText();
        if (!clipboardText) {
            return;
        }

        inputEl.value = clipboardText;
        playSound("type");
        syncPaperView();
    } catch (_) {
        alert("No se pudo leer el portapapeles en este navegador.");
    }
}

async function copyToClipboard() {
    const outputEl = document.getElementById("output-text");
    if (!outputEl.value) {
        return;
    }

    playSound("click");

    try {
        await navigator.clipboard.writeText(outputEl.value);
        return;
    } catch (_) {
        outputEl.select();
        document.execCommand("copy");
    }
}

function clearInput() {
    playSound("click");
    document.getElementById("input-text").value = "";
    document.getElementById("output-text").value = "";
    document.getElementById("viz-panel").classList.add("hidden");
    syncPaperView();
}

function keyToMachineId(key) {
    if (key === " ") {
        return "Space";
    }

    if (key === "Backspace") {
        return "Backspace";
    }

    if (key === "Enter") {
        return "Enter";
    }

    return key.toLowerCase();
}

function machineLabelForKey(key) {
    if (key === " ") {
        return "ESPACIO";
    }

    if (key === "Backspace") {
        return "BORRAR";
    }

    if (key === "Enter") {
        return "ENTER";
    }

    return key.length === 1 ? key.toUpperCase() : key;
}

function buildMachineKeyboard() {
    const keyboard = document.getElementById("machine-keyboard");
    if (!keyboard) {
        return;
    }

    keyboard.innerHTML = "";
    machineKeyMap = new Map();

    MACHINE_LAYOUT.forEach((row) => {
        const rowEl = document.createElement("div");
        rowEl.className = "machine-row";

        row.forEach((key) => {
            const id = keyToMachineId(key);
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "machine-key";
            btn.dataset.machineKey = id;
            btn.textContent = machineLabelForKey(key);

            if (key === " ") {
                btn.classList.add("space");
            }
            if (key === "Enter") {
                btn.classList.add("enter");
            }
            if (key === "Backspace") {
                btn.classList.add("backspace");
            }

            btn.addEventListener("mousedown", () => {
                btn.classList.add("pressed");
                handleMachineInputKey(key);
            });

            btn.addEventListener("mouseup", () => {
                btn.classList.remove("pressed");
            });

            btn.addEventListener("mouseleave", () => {
                btn.classList.remove("pressed");
            });

            machineKeyMap.set(id, btn);
            rowEl.appendChild(btn);
        });

        keyboard.appendChild(rowEl);
    });
}

function pressMachineKeyVisual(eventKey) {
    const id = keyToMachineId(eventKey);
    const btn = machineKeyMap.get(id);
    if (!btn) {
        return;
    }

    btn.classList.add("pressed");
}

function releaseMachineKeyVisual(eventKey) {
    const id = keyToMachineId(eventKey);
    const btn = machineKeyMap.get(id);
    if (!btn) {
        return;
    }

    btn.classList.remove("pressed");
}

function handleMachineInputKey(key) {
    if (!machineModeEnabled) {
        return;
    }

    const inputEl = document.getElementById("input-text");
    const start = inputEl.selectionStart ?? inputEl.value.length;
    const end = inputEl.selectionEnd ?? inputEl.value.length;

    if (key === "Backspace") {
        if (start === end && start > 0) {
            inputEl.value = inputEl.value.slice(0, start - 1) + inputEl.value.slice(end);
            inputEl.selectionStart = start - 1;
            inputEl.selectionEnd = start - 1;
        } else if (start !== end) {
            inputEl.value = inputEl.value.slice(0, start) + inputEl.value.slice(end);
            inputEl.selectionStart = start;
            inputEl.selectionEnd = start;
        }

        playSound("type");
        syncPaperView();
        return;
    }

    const insertValue = key === "Enter" ? "\n" : key;
    inputEl.value =
        inputEl.value.slice(0, start) +
        insertValue +
        inputEl.value.slice(end);

    const nextPos = start + insertValue.length;
    inputEl.selectionStart = nextPos;
    inputEl.selectionEnd = nextPos;

    if (key === "Enter") {
        playSound("process");
    } else {
        playSound("type");
    }

    syncPaperView();
}

function syncPaperView() {
    const paperText = document.getElementById("paper-text");
    if (!paperText) {
        return;
    }

    const inputText = document.getElementById("input-text").value;
    paperText.textContent = inputText;
}

function updatePageCounter() {
    const counter = document.getElementById("page-counter");
    if (!counter) {
        return;
    }

    counter.innerText = `Hojas guardadas: ${savedPages.length}`;
}

function toggleMachinePanel() {
    const panel = document.getElementById("machine-panel");
    const btn = document.getElementById("machine-toggle");

    machineModeEnabled = !machineModeEnabled;

    panel.classList.toggle("hidden", !machineModeEnabled);
    btn.innerText = machineModeEnabled ? "Modo maquina: ON" : "Modo maquina: OFF";

    if (machineModeEnabled) {
        syncPaperView();
        document.getElementById("input-text").focus();
    }

    playSound("click");
}

function newPage() {
    const inputEl = document.getElementById("input-text");
    const outputEl = document.getElementById("output-text");
    const paper = document.getElementById("paper-sheet");
    const content = inputEl.value;

    if (content.trim()) {
        savedPages.push(content);
        updatePageCounter();
    }

    inputEl.value = "";
    outputEl.value = "";

    if (paper) {
        paper.classList.add("ejecting");
        window.setTimeout(() => {
            syncPaperView();
            paper.classList.remove("ejecting");
        }, 560);
    } else {
        syncPaperView();
    }

    playSound("eject");
}

function matrixToTextBlock(matrix) {
    if (!Array.isArray(matrix) || matrix.length === 0) {
        return "";
    }

    return matrix.map((row) => `[ ${row.join(" ")} ]`).join("\n");
}

function loadExternalScript(src) {
    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.async = true;
        script.onload = () => resolve(true);
        script.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
        document.head.appendChild(script);
    });
}

async function ensureHtml2PdfLoaded() {
    if (typeof window.html2pdf !== "undefined") {
        return true;
    }

    const sources = [
        "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js",
        "https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js",
        "https://unpkg.com/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js"
    ];

    for (let i = 0; i < sources.length; i++) {
        try {
            await loadExternalScript(sources[i]);
            if (typeof window.html2pdf !== "undefined") {
                return true;
            }
        } catch (_) {
            // Probar siguiente CDN
        }
    }

    return false;
}

function fallbackPrintPdf(container) {
    const win = window.open("", "_blank", "width=960,height=720");
    if (!win) {
        alert("No se pudo abrir ventana de impresion.");
        return;
    }

    win.document.write("<html><head><title>archcrypter_fusion</title></head><body></body></html>");
    win.document.body.style.fontFamily = "'JetBrains Mono', monospace";
    win.document.body.appendChild(container.cloneNode(true));
    win.document.close();
    win.focus();
    win.print();
}

async function exportPdf() {
    const currentInput = document.getElementById("input-text").value;
    const currentOutput = document.getElementById("output-text").value;
    const pages = [...savedPages];

    if (currentInput.trim()) {
        pages.push(currentInput);
    }

    if (pages.length === 0 && !currentOutput.trim()) {
        alert("No hay contenido para exportar.");
        return;
    }

    const container = document.createElement("div");
    container.style.fontFamily = "'JetBrains Mono', monospace";
    container.style.color = "#111";

    pages.forEach((pageText, index) => {
        const page = document.createElement("div");
        page.style.padding = "28px";
        page.style.whiteSpace = "pre-wrap";
        page.style.wordBreak = "break-word";

        if (
            index < pages.length - 1 ||
            currentOutput.trim() ||
            (lastInverseForPdf && lastPdfMeta)
        ) {
            page.style.pageBreakAfter = "always";
        }

        page.innerText = pageText;
        container.appendChild(page);
    });

    if (currentOutput.trim()) {
        const outPage = document.createElement("div");
        outPage.style.padding = "28px";
        outPage.style.whiteSpace = "pre-wrap";
        outPage.style.wordBreak = "break-word";
        outPage.style.pageBreakAfter = lastInverseForPdf && lastPdfMeta ? "always" : "auto";

        outPage.innerText = `Resultado del modulo criptografico\n\n${currentOutput}`;
        container.appendChild(outPage);
    }

    if (lastInverseForPdf && lastPdfMeta) {
        const keyPage = document.createElement("div");
        keyPage.style.padding = "28px";
        keyPage.style.border = "2px dashed #000";
        keyPage.style.background = "#fafafa";
        keyPage.style.whiteSpace = "pre-wrap";
        keyPage.innerText =
            "ANEXO DE DESCIFRADO\n\n" +
            `Perfil: ${lastPdfMeta.profile}\n` +
            `Tamano matriz: ${lastPdfMeta.matrixSize}x${lastPdfMeta.matrixSize}\n` +
            `Modulo: ${lastPdfMeta.mod}\n\n` +
            "Matriz inversa K^-1:\n" +
            `${matrixToTextBlock(lastInverseForPdf)}\n\n` +
            "Conserva esta pagina para poder descifrar el mensaje.";

        container.appendChild(keyPage);
    }

    const available = await ensureHtml2PdfLoaded();
    if (!available) {
        alert("No se pudo cargar html2pdf. Se abrira la impresion del navegador como respaldo.");
        fallbackPrintPdf(container);
        return;
    }

    window.html2pdf()
        .set({
            margin: 10,
            filename: "archcrypter_fusion.pdf",
            html2canvas: { scale: 2 },
            jsPDF: { unit: "mm", format: "letter", orientation: "portrait" },
        })
        .from(container)
        .save();
}

function formatReferenceChar(char) {
    if (char === " ") {
        return "(espacio)";
    }

    const code = char.charCodeAt(0);

    if (code < 32 || code === 127) {
        return `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
    }

    return escapeHtml(char);
}

function populateReferenceTable() {
    const tbody = document.getElementById("reference-tbody");
    let html = "";

    for (let i = 0; i < MOD; i++) {
        const char = numToChar(i);
        html += `<tr><td>${formatReferenceChar(char)}</td><td>${i}</td></tr>`;
    }

    tbody.innerHTML = html;

    const hint = document.getElementById("dictionary-hint");
    hint.innerText = `${activeProfile.description} -> ${MOD} simbolos`;
}

function sanitizeProfile(profile) {
    if (!profile || typeof profile !== "object") {
        throw new Error("Perfil invalido.");
    }

    if (profile.mode === "ascii-range") {
        const base = Number.parseInt(profile.base, 10);
        const size = Number.parseInt(profile.size, 10);

        if (!Number.isInteger(base) || !Number.isInteger(size) || size < 2 || size > 512) {
            throw new Error("ascii-range requiere base y size validos.");
        }

        const requestedPad = typeof profile.padChar === "string" && profile.padChar.length > 0
            ? profile.padChar[0]
            : " ";

        const requestedCode = requestedPad.charCodeAt(0);
        const minCode = base;
        const maxCode = base + size - 1;
        const fallbackPad = (requestedCode >= minCode && requestedCode <= maxCode)
            ? requestedPad
            : String.fromCharCode(base);

        return {
            id: profile.id || "custom-json",
            name: profile.name || "Personalizado JSON",
            description: profile.description || "Rango ASCII personalizado",
            mode: "ascii-range",
            base,
            size,
            padChar: fallbackPad,
            normalizeUpper: Boolean(profile.normalizeUpper),
        };
    }

    if (profile.mode === "custom") {
        if (typeof profile.alphabet !== "string" || profile.alphabet.length < 2) {
            throw new Error("custom requiere un alfabeto con al menos 2 simbolos.");
        }

        const chars = Array.from(profile.alphabet);
        const seen = new Set();

        for (let i = 0; i < chars.length; i++) {
            if (seen.has(chars[i])) {
                throw new Error("El alfabeto tiene caracteres repetidos.");
            }

            seen.add(chars[i]);
        }

        const requestedPad = typeof profile.padChar === "string" && profile.padChar.length > 0
            ? profile.padChar[0]
            : " ";

        const padChar = seen.has(requestedPad)
            ? requestedPad
            : seen.has(" ")
                ? " "
                : chars[0];

        return {
            id: profile.id || "custom-json",
            name: profile.name || "Personalizado JSON",
            description: profile.description || "Alfabeto personalizado",
            mode: "custom",
            alphabet: chars.join(""),
            padChar,
            normalizeUpper: Boolean(profile.normalizeUpper),
        };
    }

    throw new Error("mode debe ser 'custom' o 'ascii-range'.");
}

function buildActiveMaps() {
    activeAlphabetChars = [];
    activeIndexMap = new Map();

    if (activeProfile.mode === "ascii-range") {
        for (let i = 0; i < activeProfile.size; i++) {
            const char = String.fromCharCode(activeProfile.base + i);
            activeAlphabetChars.push(char);
            activeIndexMap.set(char, i);
        }
        return;
    }

    activeAlphabetChars = Array.from(activeProfile.alphabet);

    for (let i = 0; i < activeAlphabetChars.length; i++) {
        activeIndexMap.set(activeAlphabetChars[i], i);
    }
}

function applyProfile(profile, regenerateKey = true) {
    activeProfile = sanitizeProfile(profile);

    if (activeProfile.mode === "ascii-range") {
        MOD = activeProfile.size;
    } else {
        MOD = activeProfile.alphabet.length;
    }

    buildActiveMaps();

    document.getElementById("alphabet-meta").innerText =
        `Perfil: ${activeProfile.name} | Mod ${MOD}`;

    buildMatrixInput(regenerateKey);
    populateReferenceTable();
}

function changeAlphabet() {
    const select = document.getElementById("alphabet-select");
    const selectedId = select.value;

    if (selectedId === "custom-json") {
        applyProfile(customProfile, true);
        return;
    }

    const profile = PROFILE_PRESETS[selectedId] || PROFILE_PRESETS.ascii97;
    applyProfile(profile, true);
}

function openSettings() {
    const modal = document.getElementById("settings-modal");
    modal.classList.remove("hidden");

    document.getElementById("json-settings").value = JSON.stringify(customProfile, null, 2);
}

function closeSettings() {
    document.getElementById("settings-modal").classList.add("hidden");
}

function saveSettings() {
    try {
        const raw = document.getElementById("json-settings").value;
        const parsed = JSON.parse(raw);

        const sanitized = sanitizeProfile({
            ...parsed,
            id: "custom-json",
            name: parsed.name || "Personalizado JSON",
        });

        customProfile = sanitized;
        document.getElementById("alphabet-select").value = "custom-json";
        applyProfile(customProfile, true);
        closeSettings();
    } catch (error) {
        alert(`JSON invalido: ${error.message}`);
    }
}

function isTypingTarget(target) {
    if (!target) {
        return false;
    }

    const tagName = target.tagName;
    return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
}

function isMachineSupportedKey(key) {
    if (key === "Backspace" || key === "Enter" || key === " ") {
        return true;
    }

    return key.length === 1;
}

function handleGlobalMachineKeyDown(event) {
    if (!machineModeEnabled) {
        return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
    }

    if (!isMachineSupportedKey(event.key)) {
        return;
    }

    if (isTypingTarget(event.target)) {
        pressMachineKeyVisual(event.key);
        return;
    }

    event.preventDefault();
    pressMachineKeyVisual(event.key);
    handleMachineInputKey(event.key);
}

function handleGlobalMachineKeyUp(event) {
    if (!machineModeEnabled) {
        return;
    }

    if (!isMachineSupportedKey(event.key)) {
        return;
    }

    releaseMachineKeyVisual(event.key);
}

function init() {
    const inputText = document.getElementById("input-text");
    inputText.addEventListener("input", () => {
        playSound("type");
        syncPaperView();
    });

    inputText.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            playSound("process");
        }
    });

    const modal = document.getElementById("settings-modal");
    modal.addEventListener("click", (event) => {
        if (event.target === modal) {
            closeSettings();
        }
    });

    buildMachineKeyboard();
    window.addEventListener("keydown", handleGlobalMachineKeyDown);
    window.addEventListener("keyup", handleGlobalMachineKeyUp);

    document.getElementById("alphabet-select").value = "ascii97";
    applyProfile(PROFILE_PRESETS.ascii97, true);
    setMode("encrypt");
    updatePageCounter();
    syncPaperView();
}

document.addEventListener("DOMContentLoaded", init);
