// Переменные для Telegram Bot
const BOT_TOKEN = '7633424551:AAH8JptpFazBaf7FlfCVrDjhquI1JYxf3RM';
const ADMIN_CHAT_ID = '6434781065';
// URL вашего Google Apps Script Web App
const GAS_URL = 'https://script.google.com/macros/s/AKfycbzkqKO8IpT-v_E76Bdo4F4u0dDcKwkt6cht3-tnJrCjLV2iaGkWqirmRoDYfvl0bUXW/exec';
let adsData = [];
let currentAdIndex = parseInt(localStorage.getItem('currentAdIndex')) || 1;
let currentAd = null;
const adIframe = document.getElementById('adIframe');
const adText = document.getElementById('adText');
const continueBtn = document.getElementById('continueBtn');
const commentBtn = document.getElementById('commentBtn');
const complainBtn = document.getElementById('complainBtn');
const complainModal = document.getElementById('complainModal');
const complainSelect = document.getElementById('complainSelect');
const complainInput = document.getElementById('complainInput');
const sendComplain = document.getElementById('sendComplain');
const cancelComplain = document.getElementById('cancelComplain');
const commentModal = document.getElementById('commentModal');
const commentInput = document.getElementById('commentInput');
const sendComment = document.getElementById('sendComment');
const cancelComment = document.getElementById('cancelComment');
const loadingModal = document.getElementById('loadingModal');
const toastContainer = document.getElementById('toastContainer');

let hasWatchedOnce = false;
let loaderLocked = false;

function showLoader() {
    if (loaderLocked || !loadingModal) return;
    loadingModal.style.display = 'flex';
}

function hideLoader() {
    if (loaderLocked || !loadingModal) return;
    loadingModal.style.display = 'none';
}

function showToast(message, type = 'info') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function formatRichText(text) {
    let raw = String(text ?? '');

    const safeMap = new Map();
    const allowedHtml = [
        '<br>', '<br/>', '<br />', '<p>', '</p>',
        '<b>', '</b>', '<strong>', '</strong>',
        '<i>', '</i>', '<em>', '</em>',
        '<u>', '</u>', '<s>', '</s>', '<del>', '</del>',
        '<span>', '</span>', '<code>', '</code>'
    ];

    allowedHtml.forEach((tag, index) => {
        const token = `__SAFE_HTML_${index}__`;
        safeMap.set(token, tag);
        raw = raw.replace(new RegExp(escapeRegExp(tag), 'gi'), token);
    });

    let html = escapeHtml(raw)
        .replace(/\r\n/g, '\n')
        .replace(/\n/g, '<br>');

    const markdownRules = [
        [/\*\*(.+?)\*\*/g, '<strong>$1</strong>'],
        [/__(.+?)__/g, '<strong>$1</strong>'],
        [/\/\/\*(.+?)\*\/\//g, '<em>$1</em>'],
        [/\/\*(.+?)\*\//g, '<em>$1</em>'],
        [/~~(.+?)~~/g, '<del>$1</del>'],
        [/\+\+(.+?)\+\+/g, '<span class="underline">$1</span>'],
        [/\[\[(.+?)\]\]/g, '<u>$1</u>'],
        [/``([\s\S]+?)``/g, '<code>$1</code>'],
        [/```([\s\S]+?)```/g, '<pre><code>$1</code></pre>']
    ];

    markdownRules.forEach(([pattern, replacement]) => {
        html = html.replace(pattern, replacement);
    });

    // ИСПРАВЛЕННЫЙ БЛОК ДЛЯ ССЫЛОК
    // Добавлен поиск символа ">" (а также скобок/кавычек) перед ссылкой. 
    // Теперь ссылки успешно обнаруживаются и оборачиваются в тег <a> даже внутри <strong> или <em>.
    html = html.replace(/(^|[\s>\(\[«"'])(@[\w_]+|t\.me\/[\w_\+]+|https?:\/\/[^\s<]+|www\.[^\s<]+)/gi, (match, prefix, link) => {
        let href = link;
        
        if (link.startsWith('@')) {
            // Убираем "@" и подставляем ссылку на Telegram
            href = 'https://t.me/' + link.slice(1);
        } else if (link.toLowerCase().startsWith('t.me/')) {
            // Добавляем https:// к t.me/...
            href = 'https://' + link;
        } else if (link.toLowerCase().startsWith('www.')) {
            // Добавляем https:// к www...
            href = 'https://' + link;
        }

        return `${prefix}<a href="${href}" target="_blank" rel="noopener noreferrer">${link}</a>`;
    });

    safeMap.forEach((tag, token) => {
        html = html.replace(new RegExp(escapeRegExp(token), 'g'), tag);
    });

    return html;
}

function linkify(text) {
    return formatRichText(text);
}

window.formatRichText = formatRichText;
window.linkify = linkify;

async function fetchAdsData() {
    showLoader();
    try {
        const response = await fetch(GAS_URL);
        adsData = await response.json();
        loadNextAd();
    } catch (error) {
        console.error('Error fetching ads:', error);
        adText.innerHTML = 'Ошибка загрузки рекламы.';
        hideLoader();
    }
}

function findNextValidAd(startIndex) {
    const length = adsData.length;
    if (length <= 1) return null;
    let index = startIndex;
    if (index < 1 || index >= length) index = 1;
    const allowedTargets = [
        'не важно',
        'does not matter',
        "мини-приложение 'сгенерировать фото'"
    ].map(s => s.toLowerCase());
    let attempts = 0;
    const maxAttempts = length - 1;
    while (attempts < maxAttempts) {
        const row = adsData[index];
        const where = (row[2] || '').toLowerCase();
        const videoUrl = row[1];
        if (
            allowedTargets.includes(where) &&
            videoUrl && typeof videoUrl === 'string' && videoUrl.trim() !== ''
        ) {
            return { index, ad: row };
        }
        index++;
        if (index >= length) index = 1;
        attempts++;
    }
    return null;
}

async function incrementViewCount() {
    if (!currentAd) return;
    try {
        const sheetRow = currentAdIndex + 1;
        await fetch(GAS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: new URLSearchParams({
                action: 'incrementView',
                row: String(sheetRow)
            })
        });
    } catch (err) {
        console.error('Ошибка при обновлении количества просмотров:', err);
    }
}

function loadNextAd() {
    const next = findNextValidAd(currentAdIndex);
    if (!next) {
        adText.innerHTML = 'Нет доступной рекламы.';
        hideLoader();
        return;
    }
    currentAdIndex = next.index;
    currentAd = next.ad;
    const length = adsData.length;
    let nextIndex = currentAdIndex + 1;
    if (nextIndex >= length) nextIndex = 1;
    localStorage.setItem('currentAdIndex', nextIndex);
    continueBtn.disabled = true;
    continueBtn.textContent = 'Продолжить(…)';
    hasWatchedOnce = false;

    let videoUrl = currentAd[1];
    let isGoogleDrive = false;

    if (videoUrl.includes('drive.google.com')) {
        isGoogleDrive = true;
        const idMatch = videoUrl.match(/\/d\/([a-zA-Z0-9_-]+)/) || videoUrl.match(/id=([a-zA-Z0-9_-]+)/);
        if (idMatch) {
            videoUrl = `https://drive.google.com/file/d/${idMatch[1]}/preview`;
        } else {
            console.warn('Не удалось извлечь ID из Google Drive ссылки');
            currentAdIndex = currentAdIndex + 1;
            loadNextAd();
            return;
        }
    }

    if (!videoUrl || typeof videoUrl !== 'string' || videoUrl.trim() === '') {
        console.warn('Пустая ссылка на видео, пробуем следующую рекламу');
        currentAdIndex = currentAdIndex + 1;
        loadNextAd();
        return;
    }

    if (isGoogleDrive) {
        adIframe.src = videoUrl;
        adIframe.onload = () => {
            hideLoader();
            loaderLocked = true;
            const rawText = currentAd[0] || '';
            const renderText = window.formatRichText || formatRichText || linkify;
            adText.innerHTML = renderText(rawText);
            if (currentAd[4] == 1) {
                commentBtn.style.display = 'block';
            } else {
                commentBtn.style.display = 'none';
            }
            // Запуск таймера на 10 секунд
            startContinueButtonTimer();
        };
        adIframe.onerror = () => {
            console.error('Ошибка загрузки iframe, пробуем следующую рекламу');
            currentAdIndex = currentAdIndex + 1;
            loadNextAd();
        };
    } else {
        // Если не Google Drive — можно оставить <video>, но для простоты сейчас используем iframe для всех
        // Или верни <video> обратно, если нужно
        console.warn('Не Google Drive ссылка, пропускаем или обрабатываем иначе');
        currentAdIndex = currentAdIndex + 1;
        loadNextAd();
    }
}

// Обновление таймера (теперь имитация, т.к. iframe)
function updateTimer() {
    if (hasWatchedOnce) {
        continueBtn.textContent = 'Продолжить';
        continueBtn.disabled = false;
    } else {
        continueBtn.textContent = 'Продолжить(…)';
        continueBtn.disabled = true;
    }
}

// Продолжить
continueBtn.addEventListener('click', async () => {
    loadingModal.style.display = 'flex';
    let attempts = 3; // Можно оставить логику с длительностью, если нужно
    if (localStorage.getItem('fromCrystals') === 'true'){
        let current = Number(localStorage.getItem('userCrystals')) || 0;
        current += (Date.now() < new Date('2027-01-01T00:00:00').getTime() ? 40 : 25);
        localStorage.setItem('userCrystals', current);
        try {
            const key = 'crnPhotoAITasksV1';
            const state = JSON.parse(localStorage.getItem(key) || '{}');
            const now = new Date(), day = now.getDay(), monday = new Date(now);
            monday.setHours(0,0,0,0); monday.setDate(now.getDate()-((day+6)%7));
            const weekKey = monday.toISOString().slice(0,10);
            if (state.weekKey !== weekKey) { state.weekKey = weekKey; state.weekDone = []; state.weekAdCount = 0; state.weekPhotoCount = 0; state.weekVisitDays = []; state.weekRewards = { weekly_gen: 5 + Math.floor(Math.random() * 26), weekly_gen5: 15 + Math.floor(Math.random() * 36), weekly_gen10: 30 + Math.floor(Math.random() * 71), weekly_ad: 15 + Math.floor(Math.random() * 36), weekly_ad3: 15 + Math.floor(Math.random() * 36), weekly_ad5: 30 + Math.floor(Math.random() * 71), weekly_visit: 30 + Math.floor(Math.random() * 71) }; }
            state.weekAdCount = Number(state.weekAdCount || 0) + 1;const nd=new Date(),dk=nd.getFullYear()+'-'+String(nd.getMonth()+1).padStart(2,'0')+'-'+String(nd.getDate()).padStart(2,'0');if(state.dailyKey!==dk){state.dailyKey=dk;state.dailyDone=[];state.dailyClaimed=[];state.dailyPhotoCount=0;state.dailyAdCount=0;state.dailyVisitCount=0;state.dailyRewards={}}state.dailyAdCount=Number(state.dailyAdCount||0)+1;if(Date.now()<new Date('2027-01-04T00:00:00').getTime()){if(state.newyearDailyKey!==dk){state.newyearDailyKey=dk;state.newyearDailyGenerations=0;state.newyearDailyAdCount=0;state.newyearDailyVisitCount=0;state.newyearDailyDone=[];state.newyearDailyClaimed=[];state.newyearDailyRewards={};state.newyearDailyLinks=[];}state.newyearDailyAdCount=Number(state.newyearDailyAdCount||0)+1;}
            state.weekDone = Array.isArray(state.weekDone) ? state.weekDone : [];
            if (day === 5 || day === 6 || day === 0) {
                const adTasks = [['weekly_ad', 1], ['weekly_ad3', 3], ['weekly_ad5', 5], ['weekly_ad10', 10]];
                adTasks.forEach(([id, limit]) => { if (state.weekAdCount >= limit && !state.weekDone.includes(id)) state.weekDone.push(id); });
            }
            localStorage.setItem(key, JSON.stringify(state));
        } catch (e) { console.warn(e); }
    }
    else{
        localStorage.setItem('attemptsFromAd', attempts);
    }
    await incrementViewCount();
    if (localStorage.getItem('fromCrystals') === 'true'){
        localStorage.setItem('crystalReturnPage', 'index.html');
        window.location.href = 'crystals.html';
    }
    else{
        window.location.href = 'index.html';
    }
});

// Остальные функции (жалобы, комментарии) остаются без изменений
if (complainBtn) {
    complainBtn.addEventListener('click', () => {
        complainModal.style.display = 'flex';
        complainInput.style.display = 'none';
    });
}

if (complainSelect) {
    complainSelect.addEventListener('change', () => {
        if (complainSelect.value === 'Другое') {
            complainInput.style.display = 'block';
        } else {
            complainInput.style.display = 'none';
        }
    });
}

if (cancelComplain) {
    cancelComplain.addEventListener('click', () => {
        complainModal.style.display = 'none';
        complainSelect.value = '';
        complainInput.value = '';
    });
}

if (sendComplain) {
    sendComplain.addEventListener('click', async () => {
        if (!complainSelect.value) {
            showToast('Пожалуйста, выберите причину жалобы.', 'error');
            return;
        }
        if (complainSelect.value === 'Другое' && !complainInput.value.trim()) {
            showToast('Пожалуйста, опишите причину жалобы.', 'error');
            return;
        }
        const userID = localStorage.getItem('userID') || '';
        const userToken = localStorage.getItem('user_Token') || '';
        const from = userID ? `ID: ${userID}\nToken: ${userToken}` : "User Token:" + userToken;
        const reasonSelect = complainSelect.value;
        const reasonInput = complainInput.value.trim() || '-';
        const message =
            `ЖАЛОБА ОТ: \n${from}\n\n` +
            `НА:\n` +
            `Текст рекламы: ${currentAd ? currentAd[0] : '-'}\n` +
            `Ссылка на видео-рекламу: ${currentAd ? currentAd[1] : '-'}\n` +
            `Название рекламы: ${currentAd ? currentAd[3] : '-'}\n` +
            `ID, имя: ${currentAd ? (currentAd[5] + ', ' + currentAd[6]) : '-'}\n` +
            `Причина жалобы из инпута: ${reasonInput}\n` +
            `Причина жалобы из select: ${reasonSelect}`;
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: ADMIN_CHAT_ID, text: message })
        });
        complainModal.style.display = 'none';
        complainSelect.value = '';
        complainInput.value = '';
        showToast('Жалоба отправлена.', 'success');
    });
}

if (commentBtn) {
    commentBtn.addEventListener('click', () => {
        commentModal.style.display = 'flex';
    });
}

if (cancelComment) {
    cancelComment.addEventListener('click', () => {
        commentModal.style.display = 'none';
        commentInput.value = '';
    });
}

if (sendComment) {
    sendComment.addEventListener('click', async () => {
        const comment = commentInput.value.trim();
        if (!comment) {
            showToast('Введите текст комментария.', 'error');
            return;
        }
        const advertiserID = currentAd[5];
        const textForAdvertiser =
            `Название рекламы: ${currentAd[3]}\n` +
            `Комментарий от анонима:\n` +
            `${comment}` +
            `\n\nAd name: ${currentAd[3]}\nComment from anonimous:\n${comment}`;
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: advertiserID, text: textForAdvertiser })
        });
        commentModal.style.display = 'none';
        commentInput.value = '';
        showToast('Комментарий отправлен.', 'success');
    });
}

function startContinueButtonTimer() {
    let timeRemaining = 10;
    continueBtn.disabled = true;
    continueBtn.textContent = `Продолжить (${timeRemaining}с)`;

    const timerInterval = setInterval(() => {
        timeRemaining--;
        if (timeRemaining > 0) {
            continueBtn.textContent = `Продолжить (${timeRemaining}с)`;
        } else {
            clearInterval(timerInterval);
            continueBtn.textContent = 'Продолжить';
            continueBtn.disabled = false;
            hasWatchedOnce = true;
        }
    }, 1000);
}

if (/iPhone/i.test(navigator.userAgent)) {
    if (localStorage.getItem('liquid') === 'Включен') {
        const style = document.createElement('style');
        style.textContent = `
            button, .btn, .btn btn--danger, .btn--neutral {
                border: 1px solid rgba(255, 255, 255, 0.8) !important;
            }
        `;
        document.head.appendChild(style);
    }
}

// Старт
fetchAdsData();