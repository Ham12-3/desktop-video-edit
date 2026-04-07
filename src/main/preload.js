const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openVideosDialog: () => ipcRenderer.invoke('dialog:openVideos'),
  openImagesDialog: () => ipcRenderer.invoke('dialog:openImages'),
  editVideo: (mediaFiles, prompt) =>
    ipcRenderer.invoke('video:edit', { mediaFiles, prompt }),
  connectClaude: () => ipcRenderer.invoke('claude:connect'),
});
