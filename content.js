// Переменные для отслеживания позиции мыши
let lastX = null;
let lastY = null;

// Ещё не сохранённые приращения счётчиков: { ключ в storage: значение }
let pending = {};
let saveTimer = null;
let isSaving = false;

// Пробег курсора с момента загрузки страницы: по нему popup считает скорость
let odometer = 0;

// Задержка перед записью накопленных дистанций
const SAVE_DELAY_MS = 2000;

// Кнопка мыши (event.button) -> счётчик
const BUTTON_KEYS = ['leftClicks', 'middleClicks', 'rightClicks'];

// Позволяет снять все обработчики разом
const listeners = new AbortController();

// После обновления или удаления расширения старый скрипт остаётся на странице,
// но обращаться к chrome.storage уже не может
function isExtensionAlive() {
  if (chrome.runtime?.id) {
    return true;
  }
  listeners.abort();
  clearTimeout(saveTimer);
  return false;
}

// Накапливаем приращение в памяти
function add(key, value) {
  pending[key] = (pending[key] || 0) + value;
}

// Таймер заводится, только когда есть что сохранять
function scheduleSave() {
  if (saveTimer === null) {
    saveTimer = setTimeout(save, SAVE_DELAY_MS);
  }
}

// Функция для сохранения накопленных данных в storage
function save() {
  clearTimeout(saveTimer);
  saveTimer = null;

  // Пока идёт запись, новые приращения копятся и уйдут следующей порцией
  if (isSaving || !isExtensionAlive()) {
    return;
  }

  const batch = pending;
  const keys = Object.keys(batch);
  if (keys.length === 0) {
    return;
  }
  pending = {};
  isSaving = true;

  chrome.storage.local.get(keys, (result) => {
    const updated = {};
    for (const key of keys) {
      updated[key] = (result[key] || 0) + batch[key];
    }
    chrome.storage.local.set(updated, () => {
      isSaving = false;
      // Клики, случившиеся во время записи, сохраняем без задержки
      if (pending.totalClicks) {
        save();
      } else if (Object.keys(pending).length > 0) {
        scheduleSave();
      }
    });
  });
}

// Отвечаем popup: подсчет на странице идет, пробег курсора такой-то
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message === 'ping') {
    sendResponse(odometer);
  }
});

// Отслеживание прокрутки колесиком мыши
document.addEventListener('wheel', (event) => {
  // event.deltaY - величина прокрутки по вертикали в пикселях
  // event.deltaX - величина прокрутки по горизонтали в пикселях
  const scrollDistance = Math.abs(event.deltaY) + Math.abs(event.deltaX);

  if (scrollDistance > 0) {
    add('totalScroll', scrollDistance);
    scheduleSave();
  }
}, { passive: true, signal: listeners.signal });

// Отслеживание движения мыши для подсчета дистанции
document.addEventListener('mousemove', (event) => {
  if (lastX !== null && lastY !== null) {
    // Вычисляем расстояние по теореме Пифагора
    const distance = Math.hypot(event.clientX - lastX, event.clientY - lastY);

    if (distance > 0) {
      odometer += distance;
      add('totalDistance', distance);
      scheduleSave();
    }
  }

  lastX = event.clientX;
  lastY = event.clientY;
}, { passive: true, signal: listeners.signal });

// Забываем позицию, чтобы не засчитать «прыжок» курсора
function forgetPosition() {
  lastX = null;
  lastY = null;
}

// Курсор ушёл из окна (relatedTarget пуст) или во фрейм, где движения не видны
document.addEventListener('mouseout', (event) => {
  const target = event.relatedTarget;
  if (!target || target.tagName === 'IFRAME' || target.tagName === 'FRAME') {
    forgetPosition();
  }
}, { passive: true, signal: listeners.signal });

// Клики записываем сразу: клик по ссылке может тут же закрыть страницу
document.addEventListener('mousedown', (event) => {
  add('totalClicks', 1);

  const buttonKey = BUTTON_KEYS[event.button];
  if (buttonKey) {
    add(buttonKey, 1);
  }

  save();
}, { capture: true, signal: listeners.signal });

// Сохраняем, когда вкладка скрывается (переключение, переход, закрытие)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    forgetPosition();
    save();
  }
}, { signal: listeners.signal });
