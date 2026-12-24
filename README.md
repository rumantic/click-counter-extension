# MouseStat — mouse click counter and cursor speed tracker for Chrome

[![Latest release](https://img.shields.io/github/v/release/rumantic/click-counter-extension)](https://github.com/rumantic/click-counter-extension/releases/latest)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-6a48d0)
![Languages: 22](https://img.shields.io/badge/languages-22-6a48d0)

MouseStat is a free Chrome extension that counts your mouse clicks, measures how far your cursor and scroll wheel travel, and shows how fast your mouse is moving right now. All data stays on your computer.

**[📥 Install from the Chrome Web Store](https://chromewebstore.google.com/detail/mousestat/gbikpfclbjckpkmmifjfjddifhgokkbc)** · [Latest release](https://github.com/rumantic/click-counter-extension/releases/latest) · [Privacy policy](PRIVACY_POLICY.md) · [Описание на русском](#-по-русски)

![MouseStat: mouse statistics popup with cursor speedometer](screenshots/promo-large-en.png)

## Features

- 🖱️ **Click counter** — total, left, middle and right button clicks
- ⚡ **Live cursor speedometer** — are you a snail, a tortoise, a penguin, a hedgehog or a real mouse?
- 📏 **Cursor distance tracker** — with goals from the length of a bus to the orbit of the ISS
- 🎡 **Scroll distance** — how far you have scrolled
- 📤 **Share** — save your statistics as a picture
- 🌗 Light and dark theme
- 🌍 Interface in 22 languages
- 🔒 No accounts, no servers, no analytics: the only permission is `storage`

| Cursor speed | Goals and dark theme | Share your stats |
|---|---|---|
| ![Cursor speedometer](screenshots/en-1-speed.png) | ![Click and distance statistics, dark theme](screenshots/en-2-goals.png) | ![Shareable statistics picture](screenshots/en-3-share.png) |

## Install from source

1. Download the [latest release](https://github.com/rumantic/click-counter-extension/releases/latest) and unpack it, or clone this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder.
4. Reload the tabs that were already open (F5), so that counting starts in them.

## FAQ

**Does it slow down the browser?** It is built to be light: mouse movement is summed in memory and saved at most once every two seconds, clicks are saved immediately, and the speed is measured only while the popup is open.

**Which pages are not counted?** Chrome does not let extensions run on its own pages (`chrome://…`) or in the Chrome Web Store. Events inside embedded frames are not counted either.

**How are centimetres calculated?** 96 CSS pixels are treated as one inch (2.54 cm), so distances and speed are approximate.

## Development

Plain JavaScript, HTML and CSS, Manifest V3, no dependencies and no build step.

| File | Purpose |
|---|---|
| `content.js` | counts clicks, movement and scrolling on web pages |
| `popup.html`, `popup.css`, `popup.js` | the popup: speedometer, statistics, share picture |
| `settings.html`, `settings.js` | settings and data removal |
| `_locales/` | translations |
| `build_extension.py` | builds the ZIP for the Chrome Web Store: `python build_extension.py` |

## 🇷🇺 По-русски

**MouseStat** — бесплатное расширение для Chrome: счётчик кликов мыши, пробег курсора и колёсика, скорость мыши в реальном времени. Все данные хранятся только на вашем компьютере.

- подсчёт кликов левой, средней и правой кнопкой
- спидометр курсора: улитка, черепаха, пингвин, ежик или мышь
- пройденный курсором путь с целями — от автобуса до орбиты МКС
- картинка со статистикой по кнопке «Поделиться»

[Установить из Chrome Web Store](https://chromewebstore.google.com/detail/mousestat/gbikpfclbjckpkmmifjfjddifhgokkbc)

## Documentation in other languages

[English](docs/README_en.md) · [Русский](docs/README_ru.md) · [العربية](docs/README_ar.md) · [Tiếng Việt](docs/README_vi.md) · [Ελληνικά](docs/README_el.md) · [Bahasa Indonesia](docs/README_id.md) · [Español](docs/README_es.md) · [Italiano](docs/README_it.md) · [简体中文](docs/README_zh_CN.md) · [한국어](docs/README_ko.md) · [Deutsch](docs/README_de.md) · [Nederlands](docs/README_nl.md) · [Polski](docs/README_pl.md) · [Português (Brasil)](docs/README_pt_BR.md) · [ไทย](docs/README_th.md) · [Türkçe](docs/README_tr.md) · [Українська](docs/README_uk.md) · [Français](docs/README_fr.md) · [हिन्दी](docs/README_hi.md) · [Čeština](docs/README_cs.md) · [Svenska](docs/README_sv.md) · [日本語](docs/README_ja.md)
