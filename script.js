document.addEventListener("DOMContentLoaded", () => {
    initWindowManager();
    initBrowser();
    initKnobs();
    initAudioEngine();
});

let highestZIndex = 100;

// --- 1. ОКОННЫЙ МЕНЕДЖЕР ---
function initWindowManager() {
    const windows = document.querySelectorAll('.fl-window');
    const toggles = document.querySelectorAll('.win-toggle');

    toggles.forEach(toggle => {
        toggle.addEventListener('click', () => {
            const targetId = toggle.getAttribute('data-target');
            const targetWindow = document.getElementById(targetId);
            if (!targetWindow) return;

            if (targetId === 'window-browser') {
                targetWindow.classList.toggle('active');
                toggle.classList.toggle('active');
                return;
            }

            if (targetWindow.style.display === 'none' || targetWindow.classList.contains('hidden')) {
                targetWindow.style.display = 'flex';
                targetWindow.classList.remove('hidden');
                toggle.classList.add('active');
                bringToFront(targetWindow);
            } else {
                targetWindow.style.display = 'none';
                targetWindow.classList.add('hidden');
                toggle.classList.remove('active');
            }
        });
    });

    windows.forEach(win => {
        const titlebar = win.querySelector('.window-titlebar');
        const closeBtn = win.querySelector('.close-btn');
        
        win.addEventListener('mousedown', () => bringToFront(win));

        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                win.style.display = 'none';
                win.classList.add('hidden');
                const toggle = document.querySelector(`.win-toggle[data-target="${win.id}"]`);
                if (toggle) toggle.classList.remove('active');
            });
        }

        let isDragging = false, startX, startY, initialLeft, initialTop;

        titlebar.addEventListener('mousedown', (e) => {
            if(e.target === closeBtn) return;
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            const style = window.getComputedStyle(win);
            initialLeft = parseInt(style.left, 10) || 0;
            initialTop = parseInt(style.top, 10) || 0;
            document.body.style.cursor = 'default';
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            win.style.left = `${initialLeft + (e.clientX - startX)}px`;
            win.style.top = `${initialTop + (e.clientY - startY)}px`;
        });

        document.addEventListener('mouseup', () => {
            isDragging = false;
        });
    });
}

function bringToFront(winEl) {
    highestZIndex++;
    winEl.style.zIndex = highestZIndex;
}

// --- 2. ИНТЕРФЕЙС БРАУЗЕРА ---
function initBrowser() {
    const folders = document.querySelectorAll('.folder');
    folders.forEach(folder => {
        folder.addEventListener('click', function(e) {
            e.stopPropagation();
            this.classList.toggle('open');
        });
    });
}

// --- 3. ЛОГИКА РУЧЕК (KNOBS) ---
function initKnobs() {
    const knobs = document.querySelectorAll('.knob-dummy');
    knobs.forEach(knob => {
        let isDragging = false;
        let startY = 0;
        let currentAngle = 0; // От -135 до +135

        knob.addEventListener('mousedown', (e) => {
            isDragging = true;
            startY = e.clientY;
            document.body.style.cursor = 'ns-resize';
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            const deltaY = startY - e.clientY;
            startY = e.clientY;
            
            currentAngle += deltaY * 2; 
            if (currentAngle < -135) currentAngle = -135;
            if (currentAngle > 135) currentAngle = 135;

            knob.style.transform = `rotate(${currentAngle}deg)`;
        });

        document.addEventListener('mouseup', () => {
            isDragging = false;
            document.body.style.cursor = 'default';
        });
    });
}

// --- 4. ЗВУКОВОЙ ДВИЖОК ---
let audioCtx;
let isPlaying = false;
let current16thNote;
let nextNoteTime;
let lookahead = 25.0; 
let scheduleAheadTime = 0.1; 
let timerID;
let bpm = 130;

function initAudioEngine() {
    const steps = document.querySelectorAll('.step');
    steps.forEach(step => {
        step.addEventListener('mousedown', function() {
            this.classList.toggle('active');
        });
    });

    const mutes = document.querySelectorAll('.chan-mute');
    mutes.forEach(mute => {
        mute.addEventListener('mousedown', function() {
            this.classList.toggle('active');
            this.style.background = !this.classList.contains('active') ? '#1a1d21' : '';
            this.style.boxShadow = !this.classList.contains('active') ? 'none' : '';
        });
    });

    const btnPlay = document.getElementById('btn-play');
    const btnStop = document.getElementById('btn-stop');

    btnPlay.addEventListener('click', () => {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        
        if (!isPlaying) {
            isPlaying = true;
            current16thNote = 0;
            nextNoteTime = audioCtx.currentTime + 0.05;
            btnPlay.style.background = '#454d56'; 
            scheduler();
        }
    });

    btnStop.addEventListener('click', () => {
        isPlaying = false;
        window.clearTimeout(timerID);
        btnPlay.style.background = '';
        current16thNote = 0;
        document.querySelectorAll('.step.playing').forEach(el => el.classList.remove('playing'));
    });
}

function nextNote() {
    const secondsPerBeat = 60.0 / bpm;
    nextNoteTime += 0.25 * secondsPerBeat;
    current16thNote++;
    if (current16thNote === 16) {
        current16thNote = 0;
    }
}

function scheduleNote(beatNumber, time) {
    requestAnimationFrame(() => {
        document.querySelectorAll('.step.playing').forEach(el => el.classList.remove('playing'));
        const rows = document.querySelectorAll('.channel-row');
        rows.forEach(row => {
            const stepsInRow = row.querySelectorAll('.step');
            if(stepsInRow[beatNumber]) {
                stepsInRow[beatNumber].classList.add('playing');
            }
        });
    });

    const rows = document.querySelectorAll('.channel-row');
    if (isStepActive(rows[0], beatNumber) && isChannelUnmuted(rows[0])) playKick(time);
    if (isStepActive(rows[1], beatNumber) && isChannelUnmuted(rows[1])) playClap(time);
    if (isStepActive(rows[2], beatNumber) && isChannelUnmuted(rows[2])) playHiHat(time);
}

function scheduler() {
    while (nextNoteTime < audioCtx.currentTime + scheduleAheadTime) {
        scheduleNote(current16thNote, nextNoteTime);
        nextNote();
    }
    timerID = window.setTimeout(scheduler, lookahead);
}

function isStepActive(row, stepIndex) {
    if(!row) return false;
    const step = row.querySelectorAll('.step')[stepIndex];
    return step && step.classList.contains('active');
}

function isChannelUnmuted(row) {
    if(!row) return false;
    const muteBtn = row.querySelector('.chan-mute');
    return muteBtn && muteBtn.classList.contains('active');
}

function playKick(time) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.5);
    gain.gain.setValueAtTime(1, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);
    osc.start(time);
    osc.stop(time + 0.5);
}

function playClap(time) {
    const bufferSize = audioCtx.sampleRate * 0.2; 
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    const gain = audioCtx.createGain();
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    gain.gain.setValueAtTime(1, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
    noise.start(time);
}

function playHiHat(time) {
    const bufferSize = audioCtx.sampleRate * 0.1;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    const gain = audioCtx.createGain();
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.05);
    noise.start(time);
}
