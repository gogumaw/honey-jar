# Honey Jar

A private, offline app for remembering what matters to your partner: foods, likes, gift ideas, dates and, with their agreement, cycle tracking.

The app was first called Little Things. The internal ids (`little-things`, `app.littlethings`) keep that name on purpose: changing them would cut existing installs off from their saved data and backups.

- No account, server or analytics. Data is stored only in this browser, encrypted with AES-GCM using a key protected by your passcode (PBKDF2, 600,000 rounds).
- A recovery code, set up beforehand, lets you choose a new passcode if you forget it. Without the passcode or the code, the data cannot be recovered.
- Save a backup from Settings now and then. Backups are encrypted too, and open with the passcode or recovery code you had when you made them.
- Plain JavaScript with no dependencies. `npm test` runs the logic and encryption tests, `npm start` serves it at http://localhost:8080.

To install, host this folder on any https static host and open it on the phone. iPhone: Safari, Share, Add to Home Screen. Android: Chrome, menu, Install app. The host only serves the code; saved data never leaves the phone.

Set the day you got together to see days together and milestones. Reminders come from the phone's calendar: Dates, Add reminders to my calendar, saves an .ics file.

Likely fertile days are an optional calendar-method estimate, off by default.

Cycle dates are estimates and must not be used for contraception or medical decisions.

## Android app

`android/` wraps the same files in a small native app with no permissions, not even internet access. `android/build.sh` builds it with Ubuntu's packaged tools. Updates must be signed with the same key, or Android refuses to install them over the old version. Keep the key private and out of the repository.
