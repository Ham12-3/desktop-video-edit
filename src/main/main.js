const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const { processVideoEdit } = require('./ai-bridge');
const { getClaudePath } = require('./claude-path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false, // Allow loading local file:// URLs for video/image preview
    },
    title: 'AI Video Editor',
    backgroundColor: '#0f172a',
  });

  const isDev = !app.isPackaged;
  if (isDev) {
    mainWindow.loadURL('http://localhost:9000').catch((err) => {
      console.error('[main] Failed to load dev URL:', err.message);
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error(`[main] Page failed to load: ${code} ${desc}`);
  });
}

app.whenReady().then(() => {
  console.log('[main] App ready, creating window...');
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// IPC: Open file dialog for multiple videos
ipcMain.handle('dialog:openVideos', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Video Files',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Video Files',
        extensions: [
          'mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'webm', 'mpeg', 'mpg', 'm4v',
        ],
      },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) return [];
  return result.filePaths;
});

// IPC: Open file dialog for multiple images
ipcMain.handle('dialog:openImages', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Image Files',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Image Files',
        extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'],
      },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) return [];
  return result.filePaths;
});

// IPC: Check if Claude CLI is reachable and authenticated
ipcMain.handle('claude:connect', async () => {
  console.log('[main] Attempting to connect to Claude Code...');

  let claudeBin;
  try {
    claudeBin = getClaudePath();
  } catch (err) {
    console.error('[main] Claude binary not found:', err.message);
    return { connected: false, error: err.message };
  }

  return new Promise((resolve) => {
    execFile(claudeBin, ['-p', 'Reply with exactly: CONNECTED'], {
      timeout: 30000,
    }, (error, stdout, stderr) => {
      if (error) {
        console.error('[main] Claude CLI error:', error.message);
        if (stderr) console.error('[main] stderr:', stderr);
        resolve({ connected: false, error: error.message });
      } else if (stdout && stdout.toLowerCase().includes('connected')) {
        console.log('[main] Claude Code connected successfully');
        resolve({ connected: true });
      } else {
        console.warn('[main] Unexpected Claude response:', stdout);
        resolve({ connected: false, error: `Unexpected response: ${stdout.slice(0, 200)}` });
      }
    });
  });
});

// IPC: Process a video edit request through the AI bridge
ipcMain.handle('video:edit', async (_event, { mediaFiles, prompt }) => {
  console.log('[main] Video edit requested:', { mediaFiles: mediaFiles.length, prompt });
  try {
    const result = await processVideoEdit(mediaFiles, prompt);
    console.log('[main] Edit complete:', result.outputPath);
    return result;
  } catch (err) {
    console.error('[main] Edit failed:', err.message);
    return { success: false, error: err.message };
  }
});
