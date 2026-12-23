# myDRE BastClip `v2.0.0`

**One-way copy/paste (local → remote) for myDRE Azure Bastion web sessions.**

Azure Bastion sessions allow for two-way copy-paste and is therefore disabled. We understand that you want to be able to copy-paste instructions, scripts and snippets from your local environment to a myDRE VM. **myDRE BastClip** lets you safely paste text or commands from your computer into your remote myDRE VM by "*typing*" them into the Bastion browser tab — strictly **one-way** (local to remote only).

---

## How to Install (No coding tools needed)

### Step 1: Download & Unzip

1. Download the ZIP for your browser:
   - **Chrome / Microsoft Edge:** [**Download mydre-bastclip-chrome.zip**](https://github.com/flow4u/mydre-bastclip/raw/main/dist/mydre-bastclip-chrome.zip)
   - **Firefox:** [**Download mydre-bastclip-firefox.zip**](https://github.com/flow4u/mydre-bastclip/raw/main/dist/mydre-bastclip-firefox.zip)
   - **Safari (macOS):** Build the native macOS wrapper app from source with `npm run build:safari` (no Xcode required; only macOS Command Line Tools), or download [**mydre-bastclip-safari.zip**](https://github.com/flow4u/mydre-bastclip/raw/main/dist/mydre-bastclip-safari.zip) to load as a temporary extension.
2. Unzip the downloaded file into a **permanent folder** on your computer — for example:
   - **Windows:** `C:\Users\<your-name>\Documents\myDRE-BastClip`
   - **macOS / Linux:** `~/Documents/myDRE-BastClip`

> **Important:** Keep this folder where you put it! Your browser loads the extension directly from this folder, so moving or deleting it will remove the extension.

### Step 2: Add to Your Browser

#### Chrome / Microsoft Edge

1. Open `chrome://extensions` (in Edge: `edge://extensions`).
2. Turn on **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked**.
4. Select the `myDRE-BastClip` folder you just unzipped.
5. Pin **myDRE BastClip** to your toolbar (puzzle-piece icon → pin) for easy access.

#### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Open the `myDRE-BastClip` folder you unzipped and select `manifest.json`.

> **Note for Firefox:** Temporary add-ons stay loaded until you restart Firefox.

#### Safari (macOS)

1. Run `npm run build:safari` to build `dist/safari-app/myDRE BastClip.app` (optionally drag it to `/Applications` and open it once).
2. In Safari, open **Settings → Advanced** and enable **Show features for web developers**.
3. In the menu bar, click **Develop → Allow Unsigned Extensions** (needed for locally signed builds; Safari resets this when quit). Alternatively, load the unzipped `dist/safari/` folder directly via **Develop → Add Temporary Extension…**.
4. Open **Safari → Settings → Extensions**, enable **myDRE BastClip**, and grant permission for `bastion.azure.com`.
5. On macOS Safari, press `Ctrl+Shift+Y` to open the popup and `Ctrl+Shift+X` to stop typing.

---

## How to Use

1. Open your **myDRE Azure Bastion** session in your browser *(make sure the session keyboard layout is set to **en-US**)*.
2. Copy the text you want to send on your local computer (`Ctrl+C` / `Cmd+C`).
3. Click the **myDRE BastClip** icon in your toolbar (or press `Ctrl+Shift+Y` / `Cmd+Shift+Y`).
4. Pick your mode:
   - **Terminal block** — best for Linux shells (pastes everything at the prompt without running until you press Enter).
   - **Line by line** — best for Windows, PowerShell, or text editors.
5. Click **Type into session** (or press `Ctrl+Enter`).
6. Need to cancel mid-paste? Press `Alt+Shift+X` at any time.

### Handy Features

- **One-click typing:** Check **Direct-type on next icon click** to paste straight into your Bastion session the next time you click the icon.
- **Auto-show panel:** Check **Auto-show floating panel** to automatically show a compact, draggable paste box whenever a Bastion session opens.
- **Right-click Settings:** Right-click the extension icon at any time to toggle options or open **Settings…** (speed presets, delays, character limit, allowed hosts).

---

## For Developers / Advanced Users

### Clone & Build from Source

Requires [Node.js](https://nodejs.org/) (v18+).

```bash
git clone https://github.com/flow4u/mydre-bastclip.git
cd mydre-bastclip
npm run build
```

`npm run build` runs `build.mjs` and regenerates the ready-to-load `dist/chrome/`, `dist/firefox/`, and `dist/safari/` folders from `src/`, `assets/`, and `manifests/`. Run `npm run build:safari` to also compile and ad-hoc sign `dist/safari-app/myDRE BastClip.app` (requires macOS Command Line Tools, no Xcode).

### Project Structure

```text
├── assets/          # Extension icons (16, 48, 128 px)
├── dist/            # Pre-built Chrome, Firefox & Safari packages (ready to load)
├── manifests/       # Browser-specific MV3 manifests (chrome.json, firefox.json, safari.json)
├── safari/          # Native macOS wrapper app, Swift handler, plists & build script
├── src/             # Shared extension source (background, popup, options, panels)
├── build.mjs        # Zero-dependency build script
└── package.json
```

---

## Credits

Based on original work by anDREa dev-team.
