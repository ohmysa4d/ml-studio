document.addEventListener("DOMContentLoaded", () => {
    initWindowManager();
    initBrowser();
    initUIControls();
    initAudioEngine();
    initPianoRoll();
});

let highestZIndex = 100;

// --- 1. ОКОННЫЙ МЕНЕДЖЕР И FULLSCREEN ---
function initWindowManager() {
    // Fullscreen кнопка
    const fsBtn = document.getElementById('btn-fullscreen');
    fsBtn.addEventListener('click', () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => {
                console.log(`Error attempting to enable fullscreen: ${err.message}`);
            });
            fsBtn.style.color = "#90cc66";
        } else {
            document.exitFullscreen();
            fsBtn.style.color = "";
        }
    });

    // Окна
    const windows = document.querySelectorAll('.fl-window');
    const toggles = document.querySelectorAll('.win-toggle:not(#btn-fullscreen)');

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
        });
        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            win.style.left = `${initialLeft + (e.clientX - startX)}px`;
            win.style.top = `${initialTop + (e.clientY - startY)}px`;
        });
        document.addEventListener('mouseup', () => isDragging = false);
    });
}
function bringToFront(winEl) { highestZIndex++; winEl.style.zIndex = highestZIndex; }

// --- 2. ИНТЕРФЕЙС И ЭЛЕМЕНТЫ УПРАВЛЕНИЯ ---
function initBrowser() {
    const folders = document.querySelectorAll('.folder');
    folders.forEach(folder => {
        folder.addEventListener('click', function(e) {
            e.stopPropagation();
            this.classList.toggle('open');
        });
    });
}

function initUIControls() {
    // Выпадающие меню (Dropdowns)
    const menuItems = document.querySelectorAll('.menu-item');
    menuItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            // Закрываем другие
            menuItems.forEach(i => { if(i !== item) i.classList.remove('active'); });
            item.classList.toggle('active');
        });
    });
    document.addEventListener('click', () => {
        menuItems.forEach(i => i.classList.remove('active'));
    });

    // Управление темпом (BPM Drag)
    const tempoDisplay = document.getElementById('tempo-drag');
    const bpmValSpan = document.getElementById('bpm-val');
    let isDraggingBpm = false, startY = 0;

    tempoDisplay.addEventListener('mousedown', (e) => {
        isDraggingBpm = true; startY = e.clientY; document.body.style.cursor = 'ns-resize';
    });
    document.addEventListener('mousemove', (e) => {
        if (!isDraggingBpm) return;
        const delta = startY - e.clientY;
        startY = e.clientY;
        if(delta !== 0) {
            bpm += delta > 0 ? 1 : -1;
            if(bpm < 40) bpm = 40; if(bpm > 300) bpm = 300;
            bpmValSpan.innerText = bpm;
        }
    });
    document.addEventListener('mouseup', () => {
        isDraggingBpm = false; document.body.style.cursor = 'default';
    });

    // Ручки громкости и панорамы (Volume/Pan Knobs)
    const knobs = document.querySelectorAll('.knob-dummy');
    knobs.forEach(knob => {
        // Устанавливаем начальный поворот (Vol = 80%, Pan = 0)
        let type = knob.getAttribute('data-type');
        let initialAngle = type === 'vol' ? (0.8 * 270) - 135 : 0;
        knob.style.transform = `rotate(${initialAngle}deg)`;

        let isDraggingKnob = false;
        let startY = 0;
        let currentAngle = initialAngle;

        knob.addEventListener('mousedown', (e) => {
            isDraggingKnob = true; startY = e.clientY; document.body.style.cursor = 'ns-resize';
        });

        document.addEventListener('mousemove', (e) => {
            if (!isDraggingKnob) return;
            currentAngle += (startY - e.clientY) * 2; 
            startY = e.clientY;
            if (currentAngle < -135) currentAngle = -135;
            if (currentAngle > 135) currentAngle = 135;
            
            knob.style.transform = `rotate(${currentAngle}deg)`;
            
            // Математика преобразования угла в значения для Audio Engine
            if (type === 'vol') {
                let volVal = (currentAngle + 135) / 270; // 0.0 to 1.0
                knob.setAttribute('data-val', volVal);
            } else if (type === 'pan') {
                let panVal = currentAngle / 135; // -1.0 to 1.0
                knob.setAttribute('data-val', panVal);
            }
        });

        document.addEventListener('mouseup', () => {
            isDraggingKnob = false; document.body.style.cursor = 'default';
        });
    });
}

// --- 3. PIANO ROLL (ИНТЕРФЕЙС И РИСОВАНИЕ НОТ) ---
function initPianoRoll() {
    const grid = document.getElementById('pr-grid');
    if(!grid) return;
    
    // Рисование нот кликом по сетке
    grid.addEventListener('mousedown', (e) => {
        if(e.target !== grid) return; // Если кликнули по самой ноте, не создаем новую
        
        const rect = grid.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // Привязка к сетке (Snap to grid): ширина шага 20px, высота ноты 16px
        const snappedX = Math.floor(x / 20) * 20;
        const snappedY = Math.floor(y / 16) * 16;
        
        const note = document.createElement('div');
        note.className = 'pr-note';
        note.style.left = `${snappedX}px`;
        note.style.top = `${snappedY}px`;
        note.style.width = '40px'; // Длина по умолчанию
        
        // Удаление ноты правым кликом
        note.addEventListener('contextmenu', (evt) => {
            evt.preventDefault();
            note.remove();
        });
        
        grid.appendChild(note);
    });
    
    // Блокируем контекстное меню браузера в сетке, чтобы удобно удалять ноты
    grid.addEventListener('contextmenu', e => e.preventDefault());
}

// --- 4. ЗВУКОВОЙ ДВИЖОК И РОУТИНГ ---
let audioCtx;
let isPlaying = false;
let current16thNote;
let nextNoteTime;
let lookahead = 25.0; 
let scheduleAheadTime = 0.1; 
let timerID;
let bpm = 130; // Связано с UI

function initAudioEngine() {
    const steps = document.querySelectorAll('.step');
    steps.forEach(step => {
        step.addEventListener('mousedown', function() { this.classList.toggle('active'); });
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
            isPlaying = true; current16thNote = 0; nextNoteTime = audioCtx.currentTime + 0.05;
            btnPlay.style.background = '#454d56'; 
            scheduler();
        }
    });

    btnStop.addEventListener('click', () => {
        isPlaying = false; window.clearTimeout(timerID); btnPlay.style.background = ''; current16thNote = 0;
        document.querySelectorAll('.step.playing').forEach(el => el.classList.remove('playing'));
    });
}

function nextNote() {
    const secondsPerBeat = 60.0 / bpm; // Используем глобальный BPM
    nextNoteTime += 0.25 * secondsPerBeat;
    current16thNote++;
    if (current16thNote === 16) current16thNote = 0;
}

function scheduleNote(beatNumber, time) {
    requestAnimationFrame(() => {
        document.querySelectorAll('.step.playing').forEach(el => el.classList.remove('playing'));
        const rows = document.querySelectorAll('.channel-row');
        rows.forEach(row => {
            const steps = row.querySelectorAll('.step');
            if(steps[beatNumber]) steps[beatNumber].classList.add('playing');
        });
    });

    const rows = document.querySelectorAll('.channel-row');
    if (isStepActive(rows[0], beatNumber) && isChannelUnmuted(rows[0])) playKick(time, getChannelSettings(rows[0]));
    if (isStepActive(rows[1], beatNumber) && isChannelUnmuted(rows[1])) playClap(time, getChannelSettings(rows[1]));
    if (isStepActive(rows[2], beatNumber) && isChannelUnmuted(rows[2])) playHiHat(time, getChannelSettings(rows[2]));
}

function scheduler() {
    while (nextNoteTime < audioCtx.currentTime + scheduleAheadTime) {
        scheduleNote(current16thNote, nextNoteTime);
        nextNote();
    }
    timerID = window.setTimeout(scheduler, lookahead);
}

// --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ И РОУТИНГ ---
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
function getChannelSettings(row) {
    // Читаем значения громкости и панорамы прямо из UI ручек
    let vol = parseFloat(row.querySelector('.chan-vol').getAttribute('data-val'));
    let pan = parseFloat(row.querySelector('.chan-pan').getAttribute('data-val'));
    return { vol, pan };
}

// --- СИНТЕЗАТОРЫ (С ПОДДЕРЖКОЙ ГРОМКОСТИ И ПАНОРАМЫ) ---
function playKick(time, settings) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const panner = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : audioCtx.createPanner();
    
    if(panner.pan) panner.pan.value = settings.pan;
    
    osc.connect(gain);
    gain.connect(panner);
    panner.connect(audioCtx.destination);
    
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.5);
    
    // Учитываем ручку громкости
    gain.gain.setValueAtTime(settings.vol, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);
    
    osc.start(time); osc.stop(time + 0.5);
}

function playClap(time, settings) {
    const bufferSize = audioCtx.sampleRate * 0.2; 
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 1200;
    
    const gain = audioCtx.createGain();
    const panner = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : audioCtx.createPanner();
    if(panner.pan) panner.pan.value = settings.pan;

    noise.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(audioCtx.destination);
    
    gain.gain.setValueAtTime(settings.vol, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
    noise.start(time);
}

function playHiHat(time, settings) {
    const bufferSize = audioCtx.sampleRate * 0.1;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'highpass'; filter.frequency.value = 7000;
    
    const gain = audioCtx.createGain();
    const panner = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : audioCtx.createPanner();
    if(panner.pan) panner.pan.value = settings.pan;

    noise.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(audioCtx.destination);
    
    gain.gain.setValueAtTime(settings.vol * 0.5, time); // Хэт тише по умолчанию
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.05);
    noise.start(time);
}
