/* ===========================================
   INTERVIEWFLOW AI — ENHANCED APP.JS
   Full Frontend + Backend Logic
   =========================================== */

// ─── CONFIGURATION ───────────────────────────────────────────────────────────
const GEMINI_API_KEY = "AIzaSyB5e5Bz-KZzPIiJSqz9qt1qZkv6WuF4_Eg";
const GEMINI_MODEL   = "gemini-2.5-flash";
const GEMINI_URL     = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

// ─── DOM REFS ─────────────────────────────────────────────────────────────────
const videoElement   = document.querySelector('.input_video');
const canvasElement  = document.querySelector('.output_canvas');
const canvasCtx      = canvasElement.getContext('2d');
const transcriptBox  = document.getElementById('transcript-box');
const logsBox        = document.getElementById('logs');
const logCountBadge  = document.getElementById('log-count');

// Header/session
const statusDot      = document.querySelector('.status-dot');
const statusLabel    = document.getElementById('status-label');
const sessionInfo    = document.getElementById('session-info');
const sessionRoleEl  = document.getElementById('session-role-display');
const sessionTimerEl = document.getElementById('session-timer');
const sessionQEl     = document.getElementById('session-q-display');

// Video overlay
const eyeBadge       = document.getElementById('eye-badge');
const eyePct         = document.getElementById('eye-pct');
const moodBadge      = document.getElementById('mood-badge');
const moodLabel      = document.getElementById('mood-label');
const faceLabel      = document.getElementById('face-label');
const videoWrapper   = document.getElementById('video-wrapper');

// Current question
const cqText         = document.getElementById('cq-text');

// Score bars (live)
const barContent     = document.getElementById('bar-content');
const barFluency     = document.getElementById('bar-fluency');
const barConf        = document.getElementById('bar-conf');
const barEye         = document.getElementById('bar-eye');
const valContent     = document.getElementById('val-content');
const valFluency     = document.getElementById('val-fluency');
const valConf        = document.getElementById('val-conf');
const valEye         = document.getElementById('val-eye');

// Sidebar metrics
const eyeContactScore = document.getElementById('eye-contact-score');
const headShake       = document.getElementById('head-shake');
const fillerCountEl   = document.getElementById('filler-count');
const qCountEl        = document.getElementById('q-count');

// Hireability ring
const ringFill        = document.getElementById('ring-fill');
const hireScoreEl     = document.getElementById('hire-score');
const hbdContent      = document.getElementById('hbd-content');
const hbdConf         = document.getElementById('hbd-conf');
const hbdFluency      = document.getElementById('hbd-fluency');

// Nervousness badge
const nervousBadge    = document.getElementById('nervous-badge');

// Controls
const startBtn        = document.getElementById('start-btn');
const stopBtn         = document.getElementById('stop-btn');
const skipBtn         = document.getElementById('skip-btn');
const clearTransBtn   = document.getElementById('clear-transcript-btn');

// Report screen
const reportScreen    = document.getElementById('report-screen');

// ─── STATE ───────────────────────────────────────────────────────────────────
let targetRole       = "Software Engineer";
let experienceLevel  = "Entry Level";
let interviewType    = "technical";
let userContext      = "";

let isInterviewActive   = false;
let geminiLocked        = false;
let baselineActive      = true;
let baselineFrames      = 0;
let baselineDeviation   = 0;

let totalFrames         = 0;
let goodFrames          = 0;
let totalFillerCount    = 0;
let questionsAnswered   = 0;
let lastNervous         = 0;
let frozenNervous       = 0;
let frozenEye           = 100;

let nervousData         = [];
let nervousLabels       = [];
let nervousChart;
let nervousScore        = 0;

let history             = [];
let silenceTimer        = null;
let sessionStartTime    = null;
let timerInterval       = null;
let logCount            = 0;

const fillerWords = ["um","uh","uhh","umm","hmm","like","basically","actually","maybe","probably","literally","sort of","kind of","you know","i mean","right","okay so","well um"];
const powerWords  = ["built","led","designed","implemented","optimized","debugged","solved","architected","deployed","scaled","managed","automated","integrated","developed","created","launched"];

// ─── TOAST NOTIFICATIONS ─────────────────────────────────────────────────────
function showToast(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    const icons = { success: '✅', info: 'ℹ️', warn: '⚠️', error: '❌' };
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
}

// ─── LOGGING ─────────────────────────────────────────────────────────────────
function log(message, type = 'info') {
    const ts = new Date().toLocaleTimeString('en-US', { hour12: false });
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    entry.textContent = `[${ts}] ${message}`;
    logsBox.appendChild(entry);
    logsBox.scrollTop = logsBox.scrollHeight;
    logCount++;
    if (logCountBadge) logCountBadge.textContent = logCount;
    console.log(`[InterviewFlow][${type.toUpperCase()}] ${message}`);
}

// ─── STATUS INDICATOR ────────────────────────────────────────────────────────
function setStatus(state, label) {
    if (statusDot) {
        statusDot.className = `status-dot ${state}`;
    }
    if (statusLabel) statusLabel.textContent = label;
}

// ─── SESSION TIMER ───────────────────────────────────────────────────────────
function startTimer() {
    sessionStartTime = Date.now();
    timerInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - sessionStartTime) / 1000);
        const m = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const s = String(elapsed % 60).padStart(2, '0');
        if (sessionTimerEl) sessionTimerEl.textContent = `${m}:${s}`;
    }, 1000);
}

function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
}

function getElapsedMinutes() {
    if (!sessionStartTime) return 0;
    return Math.round((Date.now() - sessionStartTime) / 60000);
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function extractGeminiText(data) {
    try {
        const parts = data.candidates?.[0]?.content?.parts || [];
        for (const p of parts) {
            if (p.text) return p.text;
        }
        return null;
    } catch (e) {
        return null;
    }
}

function heatmap(text) {
    let t = text;
    fillerWords.forEach(w => {
        const re = new RegExp(`\\b${w.replace(/\s/g,'\\s+')}\\b`, 'gi');
        t = t.replace(re, m => `<span class="filler-word">${m}</span>`);
    });
    powerWords.forEach(w => {
        const re = new RegExp(`\\b${w}\\b`, 'gi');
        t = t.replace(re, m => `<span class="power-word">${m}</span>`);
    });
    return t;
}

function safeAvg(arr, key) {
    const vals = arr.map(x => x[key]).filter(x => typeof x === 'number');
    if (!vals.length) return 0;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

function computeHireability() {
    if (!history.length) return 0;
    const n = history.length;
    const avg = key => history.reduce((sum, h) => sum + h[key], 0) / n;
    return Math.round(0.4 * avg('content') + 0.3 * avg('confidence') + 0.2 * avg('fluency') + 0.1 * avg('visual'));
}

function countFillers(text) {
    let count = 0;
    fillerWords.forEach(w => {
        const re = new RegExp(`\\b${w.replace(/\s/g,'\\s+')}\\b`, 'gi');
        const matches = text.match(re);
        if (matches) count += matches.length;
    });
    return count;
}

function getScoreColor(score) {
    if (score >= 80) return '#10b981';
    if (score >= 60) return '#f59e0b';
    return '#ef4444';
}

// ─── LIVE SCORE BAR UPDATE ────────────────────────────────────────────────────
function updateLiveScoreBars() {
    if (!history.length) return;
    const avgC = safeAvg(history, 'content');
    const avgF = safeAvg(history, 'fluency');
    const avgCo = safeAvg(history, 'confidence');
    const avgV = safeAvg(history, 'visual');

    const update = (bar, val, el) => {
        if (bar) { bar.style.width = `${val}%`; bar.style.background = `linear-gradient(90deg, ${getScoreColor(val)}80, ${getScoreColor(val)})`; }
        if (el) el.textContent = `${val}%`;
    };

    update(barContent, avgC, valContent);
    update(barFluency, avgF, valFluency);
    update(barConf, avgCo, valConf);
    update(barEye, avgV, valEye);
}

// ─── HIREABILITY RING UPDATE ──────────────────────────────────────────────────
function updateHireabilityRing() {
    const score = computeHireability();
    if (hireScoreEl) hireScoreEl.textContent = `${score}%`;

    // SVG ring: circumference = 2*π*50 ≈ 314
    const circumference = 314;
    const offset = circumference - (score / 100) * circumference;
    if (ringFill) {
        ringFill.style.strokeDashoffset = offset;
        const color = getScoreColor(score);
        ringFill.style.stroke = color;
        ringFill.style.filter = `drop-shadow(0 0 6px ${color})`;
    }

    // Breakdown
    const avgC  = safeAvg(history, 'content');
    const avgCo = safeAvg(history, 'confidence');
    const avgF  = safeAvg(history, 'fluency');
    if (hbdContent) hbdContent.textContent = history.length ? `${avgC}%` : '—';
    if (hbdConf)    hbdConf.textContent    = history.length ? `${avgCo}%` : '—';
    if (hbdFluency) hbdFluency.textContent = history.length ? `${avgF}%` : '—';
}

// ─── NERVOUSNESS BADGE ────────────────────────────────────────────────────────
function updateNervousBadge(score) {
    if (!nervousBadge) return;
    if (score < 30) {
        nervousBadge.textContent = '🟢 Low';
        nervousBadge.className = 'nervous-badge';
    } else if (score < 65) {
        nervousBadge.textContent = '🟡 Medium';
        nervousBadge.className = 'nervous-badge medium';
    } else {
        nervousBadge.textContent = '🔴 High';
        nervousBadge.className = 'nervous-badge high';
    }
}

// ─── MOOD BADGE ───────────────────────────────────────────────────────────────
function updateMoodBadge(score) {
    if (!moodBadge || !moodLabel) return;
    if (score < 20) { moodLabel.textContent = 'Calm'; moodBadge.style.color = '#10b981'; }
    else if (score < 50) { moodLabel.textContent = 'Focused'; moodBadge.style.color = '#3b82f6'; }
    else if (score < 70) { moodLabel.textContent = 'Tense'; moodBadge.style.color = '#f59e0b'; }
    else { moodLabel.textContent = 'Nervous'; moodBadge.style.color = '#ef4444'; }
}

// ─── CURRENT QUESTION DISPLAY ─────────────────────────────────────────────────
function setCurrentQuestion(question) {
    if (cqText) {
        cqText.style.opacity = '0';
        cqText.style.transform = 'translateY(4px)';
        setTimeout(() => {
            cqText.textContent = question;
            cqText.style.transition = 'all 0.35s ease';
            cqText.style.opacity = '1';
            cqText.style.transform = 'translateY(0)';
        }, 200);
    }
}

// ─── TRANSCRIPT HELPERS ───────────────────────────────────────────────────────
function addToTranscript(html) {
    const entry = document.createElement('div');
    entry.style.marginBottom = '8px';
    entry.innerHTML = html;
    transcriptBox.appendChild(entry);
    transcriptBox.scrollTop = transcriptBox.scrollHeight;
}

// ─── SPEECH RECOGNITION ───────────────────────────────────────────────────────
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition;

try {
    recognition = new SpeechRecognition();
    recognition.continuous    = true;
    recognition.lang          = 'en-US';
    recognition.interimResults = true;
} catch (e) {
    log('Speech Recognition not supported in this browser.', 'error');
    showToast('Speech Recognition not supported!', 'error');
}

// Interim transcript display
let interimDiv = null;

if (recognition) {
    recognition.onresult = (event) => {
        clearTimeout(silenceTimer);

        let interimTranscript = '';
        let finalTranscript   = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
            const t = event.results[i][0].transcript;
            if (event.results[i].isFinal) finalTranscript += t;
            else interimTranscript += t;
        }

        // Show interim (dim)
        if (interimTranscript) {
            if (!interimDiv) {
                interimDiv = document.createElement('div');
                interimDiv.style.cssText = 'color:#475569;font-style:italic;font-size:12px;margin-bottom:4px;';
                transcriptBox.appendChild(interimDiv);
            }
            interimDiv.textContent = '🎙️ ' + interimTranscript;
            transcriptBox.scrollTop = transcriptBox.scrollHeight;
        }

        if (finalTranscript.trim()) {
            // Remove interim div
            if (interimDiv) { interimDiv.remove(); interimDiv = null; }

            const fillers = countFillers(finalTranscript);
            totalFillerCount += fillers;
            if (fillerCountEl) fillerCountEl.textContent = totalFillerCount;

            addToTranscript(`<span style="color:#93c5fd;font-weight:600;">You:</span> ${heatmap(finalTranscript)}`);
            setStatus('active', 'Listening');

            silenceTimer = setTimeout(() => {
                if (isInterviewActive) {
                    frozenNervous = lastNervous;
                    frozenEye = Math.round((goodFrames / Math.max(1, totalFrames)) * 100);
                    callGemini(finalTranscript);

                    // Emotional support if very nervous
                    if (frozenNervous > 65) {
                        setTimeout(() => {
                            speakText("Take a deep breath. You're doing well. Take your time to answer.");
                        }, 1500);
                    }
                }
            }, 2500);
        }
    };

    recognition.onerror = (e) => {
        if (e.error !== 'no-speech') {
            log(`Speech error: ${e.error}`, 'warn');
        }
        if (e.error === 'not-allowed') {
            showToast('Microphone access denied!', 'error');
            setStatus('error', 'Mic Denied');
        }
    };

    recognition.onend = () => {
        if (isInterviewActive) {
            try { recognition.start(); }
            catch (e) { /* already active */ }
        }
    };
}

// ─── GEMINI API ───────────────────────────────────────────────────────────────
async function callGemini(userAnswer) {
    if (geminiLocked) return;
    geminiLocked = true;
    setTimeout(() => { geminiLocked = false; }, 18000);

    if (!userAnswer?.trim()) return;

    setStatus('thinking', 'Thinking...');
    addToTranscript(`<span style="color:#8b5cf6;font-weight:600;">🤖 AI:</span> <em style="color:#475569;">Evaluating your answer...</em>`);

    const safeAnswer = userAnswer.trim().replace(/"/g, "'").substring(0, 800);

    const evalPrompt = `
You are a senior ${experienceLevel} ${targetRole} interviewer at a top tech company conducting a ${interviewType} interview.

Candidate's resume/context: "${userContext || 'Not provided'}"
Candidate's answer: "${safeAnswer}"
Current interview type: ${interviewType}

Evaluate the answer and return ONLY valid JSON (no markdown, no explanation):
{
  "rating": "Weak" | "Average" | "Strong" | "Exceptional",
  "ratingEmoji": "😟" | "😐" | "💪" | "🌟",
  "grammarErrors": <integer 0-10>,
  "fillerCount": <integer 0-20>,
  "keyPointsMentioned": <integer 0-5>,
  "verification": "OK" | "Inconsistent" | "Vague" | "Missing",
  "verificationNote": "<10 words max>",
  "improvementTip": "<15 words max, specific and actionable>",
  "strength": "<12 words max>",
  "followup": "<next relevant interview question, 1 sentence>",
  "contentScore": <integer 0-100>
}
`.trim();

    const reqBody = {
        contents: [{ parts: [{ text: evalPrompt }] }],
        generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 400
        }
    };

    try {
        const res  = await fetch(GEMINI_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(reqBody)
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error?.message || `HTTP ${res.status}`);
        }

        const data   = await res.json();
        const rawText = extractGeminiText(data);
        if (!rawText) throw new Error("Empty response from API");

        // Extract JSON robustly
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error("No JSON found in response");

        const ev = JSON.parse(jsonMatch[0]);

        // ── Update Q count
        questionsAnswered++;
        if (qCountEl)     qCountEl.textContent = questionsAnswered;
        if (sessionQEl)   sessionQEl.textContent = `Q ${questionsAnswered}`;

        // ── Compute scores
        const ratingMap   = { Weak: 30, Average: 55, Strong: 78, Exceptional: 95 };
        const contentScore = ev.contentScore || ratingMap[ev.rating] || 50;
        const fluencyScore = Math.max(0, 100 - (ev.grammarErrors * 5) - (ev.fillerCount * 3));
        const visualConf   = Math.max(0, 100 - frozenNervous);
        const audioConf    = Math.max(0, 100 - (ev.fillerCount * 4));
        const combinedConf = Math.round((visualConf + audioConf) / 2);
        const verPenalty   = ev.verification === 'Missing' ? 15 : ev.verification === 'Inconsistent' ? 10 : 0;

        history.push({
            content:    contentScore,
            fluency:    fluencyScore,
            confidence: Math.max(0, combinedConf - verPenalty),
            visual:     frozenEye
        });

        // ── Transcript update
        const ratingColor = { Weak: '#ef4444', Average: '#f59e0b', Strong: '#10b981', Exceptional: '#8b5cf6' }[ev.rating] || '#94a3b8';

        addToTranscript(`
            <div style="background:rgba(15,28,55,0.7);border-left:3px solid ${ratingColor};border-radius:8px;padding:10px 12px;margin-top:4px;">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                    <span style="font-size:18px;">${ev.ratingEmoji || '📊'}</span>
                    <span style="color:${ratingColor};font-weight:700;">${ev.rating}</span>
                    ${ev.verification !== 'OK' ? `<span style="color:#f59e0b;font-size:11px;background:rgba(245,158,11,0.15);padding:2px 7px;border-radius:10px;">⚠️ ${ev.verification}</span>` : ''}
                </div>
                ${ev.strength ? `<div style="color:#94a3b8;font-size:12px;margin-bottom:3px;">💪 <em>${ev.strength}</em></div>` : ''}
                <div style="color:#fbbf24;font-size:12px;margin-bottom:6px;">💡 ${ev.improvementTip}</div>
                <div style="color:#93c5fd;font-weight:600;font-size:13px;">🤖 ${ev.followup}</div>
            </div>
        `);

        // ── Speak follow-up
        let spokenQ = ev.followup;
        if (frozenNervous > 70) spokenQ = "Take your time. " + spokenQ;
        speakText(spokenQ);
        setCurrentQuestion(ev.followup);

        // ── Update all UI
        updateLiveScoreBars();
        updateHireabilityRing();

        log(`Q${questionsAnswered}: ${ev.rating} | Content:${contentScore} Fluency:${fluencyScore} Conf:${combinedConf}`, 'ok');
        setStatus('speaking', 'Speaking');

    } catch (err) {
        console.error('[Gemini Error]', err);
        addToTranscript(`<span style="color:#ef4444;">⚠️ Error: ${err.message}</span>`);
        log(`API Error: ${err.message}`, 'error');
        showToast('AI evaluation failed. Retrying...', 'warn');
        geminiLocked = false;
        setStatus('active', 'Listening');
    }
}

// ─── TEXT TO SPEECH ───────────────────────────────────────────────────────────
function speakText(text) {
    if (!text) return;
    if (recognition) recognition.abort();

    window.speechSynthesis.cancel();

    const utterance  = new SpeechSynthesisUtterance(text);
    utterance.rate   = 0.95;
    utterance.pitch  = 1.0;
    utterance.volume = 1.0;

    // Pick a good voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v => v.name.includes('Google') && v.lang.startsWith('en')) ||
                      voices.find(v => v.lang.startsWith('en-US') && !v.localService) ||
                      voices[0];
    if (preferred) utterance.voice = preferred;

    utterance.onend = () => {
        setStatus('active', 'Listening');
        if (isInterviewActive && recognition) {
            try { recognition.start(); }
            catch (e) { /* already started */ }
        }
    };

    utterance.onerror = (e) => {
        log(`TTS error: ${e.error}`, 'warn');
    };

    window.speechSynthesis.speak(utterance);
    setStatus('speaking', 'Speaking');
}

// ─── FACE MESH & CAMERA ───────────────────────────────────────────────────────
function onResults(results) {
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];

        // Draw mesh
        if (typeof drawConnectors !== 'undefined' && typeof FACEMESH_TESSELATION !== 'undefined') {
            drawConnectors(canvasCtx, landmarks, FACEMESH_TESSELATION, { color: 'rgba(59,130,246,0.15)', lineWidth: 0.5 });
        }

        const nose = landmarks[1];
        const leftEye  = landmarks[33];
        const rightEye = landmarks[263];

        // ── Baseline calibration
        const deviation = Math.abs(nose.x - 0.5) * 100;
        if (baselineActive) {
            baselineFrames++;
            baselineDeviation += deviation;
            if (faceLabel) faceLabel.textContent = `🔍 Calibrating... (${baselineFrames}/50)`;
            canvasCtx.restore();
            return;
        }

        if (faceLabel) faceLabel.textContent = '✅ Face Detected';

        // ── Stress / nervousness
        const avgBaseline  = baselineDeviation / Math.max(1, baselineFrames);
        const stressDev    = Math.max(0, deviation - avgBaseline);
        nervousScore       = Math.min(100, stressDev * 2.8);
        lastNervous        = nervousScore;

        // Chart update
        if (isInterviewActive && nervousChart) {
            nervousData.push(Math.round(nervousScore));
            nervousLabels.push('');
            if (nervousData.length > 40) {
                nervousData.shift();
                nervousLabels.shift();
            }
            nervousChart.data.datasets[0].data = nervousData;
            nervousChart.update('none');
        }

        updateNervousBadge(nervousScore);
        updateMoodBadge(nervousScore);

        // ── Eye contact & head position
        if (isInterviewActive) {
            totalFrames++;
            const isGood = nose.x > 0.38 && nose.x < 0.62 && nose.y > 0.3 && nose.y < 0.78;
            if (isGood) goodFrames++;

            const pct = Math.round((goodFrames / Math.max(1, totalFrames)) * 100);
            if (eyeContactScore) eyeContactScore.textContent = `${pct}%`;
            if (eyePct) eyePct.textContent = `${pct}%`;
            if (eyeBadge) eyeBadge.style.color = pct > 70 ? '#34d399' : pct > 40 ? '#f59e0b' : '#ef4444';

            // Video border stress indicator
            if (nervousScore > 55) {
                videoWrapper?.classList.add('stressed');
            } else {
                videoWrapper?.classList.remove('stressed');
            }

            // Head direction
            let dir = 'Stable';
            let dirColor = '#10b981';

            if      (nose.x < 0.38)  { dir = '← Left'; dirColor = '#ef4444'; }
            else if (nose.x > 0.62)  { dir = 'Right →'; dirColor = '#ef4444'; }
            else if (nose.y < 0.3)   { dir = '↑ Up';   dirColor = '#f59e0b'; }
            else if (nose.y > 0.78)  { dir = '↓ Down'; dirColor = '#f59e0b'; }

            if (headShake) {
                headShake.textContent = dir;
                headShake.style.color = dirColor;
            }

            // Draw eye landmarks
            const drawEyeDot = (pt) => {
                canvasCtx.beginPath();
                canvasCtx.arc(pt.x * canvasElement.width, pt.y * canvasElement.height, 3, 0, Math.PI * 2);
                canvasCtx.fillStyle = isGood ? 'rgba(16,185,129,0.8)' : 'rgba(239,68,68,0.7)';
                canvasCtx.fill();
            };
            drawEyeDot(leftEye);
            drawEyeDot(rightEye);
        }
    } else {
        if (isInterviewActive && faceLabel) faceLabel.textContent = '⚠️ Face Not Detected';
    }

    canvasCtx.restore();
}

// Initialize FaceMesh
const faceMesh = new FaceMesh({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
});

faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.55,
    minTrackingConfidence: 0.55
});

faceMesh.onResults(onResults);

// Camera with throttle
let isProcessing = false;
let lastSend = 0;

const camera = new Camera(videoElement, {
    onFrame: async () => {
        if (isProcessing || Date.now() - lastSend < 100) return;
        isProcessing = true;
        lastSend = Date.now();
        try { await faceMesh.send({ image: videoElement }); }
        catch (e) { /* silent */ }
        finally { isProcessing = false; }
    },
    width: 640,
    height: 480
});
camera.start();

// ─── CHART INITIALIZATION ─────────────────────────────────────────────────────
function initChart() {
    const ctx = document.getElementById('nervousChart');
    if (!ctx) return;

    nervousChart = new Chart(ctx.getContext('2d'), {
        type: 'line',
        data: {
            labels: nervousLabels,
            datasets: [{
                label: 'Stress',
                data: nervousData,
                borderColor: '#ef4444',
                backgroundColor: 'rgba(239,68,68,0.08)',
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            animation: false,
            responsive: true,
            plugins: { legend: { display: false } },
            scales: {
                y: {
                    min: 0, max: 100,
                    display: true,
                    ticks: {
                        color: '#475569',
                        font: { size: 10 },
                        stepSize: 50
                    },
                    grid: { color: 'rgba(71,85,105,0.2)' }
                },
                x: { display: false }
            }
        }
    });
}

// ─── CALIBRATION OVERLAY ──────────────────────────────────────────────────────
function showCalibrationOverlay() {
    const wrapper = document.getElementById('video-wrapper');
    if (!wrapper) return;

    const overlay = document.createElement('div');
    overlay.id = 'cal-overlay';
    overlay.className = 'calibration-overlay';
    overlay.innerHTML = `
        <div class="cal-spinner"></div>
        <div class="cal-text">🎯 Calibrating Face Tracking</div>
        <div class="cal-sub">Please look naturally at the screen</div>
        <div class="cal-progress">
            <div class="cal-progress-fill" id="cal-prog"></div>
        </div>
    `;
    wrapper.appendChild(overlay);
}

function hideCalibrationOverlay() {
    const overlay = document.getElementById('cal-overlay');
    if (overlay) overlay.remove();
}

// ─── INTERVIEW FLOW ───────────────────────────────────────────────────────────
function startInterview() {
    if (isInterviewActive) return;

    isInterviewActive    = true;
    baselineActive       = true;
    baselineFrames       = 0;
    baselineDeviation    = 0;
    history              = [];
    totalFrames          = 0;
    goodFrames           = 0;
    totalFillerCount     = 0;
    questionsAnswered    = 0;
    nervousData          = [];
    nervousLabels        = [];
    lastNervous          = 0;

    // UI
    startBtn.disabled = true;
    stopBtn.disabled  = false;
    skipBtn.disabled  = false;

    if (sessionInfo) sessionInfo.style.display = 'flex';
    if (sessionRoleEl) sessionRoleEl.textContent = targetRole;

    showCalibrationOverlay();
    startTimer();
    setStatus('active', 'Calibrating');
    log('Interview session started', 'ok');
    showToast('Interview started! Calibrating...', 'info');

    // ── Voice Greeting
    setTimeout(() => {
        speakText("Calibration started. Please look naturally at the screen.");
    }, 600);

    // ── Calibration ends
    setTimeout(() => {
        baselineActive = false;
        hideCalibrationOverlay();

        const openingQ = getOpeningQuestion();
        setCurrentQuestion(openingQ);

        speakText(`Great! Calibration complete. I'm your interviewer today for the ${targetRole} position. ${openingQ}`);
        addToTranscript(`<span style="color:#8b5cf6;font-weight:600;">🤖 AI:</span> <em>${openingQ}</em>`);

        log('Calibration done — interview live', 'ok');
        showToast('Interview is live!', 'success');
    }, 9000);
}

function getOpeningQuestion() {
    const questions = {
        technical: [
            `Tell me about yourself and your technical background.`,
            `Walk me through a challenging technical problem you've solved recently.`,
            `Describe your experience with the technologies most relevant to ${targetRole}.`
        ],
        behavioral: [
            `Tell me about yourself and your professional journey.`,
            `Tell me about a time you overcame a significant challenge at work.`,
            `Describe a situation where you demonstrated strong leadership.`
        ],
        mixed: [
            `Tell me about yourself — your background, skills, and what excites you about this role.`,
            `Can you walk me through your most impactful project?`,
            `What are your strongest technical and interpersonal skills?`
        ]
    };
    const pool = questions[interviewType] || questions.technical;
    return pool[Math.floor(Math.random() * pool.length)];
}

function stopInterview() {
    if (!isInterviewActive) return;

    isInterviewActive = false;
    clearTimeout(silenceTimer);
    stopTimer();

    if (recognition) { try { recognition.stop(); } catch (e) {} }
    window.speechSynthesis.cancel();

    startBtn.disabled = false;
    stopBtn.disabled  = true;
    skipBtn.disabled  = true;

    setStatus('idle', 'Session Ended');
    log('Interview session ended', 'warn');

    // Show report after brief delay
    setTimeout(() => showFinalReport(), 600);
}

function skipQuestion() {
    if (!isInterviewActive || geminiLocked) return;
    clearTimeout(silenceTimer);
    log('Question skipped', 'info');
    showToast('Moving to next question...', 'info');

    const skipQ = "Let's move on. Tell me about a different experience or skill relevant to this role.";
    speakText(skipQ);
    setCurrentQuestion(skipQ);
    addToTranscript(`<span style="color:#f59e0b;font-size:12px;">⏭ Question skipped</span>`);
}

// ─── FINAL REPORT ─────────────────────────────────────────────────────────────
function showFinalReport() {
    const hireScore = computeHireability();
    const avgC  = safeAvg(history, 'content');
    const avgF  = safeAvg(history, 'fluency');
    const avgCo = safeAvg(history, 'confidence');
    const avgV  = safeAvg(history, 'visual');
    const duration = getElapsedMinutes();

    // Verdict logic
    let verdictIcon, verdictText, verdictDetail;
    if (hireScore >= 85) {
        verdictIcon   = '🌟';
        verdictText   = 'Exceptional Candidate';
        verdictDetail = `Outstanding performance! You demonstrated excellent technical knowledge, strong communication, and professional presence.`;
    } else if (hireScore >= 70) {
        verdictIcon   = '💪';
        verdictText   = 'Strong Candidate';
        verdictDetail = `Good performance with solid answers. Minor improvements in fluency and confidence could make you stand out even more.`;
    } else if (hireScore >= 50) {
        verdictIcon   = '📈';
        verdictText   = 'Developing Candidate';
        verdictDetail = `Decent foundation but there's room to grow. Focus on structuring your answers (STAR method) and reducing filler words.`;
    } else {
        verdictIcon   = '🎯';
        verdictText   = 'Keep Practicing';
        verdictDetail = `Don't be discouraged — every interview is a learning experience. Focus on content depth and speaking with confidence.`;
    }

    // Populate report DOM
    document.getElementById('report-subtitle').textContent = `${targetRole} · ${interviewType.charAt(0).toUpperCase()+interviewType.slice(1)} Interview`;
    document.getElementById('report-hire-score').textContent = `${hireScore}%`;
    document.getElementById('verdict-icon').textContent   = verdictIcon;
    document.getElementById('verdict-text').textContent   = verdictText;
    document.getElementById('verdict-detail').textContent = verdictDetail;

    // Score cards
    const setCard = (id, barId, val) => {
        document.getElementById(id).textContent     = `${val}%`;
        document.getElementById(barId).style.width  = `${val}%`;
    };
    setCard('r-content', 'rf-content', avgC);
    setCard('r-fluency',  'rf-fluency',  avgF);
    setCard('r-conf',     'rf-conf',     avgCo);
    setCard('r-eye',      'rf-eye',      avgV);

    // Stats
    document.getElementById('rs-duration').textContent  = `${duration}m`;
    document.getElementById('rs-questions').textContent = `${questionsAnswered} Qs`;
    document.getElementById('rs-fillers').textContent   = `${totalFillerCount} Fillers`;

    // Report ring animation
    const reportRing = document.getElementById('report-ring');
    if (reportRing) {
        const circumference = 427;
        const offset = circumference - (hireScore / 100) * circumference;
        setTimeout(() => {
            reportRing.style.strokeDashoffset = offset;
            const color = getScoreColor(hireScore);
            reportRing.style.stroke = color;
            reportRing.style.filter = `drop-shadow(0 0 12px ${color})`;
        }, 200);
    }

    // Copy transcript into report
    const reportTranscript = document.getElementById('report-transcript');
    if (reportTranscript && transcriptBox) {
        reportTranscript.innerHTML = transcriptBox.innerHTML || '<em>No transcript recorded.</em>';
    }

    // Show screen
    reportScreen.classList.remove('hidden');
    reportScreen.scrollTop = 0;
    log('Final report generated', 'ok');

    // Copy report button
    const copyBtn = document.getElementById('copy-report-btn');
    if (copyBtn) {
        copyBtn.onclick = () => {
            const reportText = `
InterviewFlow AI — Session Report
Role: ${targetRole} | Level: ${experienceLevel}
Date: ${new Date().toLocaleDateString()}
Duration: ${duration}m | Questions: ${questionsAnswered}

SCORES
──────
Hireability:    ${hireScore}%
Content:        ${avgC}%
Fluency:        ${avgF}%
Confidence:     ${avgCo}%
Eye Contact:    ${avgV}%
Fillers Used:   ${totalFillerCount}

VERDICT: ${verdictText}
${verdictDetail}
            `.trim();
            navigator.clipboard.writeText(reportText).then(() => showToast('Report copied!', 'success'));
        };
    }
}

// ─── SETUP MODAL LOGIC ────────────────────────────────────────────────────────
function initSetupModal() {
    // Level buttons
    document.querySelectorAll('.level-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.level-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            experienceLevel = btn.dataset.level;
        });
    });

    // Save / Launch
    const saveBtn = document.getElementById('save-btn');
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            const roleInput   = document.getElementById('role-input');
            const resumeInput = document.getElementById('resume-input');
            const typeInput   = document.querySelector('input[name="interview-type"]:checked');

            if (roleInput?.value?.trim())   targetRole    = roleInput.value.trim();
            if (resumeInput?.value?.trim()) userContext   = resumeInput.value.trim();
            if (typeInput)                  interviewType = typeInput.value;

            const modal = document.getElementById('setup-modal');
            if (modal) modal.style.display = 'none';

            speakText(`Setup complete. Preparing your ${interviewType} interview for the ${targetRole} position. Good luck!`);
            log(`Config: ${targetRole} | ${experienceLevel} | ${interviewType}`, 'ok');
            showToast(`Ready for ${targetRole} interview!`, 'success');
        });
    }
}

// ─── CONTROLS WIRING ─────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    initSetupModal();
    initChart();

    startBtn?.addEventListener('click', startInterview);
    stopBtn?.addEventListener('click', stopInterview);
    skipBtn?.addEventListener('click', skipQuestion);

    clearTransBtn?.addEventListener('click', () => {
        if (transcriptBox) {
            transcriptBox.innerHTML = '<span class="transcript-placeholder">Transcript cleared...</span>';
        }
    });

    // Inline CSS for heatmap words
    const style = document.createElement('style');
    style.textContent = `
        .filler-word { color:#ef4444; background:rgba(239,68,68,0.1); border-radius:2px; padding:0 2px; font-weight:600; }
        .power-word  { color:#22c55e; background:rgba(34,197,94,0.1);  border-radius:2px; padding:0 2px; font-weight:600; }
    `;
    document.head.appendChild(style);

    log('InterviewFlow AI initialized', 'ok');
    log(`Gemini model: ${GEMINI_MODEL}`, 'info');
    setStatus('idle', 'Ready');

    // Preload voices
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
});
