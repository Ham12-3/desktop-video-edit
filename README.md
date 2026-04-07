# AI Video Editor

A local desktop application that uses AI (Claude Code CLI) to translate natural language editing instructions into FFmpeg commands. Built with Electron, React, and Node.js. Supports multiple video/image files, AI-powered captions via Whisper, and comprehensive editing suggestions.

## Prerequisites

- **Node.js** v18 or later
- **Claude Code** installed and authenticated on your system

### Installing Claude Code

```bash
# Windows (PowerShell)
irm https://claude.ai/install.ps1 | iex

# macOS / Linux
curl -fsSL https://claude.ai/install.sh | bash
```

Then authenticate by running `claude` and following the prompts.

Verify it works:
```bash
claude -p "Say hello"
```

## Setup

1. **Install dependencies** (this also downloads the bundled FFmpeg binary):
   ```bash
   cd desktop-video-edit
   npm install
   ```

2. **Set up Whisper for transcription** (optional, for captions/filler word detection):
   ```bash
   npm run setup-whisper
   ```
   This downloads the whisper.cpp binary (~5MB) and tiny.en model (~31MB) to `vendor/whisper/`.

No `.env` file, API keys, or FFmpeg installation needed.

## Running the App

```bash
npm run dev
```

This starts the Webpack dev server and launches the Electron app.

## How to Use

1. Click **Connect to Claude Code** to verify the CLI is available.
2. Optionally click **Whisper** to check if transcription is ready.
3. Use the **Media Library** sidebar to add videos and images.
4. Select a file to preview it in the main player.
5. Type a natural language editing instruction or click a suggestion pill:
   - **Trim & Cut**: "Trim the first 5 seconds", "Keep only 00:10 to 00:30"
   - **Transform**: "Scale to 720p", "Rotate 90 degrees clockwise"
   - **Speed**: "Speed up 2x", "Reverse the video"
   - **Effects**: "Convert to grayscale", "Add a fade-in and fade-out"
   - **Audio**: "Extract audio as MP3", "Remove audio completely"
   - **Combine**: "Merge all videos sequentially", "Add image as watermark"
   - **Captions**: "Add captions to the video", "Detect and trim filler words"
6. Click **Edit Video**. For caption prompts, Whisper auto-transcribes first.
7. The edited video appears in the second player. Output is saved with `_edited` appended.

## Project Structure

```
desktop-video-edit/
├── scripts/
│   └── setup-whisper.js       # Downloads whisper binary + model
├── src/
│   ├── main/
│   │   ├── main.js            # Electron main process + IPC handlers
│   │   ├── preload.js         # Context bridge (renderer API)
│   │   ├── ai-bridge.js       # Claude CLI wrapper + FFmpeg execution
│   │   ├── claude-path.js     # Claude binary path resolver
│   │   └── whisper-bridge.js  # Whisper transcription pipeline
│   └── renderer/
│       ├── index.html
│       ├── index.jsx
│       ├── styles/globals.css
│       ├── data/
│       │   └── suggestions.js
│       └── components/
│           ├── App.jsx
│           ├── VideoPlayer.jsx
│           ├── MediaLibrary.jsx
│           ├── EditPanel.jsx
│           ├── SuggestionGrid.jsx
│           ├── ConnectButton.jsx
│           ├── WhisperButton.jsx
│           └── StatusBar.jsx
├── vendor/whisper/            # Downloaded by setup-whisper (gitignored)
├── package.json
├── webpack.renderer.config.js
├── tailwind.config.js
└── postcss.config.js
```

## Security

- FFmpeg commands must start with `ffmpeg` — shell operators are blocked
- FFmpeg is executed via `execFile` (no shell) to prevent injection
- 5-minute timeout on FFmpeg, 2-minute timeout on Claude CLI calls
- Electron uses context isolation with no Node integration in renderer
