# 🍯 Honey Jar

A private Android and web app for remembering the little things about your partner: favourite foods, gift ideas, important dates and, with their agreement, their cycle.

Everything is encrypted and stays on your phone. There is no account, no server and no tracking.

<p>
  <img src="docs/today.png" width="240" alt="Today screen with days together and upcoming dates">
  <img src="docs/cycle.png" width="240" alt="Cycle screen with the current phase">
  <img src="docs/people.png" width="240" alt="3D map of the people in her life">
  <img src="docs/wishlist.png" width="240" alt="Wishlist screen with gifts, places and things to do">
</p>

*Screenshots use made-up demo data.*

## Features

- **Food and favourites:** foods they love, avoid or are allergic to, plus likes, dislikes and sizes
- **Her people:** family, friends and pets on a 3D map, with couples and other connections, groups you can open, and search
- **Support notes:** what helps on a hard day and what to avoid, shown when they are needed
- **Question of the day:** 75 questions to ask, with the answers saved
- **Usual orders, little moments and big days:** how they take their coffee, memories that come back later, and a reminder to ask how it went
- **Special days:** a live countdown to New Year, Valentine's Day, 520 and Christmas, with gift ideas and calendar reminders
- **Wishlist:** gifts, places to go and things to do together
- **Dates:** birthday, days together, milestones and anniversaries, with reminders you can add to your phone's calendar
- **Cycle tracking (optional):** period history, estimated phases, common feelings in each phase and an estimated chance of pregnancy
- **Body measurements (optional):** weight, BMI, body fat and more, with trends and suggestions
- **Backups:** save an encrypted file and restore it on another phone
- **Works offline**

## Privacy and security

- Data is encrypted with AES-256-GCM, using a key protected by your passcode (PBKDF2, 600,000 rounds).
- The Android app asks for no permissions, not even internet access.
- The app locks when you return after more than a minute away.
- A recovery code lets you choose a new passcode if you forget it. Without the passcode or the code, the data can't be recovered.
- Calendar reminder files are not encrypted, because your calendar app has to read them.

## Built with

- JavaScript, HTML and CSS, with no frameworks or runtime dependencies
- Web Crypto API for encryption
- Service worker for offline use in the browser
- A small Java WebView app for Android
- Node.js test runner

## Getting started

You need [Node.js](https://nodejs.org) and Python 3.

```bash
git clone https://github.com/gogumaw/honey-jar.git
cd honey-jar
npm start
```

Open http://localhost:8080 and choose **Try it with made-up data** to look around.

Run the tests:

```bash
npm test
```

## Build the Android app

On Ubuntu, install the build tools:

```bash
sudo apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java default-jdk
```

Then build with your own signing key:

```bash
KEYSTORE=path/to/key.jks KEYPASS=your-password android/build.sh honey-jar.apk
```

The app needs Android 8.0 or later. Sign every update with the same key, or Android won't install it over the old version. Never commit the key or its password.

## Project structure

| Path | Purpose |
|---|---|
| `app.js` | Screens and forms |
| `core.js` | Dates, cycle estimates, encryption and calendar export |
| `body.js` | Body measurement calculations and suggestions |
| `clean.js` | Checks saved data and backups before they are used |
| `visuals.js` | Icons and illustrations |
| `map.js` | 3D people map, drawn on a canvas |
| `questions.js` | Question of the day list |
| `sw.js` | Offline support in the browser |
| `android/` | Android app and build script |
| `test/` | Automated tests |

## Disclaimer

Cycle, pregnancy and body results are estimates, not medical advice. Don't use them for contraception or medical decisions. Only track someone's cycle or body measurements with their agreement.
