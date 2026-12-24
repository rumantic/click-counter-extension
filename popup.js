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

// Полоска от последней пройденной вехи до следующей
function showProgress(distanceInPixels) {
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

  document.getElementById('goal-passed').textContent = passed?.icon ?? '🖱️';
  document.getElementById('goal-next').textContent = next?.icon ?? '🏆';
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

// Функция для генерации изображения статистики
async function generateShareImage() {
  try {
    // Получаем текущие данные из storage
    const result = await chrome.storage.local.get([
      'totalClicks', 
      'leftClicks', 
      'rightClicks', 
      'middleClicks',
      'totalDistance',
      'totalScroll'
    ]);

    // Создаем canvas для рисования
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    // Размеры изображения
    const width = 800;
    const height = 600;
    canvas.width = width;
    canvas.height = height;
    
    // Создаем градиентный фон
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#667eea');
    gradient.addColorStop(1, '#764ba2');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    
    // Добавляем белый прямоугольник для контента
    ctx.fillStyle = 'white';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 10;
    ctx.fillRect(40, 80, width - 80, height - 160);
    ctx.shadowColor = 'transparent';
    
    // Заголовок
    ctx.fillStyle = 'white';
    ctx.font = 'bold 48px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🖱️ MouseStat', width / 2, 55);
    
    // Подзаголовок
    ctx.font = '24px "Segoe UI", Arial, sans-serif';
    ctx.fillText(chrome.i18n.getMessage('shareTitle'), width / 2, 130);
    
    // Статистика
    ctx.fillStyle = '#333';
    ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    
    const stats = [
      { label: chrome.i18n.getMessage('totalClicks'), value: formatNumber(result.totalClicks || 0) },
      { label: chrome.i18n.getMessage('leftButton'), value: formatNumber(result.leftClicks || 0) },
      { label: chrome.i18n.getMessage('rightButton'), value: formatNumber(result.rightClicks || 0) },
      { label: chrome.i18n.getMessage('middleButton'), value: formatNumber(result.middleClicks || 0) },
      { label: chrome.i18n.getMessage('cursorDistance'), value: formatDistance(result.totalDistance || 0) },
      { label: chrome.i18n.getMessage('scrollDistance'), value: formatDistance(result.totalScroll || 0) }
    ];
    
    let y = 200;
    stats.forEach((stat, index) => {
      // Метка
      ctx.fillStyle = '#666';
      ctx.font = '18px "Segoe UI", Arial, sans-serif';
      ctx.fillText(stat.label, 80, y);
      
      // Значение
      ctx.fillStyle = index >= 4 ? '#764ba2' : '#667eea';
      ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(stat.value, width - 80, y);
      ctx.textAlign = 'left';
      
      y += 60;
    });
    
    // Футер
    ctx.fillStyle = 'white';
    ctx.font = '18px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Chrome Web Store: MouseStat', width / 2, height - 30);
    
    // Конвертируем canvas в blob
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/png');
    });
  } catch (error) {
    console.error('Error generating share image:', error);
    throw error;
  }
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
