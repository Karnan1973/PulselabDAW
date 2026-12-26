# Building PulseLab DAW `.exe` for Windows PC

Because the cloud preview runs in a Linux browser sandbox (without Windows or Wine), the `.exe` binary cannot be compiled directly inside the preview. Three ready-to-use options are included:

## Option 1: One-Click Local Windows Build (`build-windows.bat`)
1. Download/export this project folder to your Windows PC.
2. Install [Node.js LTS](https://nodejs.org/) (if not already installed).
3. Double-click **`build-windows.bat`**.
4. When finished, the `release\` folder opens automatically with:
   - **`PulseLab DAW Setup.exe`** (Windows installer with Start Menu & Desktop shortcuts)
   - **`PulseLab DAW.exe`** (portable standalone executable)

## Option 2: Automatic Cloud Build via GitHub Actions
1. Sync/push this project to a GitHub repository.
2. Open the **Actions** tab and run **Build Windows EXE** (it also runs automatically on push to `main`).
3. Download the **`PulseLab-DAW-Windows`** artifact containing the compiled `.exe` files from a real Windows runner — no local setup required.

## Option 3: Instant Standalone Install (No Build Required)
Open the app URL in **Microsoft Edge** or **Google Chrome** on Windows and click **Install App** in the top toolbar to install it as an offline desktop window with a Start Menu shortcut.

## Manual Command (PowerShell / CMD)
```bash
npm install
npm install -D electron electron-builder
npm run build:win
```
