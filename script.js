// PWA Service Worker Registration
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(err => console.error('Service Worker registration failed', err));
    });
}

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let audioUnlocked = false;

function unlockAudio() {
    if (audioUnlocked) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    gain.gain.value = 0; 
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.001);
    audioUnlocked = true;
}

function playTone(freq, type, duration, vol=0.1) {
    if(audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + duration);
}

function playCorrectSound() { playTone(523.25, 'sine', 0.1); setTimeout(() => playTone(659.25, 'sine', 0.1), 100); setTimeout(() => playTone(783.99, 'sine', 0.2), 200); }
function playWrongSound() { playTone(200, 'sawtooth', 0.2, 0.2); setTimeout(() => playTone(150, 'sawtooth', 0.3, 0.2), 150); }
function playMatchEndSound() { playCorrectSound(); setTimeout(() => playCorrectSound(), 400); }

let matchData = []; 
const TOTAL_QUESTIONS = 10;
let rounds = []; 
let currentQIndex = 0;
let isQuestionLocked = false;

let team1 = { name: '', members: '', score: 0 };
let team2 = { name: '', members: '', score: 0 };
let sharedRoom = '';
let layoutRotated = true; 

function toggleRotation() {
    layoutRotated = !layoutRotated;
    const t1Area = document.getElementById('team1-area');
    if(layoutRotated) t1Area.classList.add('rotate-180-layout');
    else t1Area.classList.remove('rotate-180-layout');
}

function skipQuestion() {
    if (isQuestionLocked) return; 
    isQuestionLocked = true;
    
    document.getElementById('lock-msg-t1').innerText = "ข้ามข้อ!";
    document.getElementById('lock-msg-t2').innerText = "ข้ามข้อ!";
    
    document.getElementById('lock-t1').classList.remove('hidden'); document.getElementById('lock-t1').classList.add('flex');
    document.getElementById('lock-t2').classList.remove('hidden'); document.getElementById('lock-t2').classList.add('flex');

    setTimeout(() => {
        currentQIndex++;
        if (currentQIndex < TOTAL_QUESTIONS) loadQuestion();
        else endGame();
    }, 1500);
}

function confirmRestart() {
    if(confirm("ต้องการ 'เริ่มเกมใหม่' ใช่หรือไม่?\n(คะแนนการแข่งในรอบนี้จะไม่ถูกบันทึก)")) {
        document.getElementById('game-screen').classList.add('hidden-section');
        document.getElementById('game-screen').classList.remove('flex');
        document.getElementById('login-screen').classList.remove('hidden-section');
        document.getElementById('gamePassword').value = '';
    }
}

function buildVisualFractionBar(num, den, colorClass) {
    let html = `<div class="flex items-center gap-2 w-full justify-center">`;
    
    html += `<div class="frac-text text-xl md:text-2xl font-black text-white w-10 md:w-12 drop-shadow-md">
                <span class="num">${num}</span><span class="den">${den}</span>
             </div>`;
             
    html += `<div class="flex-1 h-8 md:h-12 max-w-[80%] flex border-4 border-white/80 rounded-xl overflow-hidden shadow-lg bg-white/20">`;
    for(let i=0; i<den; i++) {
        let isFilled = i < num;
        let borderRight = i < den - 1 ? 'border-r-2 border-white/50' : '';
        let bg = isFilled ? colorClass : 'bg-transparent';
        html += `<div class="flex-1 ${bg} ${borderRight} transition-all"></div>`;
    }
    html += `</div></div>`;
    return html;
}

function createFractionQuestion(teamId) {
    let den1 = Math.floor(Math.random() * 8) + 3; 
    let num1 = Math.floor(Math.random() * (den1 - 1)) + 1; 
    let val1 = num1 / den1;

    let den2, num2, val2;
    
    if (Math.random() < 0.3) {
        let mult = Math.floor(Math.random() * 3) + 1;
        if (den1 * mult > 12) mult = 1; 
        den2 = den1 * mult;
        num2 = num1 * mult;
        if (mult === 1 && den1 % 2 === 0 && num1 % 2 === 0) {
            den2 = den1 / 2; num2 = num1 / 2;
        }
    } else {
        den2 = Math.floor(Math.random() * 8) + 3;
        num2 = Math.floor(Math.random() * (den2 - 1)) + 1;
    }
    
    val2 = num2 / den2;

    let correctText = "";
    if (val1 > val2) correctText = "มากกว่า";
    else if (val1 < val2) correctText = "น้อยกว่า";
    else correctText = "เท่ากับ";

    let choices = ["มากกว่า", "เท่ากับ", "น้อยกว่า"];
    let correctIdx = choices.indexOf(correctText);
    
    let color1 = teamId === 't1' ? 'bg-rose-500' : 'bg-blue-500';
    let color2 = teamId === 't1' ? 'bg-pink-500' : 'bg-cyan-500';

    let htmlImage1 = buildVisualFractionBar(num1, den1, color1);
    let htmlImage2 = buildVisualFractionBar(num2, den2, color2);

    let combinedHTML = `
        <div class="flex flex-col items-center gap-2 w-full px-2">
            ${htmlImage1}
            <div class="text-xl md:text-3xl font-black text-yellow-300 drop-shadow-md z-10 my-[-5px]">เทียบกับ</div>
            ${htmlImage2}
        </div>
    `;

    return { htmlImage: combinedHTML, choices: choices, correctIdx: correctIdx };
}

function generateQuestions() {
    let rList = [];
    for (let i = 0; i < TOTAL_QUESTIONS; i++) {
        rList.push({ t1: createFractionQuestion('t1'), t2: createFractionQuestion('t2') });
    }
    return rList;
}

function startGame() {
    unlockAudio();
    document.getElementById('login-error').classList.add('hidden');
    document.getElementById('form-error').classList.add('hidden');

    const t1n = document.getElementById('t1Name').value.trim();
    const t1m = document.getElementById('t1Members').value.trim();
    const t2n = document.getElementById('t2Name').value.trim();
    const t2m = document.getElementById('t2Members').value.trim();
    const room = document.getElementById('sharedClass').value.trim();
    const pass = document.getElementById('gamePassword').value;
    
    if (!t1n || !t1m || !t2n || !t2m || !room) { 
        document.getElementById('form-error').classList.remove('hidden');
        return; 
    }
    if (pass !== '1234') { 
        document.getElementById('login-error').classList.remove('hidden'); 
        return; 
    }

    team1 = { name: t1n, members: t1m, score: 0 };
    team2 = { name: t2n, members: t2m, score: 0 };
    sharedRoom = room;
    
    rounds = generateQuestions();
    currentQIndex = 0;

    document.getElementById('login-screen').classList.add('hidden-section');
    document.getElementById('game-screen').classList.remove('hidden-section');
    
    document.getElementById('display-t1-name').innerText = team1.name;
    document.getElementById('display-t2-name').innerText = team2.name;
    document.getElementById('score-t1').innerText = '0';
    document.getElementById('score-t2').innerText = '0';
    
    loadQuestion();
}

function loadQuestion() {
    isQuestionLocked = false;
    
    document.getElementById('lock-msg-t1').innerText = "รอข้อต่อไป!";
    document.getElementById('lock-msg-t2').innerText = "รอข้อต่อไป!";
    
    document.getElementById('lock-t1').classList.add('hidden'); document.getElementById('lock-t1').classList.remove('flex');
    document.getElementById('lock-t2').classList.add('hidden'); document.getElementById('lock-t2').classList.remove('flex');

    const currentRound = rounds[currentQIndex];
    const progress = ((currentQIndex) / TOTAL_QUESTIONS) * 100;
    document.getElementById('game-progress').style.height = `${progress}%`;
    document.getElementById('question-counter').innerText = `${currentQIndex + 1}/10`;
    
    document.getElementById('q-img-t1').innerHTML = currentRound.t1.htmlImage;
    document.getElementById('q-container-t1').classList.remove('anim-pop'); void document.getElementById('q-container-t1').offsetWidth; document.getElementById('q-container-t1').classList.add('anim-pop');
    renderChoices('choices-t1', 't1', currentRound.t1);

    document.getElementById('q-img-t2').innerHTML = currentRound.t2.htmlImage;
    document.getElementById('q-container-t2').classList.remove('anim-pop'); void document.getElementById('q-container-t2').offsetWidth; document.getElementById('q-container-t2').classList.add('anim-pop');
    renderChoices('choices-t2', 't2', currentRound.t2);
}

function renderChoices(containerId, teamId, qData) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';
    
    const colors = teamId === 't1' 
        ? ["from-red-400 to-rose-600 shadow-[0_6px_0_rgb(159,18,57)]", "from-pink-400 to-pink-600 shadow-[0_6px_0_rgb(190,24,93)]", "from-orange-400 to-red-500 shadow-[0_6px_0_rgb(194,65,12)]"]
        : ["from-blue-400 to-indigo-600 shadow-[0_6px_0_rgb(49,46,129)]", "from-cyan-400 to-blue-600 shadow-[0_6px_0_rgb(30,58,138)]", "from-sky-400 to-blue-500 shadow-[0_6px_0_rgb(29,78,216)]"];

    qData.choices.forEach((choiceText, idx) => {
        const btn = document.createElement('button');
        btn.className = `btn-3d w-full bg-gradient-to-r ${colors[idx]} text-white text-lg md:text-2xl font-black py-4 md:py-6 rounded-xl md:rounded-2xl relative z-10 shrink-0`;
        btn.innerText = choiceText;
        
        btn.onclick = (e) => {
            e.preventDefault(); 
            handleAnswer(teamId, idx, btn, qData.correctIdx);
        };
        container.appendChild(btn);
    });
}

function handleAnswer(teamId, selectedIdx, btnEl, correctIdx) {
    if (isQuestionLocked) return;
    const myLock = document.getElementById(`lock-${teamId}`);
    if(!myLock.classList.contains('hidden')) return; 

    if (selectedIdx === correctIdx) {
        isQuestionLocked = true;
        playCorrectSound();
        btnEl.classList.add('anim-pulse-glow');
        
        document.getElementById('lock-t1').classList.remove('hidden'); document.getElementById('lock-t1').classList.add('flex');
        document.getElementById('lock-t2').classList.remove('hidden'); document.getElementById('lock-t2').classList.add('flex');

        if (teamId === 't1') {
            team1.score += 100;
            document.getElementById('score-t1').innerText = team1.score;
        } else {
            team2.score += 100;
            document.getElementById('score-t2').innerText = team2.score;
        }

        setTimeout(() => {
            currentQIndex++;
            if (currentQIndex < TOTAL_QUESTIONS) loadQuestion();
            else endGame();
        }, 1500);

    } else {
        playWrongSound();
        btnEl.style.filter = "grayscale(80%) opacity(0.5)";
        
        myLock.classList.remove('hidden');
        myLock.classList.add('flex');

        const lock1 = !document.getElementById('lock-t1').classList.contains('hidden');
        const lock2 = !document.getElementById('lock-t2').classList.contains('hidden');
        
        if (lock1 && lock2) {
            isQuestionLocked = true;
            setTimeout(() => {
                currentQIndex++;
                if (currentQIndex < TOTAL_QUESTIONS) loadQuestion();
                else endGame();
            }, 1500);
        }
    }
}

function endGame() {
    playMatchEndSound();
    document.getElementById('game-screen').classList.add('hidden-section');
    document.getElementById('summary-screen').classList.remove('hidden-section');
    
    const timestamp = new Date().toLocaleString('th-TH');
    
    let t1Result = "เสมอ", t2Result = "เสมอ";
    if(team1.score > team2.score) { t1Result = "ชนะ"; t2Result = "แพ้"; }
    else if(team2.score > team1.score) { t2Result = "ชนะ"; t1Result = "แพ้"; }

    matchData.push({ id: Date.now() + 1, date: timestamp, room: sharedRoom, name: team1.name, members: team1.members, score: team1.score, result: t1Result });
    matchData.push({ id: Date.now() + 2, date: timestamp, room: sharedRoom, name: team2.name, members: team2.members, score: team2.score, result: t2Result });

    document.getElementById('summary-class').innerText = "ชั้น: " + sharedRoom;
    document.getElementById('sum-name-t1').innerText = team1.name; document.getElementById('sum-mem-t1').innerText = "เลขที่ " + team1.members; document.getElementById('sum-score-t1').innerText = team1.score;
    document.getElementById('sum-name-t2').innerText = team2.name; document.getElementById('sum-mem-t2').innerText = "เลขที่ " + team2.members; document.getElementById('sum-score-t2').innerText = team2.score;

    const cardT1 = document.getElementById('card-t1'); const cardT2 = document.getElementById('card-t2');
    const b1 = document.getElementById('badge-t1'); const b2 = document.getElementById('badge-t2');
    
    b1.classList.add('hidden'); b2.classList.add('hidden');
    cardT1.className = "bg-red-50 p-6 rounded-3xl border-4 border-red-200 relative overflow-hidden transition-all";
    cardT2.className = "bg-blue-50 p-6 rounded-3xl border-4 border-blue-200 relative overflow-hidden transition-all";

    if(team1.score > team2.score) {
        document.getElementById('winner-title').innerHTML = `ทีม <span class="text-red-500">${team1.name}</span> ชนะ!`;
        cardT1.classList.add('border-yellow-400', 'bg-yellow-50', 'transform', 'scale-105', 'shadow-xl'); b1.classList.remove('hidden');
    } else if (team2.score > team1.score) {
        document.getElementById('winner-title').innerHTML = `ทีม <span class="text-blue-500">${team2.name}</span> ชนะ!`;
        cardT2.classList.add('border-yellow-400', 'bg-yellow-50', 'transform', 'scale-105', 'shadow-xl'); b2.classList.remove('hidden');
    } else { document.getElementById('winner-title').innerHTML = `โอ้โห! เสมอกัน!`; }
}

function resetToLogin() {
    document.getElementById('gamePassword').value = '';
    document.getElementById('summary-screen').classList.add('hidden-section');
    document.getElementById('login-screen').classList.remove('hidden-section');
}

// ================= ADMIN SYSTEM ================= //
function toggleAdminLogin() { 
    const el = document.getElementById('admin-login-screen'); 
    if(el.classList.contains('hidden-section')) el.classList.remove('hidden-section'); 
    else { el.classList.add('hidden-section'); document.getElementById('admin-error-msg').classList.add('hidden'); } 
}

function loginAdmin() {
    const user = document.getElementById('admin-username').value; const pass = document.getElementById('admin-password').value;
    if (user === 'admin' && pass === '1234') { 
        document.getElementById('admin-login-screen').classList.add('hidden-section'); document.getElementById('admin-dashboard-screen').classList.remove('hidden-section'); initDashboard(); 
    } else { document.getElementById('admin-error-msg').classList.remove('hidden'); }
}

function logoutAdmin() { document.getElementById('admin-dashboard-screen').classList.add('hidden-section'); document.getElementById('admin-password').value = ''; }
function initDashboard() { renderTable(matchData); }

function renderTable(data) {
    const tbody = document.getElementById('table-body'); tbody.innerHTML = '';
    let sortedData = [...data].sort((a,b) => b.id - a.id);
    sortedData.forEach(item => {
        const tr = document.createElement('tr'); tr.className = "border-b border-slate-100 hover:bg-slate-50 transition-colors";
        let resultBadge = `<span class="bg-slate-200 text-slate-600 px-3 py-1 rounded-full text-xs font-bold">เสมอ</span>`;
        if(item.result === "ชนะ") resultBadge = `<span class="bg-green-100 text-green-600 px-3 py-1 rounded-full text-xs font-bold">ชนะ</span>`;
        if(item.result === "แพ้") resultBadge = `<span class="bg-red-100 text-red-600 px-3 py-1 rounded-full text-xs font-bold">แพ้</span>`;
        tr.innerHTML = `
            <td class="p-3 text-xs text-slate-400 font-semibold">${item.date}</td>
            <td class="p-3"><span class="bg-indigo-50 text-indigo-600 px-2 py-1 rounded-md text-xs font-bold border border-indigo-100">${item.room}</span></td>
            <td class="p-3 font-black text-slate-700 truncate max-w-[120px]">${item.name}</td>
            <td class="p-3 text-slate-500 font-semibold text-sm">${item.members}</td>
            <td class="p-3 font-black text-indigo-500 text-center text-lg">${item.score}</td>
            <td class="p-3 text-center">${resultBadge}</td>
            <td class="p-3 text-center"><button onclick="deleteRecord(${item.id})" class="text-slate-400 hover:text-red-500 bg-white p-2 rounded-lg shadow-sm border border-slate-200 transition-colors" title="ลบข้อมูลทีมนี้"><i class="fa-solid fa-trash"></i></button></td>
        `;
        tbody.appendChild(tr);
    });
}

function filterTable() { const search = document.getElementById('search-input').value.toLowerCase(); const filtered = matchData.filter(s => s.name.toLowerCase().includes(search) || s.members.includes(search)); renderTable(filtered); }
function deleteRecord(id) { if(confirm('ยืนยันการลบข้อมูลประวัติของทีมนี้?')) { matchData = matchData.filter(s => s.id !== id); initDashboard(); } }
function resetAllData() { if(confirm('คำเตือน: ข้อมูลการแข่งทั้งหมดจะถูกลบ! \nคุณแน่ใจหรือไม่ที่ต้องการ "ล้างข้อมูลทั้งหมด" ?')) { matchData = []; initDashboard(); } }

function exportToExcel() {
    if(matchData.length === 0) return alert('ไม่มีข้อมูลให้ Export');
    const ws = XLSX.utils.json_to_sheet(matchData.map(s => ({"วันที่/เวลา": s.date, "ชั้นเรียน": s.room, "ชื่อทีม": s.name, "เลขที่สมาชิก": s.members, "คะแนน": s.score, "ผลลัพธ์": s.result})));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "MatchResult"); XLSX.writeFile(wb, "รายงานผล_ดวลเศษส่วน.xlsx");
}

function exportToPDF() {
    if(matchData.length === 0) return alert('ไม่มีข้อมูลให้ Export');
    const { jsPDF } = window.jspdf; const doc = new jsPDF(); 
    doc.text("Fraction Duel - Match Report", 14, 15);
    doc.autoTable({ head: [["Date", "Class", "Team", "Members", "Score", "Result"]], body: matchData.map(s => [s.date, s.room, s.name, s.members, s.score, s.result]), startY: 20 });
    doc.save("รายงานผล_ดวลเศษส่วน.pdf");
}