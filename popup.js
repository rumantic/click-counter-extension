// Подпись из локализации без значка в начале и двоеточия в конце
function getLabel(key) {
  return chrome.i18n.getMessage(key)
    .replace(/^[\p{Extended_Pictographic}\uFE0F]+\s*/u, '')
    .replace(/\s*[:：]$/, '');
}

// Инициализация локализации
function initLocalization() {
  document.documentElement.dir = chrome.i18n.getMessage('@@bidi_dir');
  document.getElementById('popup-title').textContent = getLabel('popupTitle');

  const labels = {
    'label-total-clicks': 'totalClicks',
    'label-left-button': 'leftShort',
    'label-right-button': 'rightShort',
    'label-middle-button': 'middleShort',
    'label-cursor-speed': 'cursorSpeed',
    'label-cursor-distance': 'cursorDistance',
    'label-scroll-distance': 'scrollDistance',
    'label-share': 'shareButton'
  };
  for (const [id, key] of Object.entries(labels)) {
    document.getElementById(id).textContent = getLabel(key);
  }
  LEVELS.forEach((level, i) => {
    document.querySelector(`.level-${i} b`).textContent = chrome.i18n.getMessage('animal' + level.name);
  });
  document.getElementById('speed-unit').textContent = chrome.i18n.getMessage('unitCmPerSecond');
  showSpeed(0);

  document.getElementById('resetBtn').textContent = chrome.i18n.getMessage('resetButton');
  document.getElementById('settingsBtn').title = chrome.i18n.getMessage('openSettings');
  document.getElementById('shareBtn').title = chrome.i18n.getMessage('shareButton');
  document.getElementById('reload-hint').textContent = chrome.i18n.getMessage('reloadHint');
}

// Ступени спидометра. Ступень начинается, когда курсор достиг скорости
// настоящего животного (см/с, округленно): черепаха около 8, пингвин пешком
// около 70, ежик бегом около 180, домовая мышь бегом до 350.
// Улитка (до 1,3) быстрее не ползет, поэтому занимает все, что ниже черепахи
const LEVELS = [
  { from: 0, name: 'Snail' },
  { from: 8, name: 'Tortoise' },
  { from: 70, name: 'Penguin' },
  { from: 180, name: 'Hedgehog' },
  { from: 350, name: 'Mouse' }
];
const MAX_SPEED = 600; // дальше стрелка не отклоняется

// Показывает скорость: цифры, стрелку и зверя, которому она соответствует
function showSpeed(cmPerSecond) {
  const speed = Math.round(cmPerSecond);
  const index = LEVELS.findLastIndex((level) => speed >= level.from);
  const { from, name } = LEVELS[index];
  const to = LEVELS[index + 1]?.from ?? MAX_SPEED;

  // У каждой ступени равный сектор в 36 градусов
  const angle = Math.min(180, 36 * (index + (speed - from) / (to - from)));
  document.getElementById('needle').style.transform = `rotate(${angle}deg)`;
  document.getElementById('speed').textContent = speed;
  document.getElementById('mascot').setAttribute('href', '#art-' + name.toLowerCase());
  document.getElementById('mood-title').textContent = chrome.i18n.getMessage('mood' + name);
  document.getElementById('mood-text').textContent = chrome.i18n.getMessage('moodText' + name);
  LEVELS.forEach((level, i) => {
    document.querySelector(`.level-${i}`).classList.toggle('active', i === index);
  });
}

// Вехи пройденного пути, по возрастанию
const MILESTONES = [
  { meters: 12, icon: '🚌', key: 'goalBus' },
  { meters: 30, icon: '🏢', key: 'compareBuilding' },
  { meters: 105, icon: '⚽', key: 'compareField' },
  { meters: 330, icon: '🗼', key: 'compareEiffel' },
  { meters: 1000, icon: '🚶', key: 'goalKm' },
  { meters: 8849, icon: '⛰️', key: 'compareEverest' },
  { meters: 42195, icon: '🏃', key: 'compareMarathon' },
  { meters: 100000, icon: '🚀', key: 'goalSpace' },
  { meters: 400000, icon: '🛰️', key: 'goalStation' },
  { meters: 1000000, icon: '🌍', key: 'goalThousand' }
];

// Последняя пройденная веха, следующая и доля пути между ними
function getProgress(distanceInPixels) {
  const meters = (distanceInPixels / 96) * 0.0254;
  const index = MILESTONES.findIndex((item) => meters < item.meters);
  const next = MILESTONES[index];
  const passed = index === -1 ? MILESTONES.at(-1) : MILESTONES[index - 1];
  const name = (item) => chrome.i18n.getMessage(item.key);

  let share = 1;
  let text;
  if (!next) {
    text = chrome.i18n.getMessage('progressDone', [name(passed)]);
  } else {
    const start = passed?.meters ?? 0;
    share = (meters - start) / (next.meters - start);
    const left = formatDistance((next.meters - meters) / 0.0254 * 96);
    text = passed
      ? chrome.i18n.getMessage('progressText', [name(passed), name(next), left])
      : chrome.i18n.getMessage('progressStart', [name(next), left]);
  }

  return { share, text, fromIcon: passed?.icon ?? '🖱️', toIcon: next?.icon ?? '🏆' };
}

// Полоска от последней пройденной вехи до следующей
function showProgress(distanceInPixels) {
  const { share, text, fromIcon, toIcon } = getProgress(distanceInPixels);
  document.getElementById('goal-passed').textContent = fromIcon;
  document.getElementById('goal-next').textContent = toIcon;
  document.getElementById('goal-fill').style.width = share * 100 + '%';
  document.getElementById('goal-text').textContent = text;
}

// Как часто измеряем скорость курсора
const SPEED_INTERVAL_MS = 200;
// По скольким последним замерам усредняем, чтобы цифры не дергались
const SPEED_SAMPLES = 3;

let ownDistance = 0;    // пробег курсора над самим popup
let ownPosition = null;
let lastOdometer = null; // прошлое показание вкладки
let lastSampleTime = performance.now();
const samples = [];

document.addEventListener('mousemove', (event) => {
  if (ownPosition) {
    ownDistance += Math.hypot(event.clientX - ownPosition.x, event.clientY - ownPosition.y);
  }
  ownPosition = { x: event.clientX, y: event.clientY };
});
document.addEventListener('mouseout', (event) => {
  if (!event.relatedTarget) {
    ownPosition = null;
  }
});

// Пробег курсора на активной вкладке или null, если подсчет на ней не идет:
// она открыта до установки (обновления) расширения или закрыта для расширений
async function readActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let odometer = null;
  try {
    const response = await chrome.tabs.sendMessage(tab.id, 'ping');
    if (typeof response === 'number') {
      odometer = response;
    }
  } catch {
    // На странице нет нашего скрипта
  }
  // Пока страница грузится, скрипт мог еще не подключиться
  document.getElementById('reload-hint').hidden = odometer !== null || tab?.status === 'loading';
  return odometer;
}

// Замер скорости: движение по странице плюс движение над popup
async function updateSpeed() {
  const odometer = await readActiveTab();
  const now = performance.now();

  let distance = ownDistance;
  if (odometer !== null && lastOdometer !== null) {
    // После перезагрузки страницы пробег начинается заново
    distance += Math.max(0, odometer - lastOdometer);
  }

  samples.push({ distance, time: now - lastSampleTime });
  if (samples.length > SPEED_SAMPLES) {
    samples.shift();
  }
  ownDistance = 0;
  lastOdometer = odometer;
  lastSampleTime = now;

  const pixels = samples.reduce((sum, sample) => sum + sample.distance, 0);
  const seconds = samples.reduce((sum, sample) => sum + sample.time, 0) / 1000;
  const cmPerSecond = seconds > 0 ? (pixels / 96) * 2.54 / seconds : 0;
  showSpeed(cmPerSecond);

  // Следующий замер только после завершения этого
  setTimeout(updateSpeed, SPEED_INTERVAL_MS);
}

// Функция для форматирования чисел с разделителями
function formatNumber(num) {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

// Функция для форматирования дистанции
function formatDistance(distanceInPixels) {
  // Конвертируем пиксели в метры (примерно 96 пикселей = 1 дюйм = 2.54 см)
  const distanceInMeters = (distanceInPixels / 96) * 0.0254;
  const distanceInKm = distanceInMeters / 1000;
  
  // Форматируем вывод в зависимости от расстояния
  if (distanceInKm >= 1) {
    return distanceInKm.toFixed(2) + ' ' + chrome.i18n.getMessage('unitKm');
  } else if (distanceInMeters >= 1) {
    return distanceInMeters.toFixed(2) + ' ' + chrome.i18n.getMessage('unitM');
  } else {
    return (distanceInMeters * 100).toFixed(0) + ' ' + chrome.i18n.getMessage('unitCm');
  }
}

// Загрузка и отображение статистики
function loadStats() {
  chrome.storage.local.get([
    'totalClicks', 
    'leftClicks', 
    'rightClicks', 
    'middleClicks',
    'totalDistance',
    'totalScroll'
  ], (result) => {
    // Форматируем числа с разделителями тысяч
    document.getElementById('totalClicks').textContent = formatNumber(result.totalClicks || 0);
    document.getElementById('leftClicks').textContent = formatNumber(result.leftClicks || 0);
    document.getElementById('rightClicks').textContent = formatNumber(result.rightClicks || 0);
    document.getElementById('middleClicks').textContent = formatNumber(result.middleClicks || 0);
    
    // Отображаем дистанцию курсора
    document.getElementById('distance').textContent = formatDistance(result.totalDistance || 0);
    showProgress(result.totalDistance || 0);
    
    // Отображаем дистанцию прокрутки
    document.getElementById('scroll').textContent = formatDistance(result.totalScroll || 0);
  });
}

// Сброс счетчика
document.getElementById('resetBtn').addEventListener('click', () => {
  if (confirm(chrome.i18n.getMessage('resetConfirm'))) {
    chrome.storage.local.set({
      totalClicks: 0,
      leftClicks: 0,
      rightClicks: 0,
      middleClicks: 0,
      totalDistance: 0,
      totalScroll: 0
    }, () => {
      loadStats();
    });
  }
});

// Открытие настроек
document.getElementById('settingsBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('settings.html') });
});

// Рисунок животного из popup.html в виде картинки для canvas
async function loadArt(name) {
  const symbol = document.getElementById('art-' + name);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 48" width="256" height="192">' +
    symbol.innerHTML + '</svg>';
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await image.decode();
  return image;
}

// Функция для генерации изображения статистики
async function generateShareImage() {
  // Получаем текущие данные из storage
  const result = await chrome.storage.local.get([
    'totalClicks',
    'leftClicks',
    'rightClicks',
    'middleClicks',
    'totalDistance',
    'totalScroll'
  ]);
  const animals = await Promise.all(LEVELS.map((level) => loadArt(level.name.toLowerCase())));

  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const colors = { bg: '#f1eefd', card: '#fbfaff', tile: '#efebfc', text: '#1d1048', muted: '#5d5485' };

  function box(x, y, width, height, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  }

  // Длинный перевод сжимается до maxWidth и не вылезает за края
  function write(text, x, y, { size: fontSize = 30, bold = false, color = colors.text, align = 'left', maxWidth = 920 } = {}) {
    ctx.font = `${bold ? 'bold ' : ''}${fontSize}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(text, x, y, maxWidth);
  }

  box(0, 0, size, size, 0, colors.bg);
  write('MouseStat', size / 2, 96, { size: 68, bold: true, align: 'center' });
  write(chrome.i18n.getMessage('shareTitle'), size / 2, 146, { size: 32, color: colors.muted, align: 'center' });

  // Звери дугой, как на спидометре
  [250, 205, 180, 205, 250].forEach((y, i) => ctx.drawImage(animals[i], 82 + i * 200, y, 116, 87));

  // Клики
  box(50, 370, 980, 250, 32, colors.card);
  write(getLabel('totalClicks'), size / 2, 414, { color: colors.muted, align: 'center' });
  write(formatNumber(result.totalClicks || 0), size / 2, 486, { size: 72, bold: true, align: 'center' });
  [['leftShort', 'leftClicks'], ['middleShort', 'middleClicks'], ['rightShort', 'rightClicks']].forEach(([label, key], i) => {
    const x = 80 + i * 312;
    box(x, 510, 296, 90, 20, colors.tile);
    write(formatNumber(result[key] || 0), x + 148, 550, { size: 36, bold: true, align: 'center', maxWidth: 280 });
    write(getLabel(label), x + 148, 584, { size: 24, color: colors.muted, align: 'center', maxWidth: 280 });
  });

  // Пройденный путь и цель
  const progress = getProgress(result.totalDistance || 0);
  box(50, 640, 980, 230, 32, colors.card);
  write(getLabel('cursorDistance'), 90, 708, { color: colors.muted, maxWidth: 500 });
  write(formatDistance(result.totalDistance || 0), 990, 712, { size: 56, bold: true, align: 'right', maxWidth: 380 });
  write(progress.fromIcon, 90, 790, { size: 52 });
  write(progress.toIcon, 990, 790, { size: 52, align: 'right' });
  box(180, 760, 720, 22, 11, colors.tile);
  const gradient = ctx.createLinearGradient(180, 0, 900, 0);
  gradient.addColorStop(0, '#8059e8');
  gradient.addColorStop(1, '#ffab6b');
  box(180, 760, Math.max(22, 720 * progress.share), 22, 11, gradient);
  write(progress.text, size / 2, 842, { size: 28, color: colors.muted, align: 'center' });

  // Прокрутка
  box(50, 890, 980, 100, 32, colors.card);
  write(getLabel('scrollDistance'), 90, 951, { color: colors.muted, maxWidth: 500 });
  write(formatDistance(result.totalScroll || 0), 990, 955, { size: 46, bold: true, align: 'right', maxWidth: 380 });

  write('Chrome Web Store: MouseStat', size / 2, 1044, { size: 28, color: colors.muted, align: 'center' });

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

// Обработчик кнопки "Поделиться"
document.getElementById('shareBtn').addEventListener('click', async () => {
  const shareBtn = document.getElementById('shareBtn');
  // Пока картинка создается, повторные клики не принимаем
  shareBtn.disabled = true;

  try {
    // Генерируем изображение
    const blob = await generateShareImage();

    // Создаем файл для скачивания
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mousestat-stats-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Share error:', error);
    alert(chrome.i18n.getMessage('shareError'));
  } finally {
    shareBtn.disabled = false;
  }
});

// Обновление статистики при изменении в storage
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local') {
    loadStats();
  }
});

// Загрузка статистики при открытии popup
document.addEventListener('DOMContentLoaded', () => {
  initLocalization();
  loadStats();
  updateSpeed();
});

// Автоматическое обновление статистики каждую секунду (для live-обновления дистанции)
setInterval(loadStats, 1000);
