import React, { useState } from 'react';
import VideoPlayer from './VideoPlayer';
import MediaLibrary from './MediaLibrary';
import EditPanel from './EditPanel';
import StatusBar from './StatusBar';
import ConnectButton from './ConnectButton';

let nextId = 1;

export default function App() {
  const [mediaFiles, setMediaFiles] = useState([]);
  const [selectedMediaId, setSelectedMediaId] = useState(null);
  const [editedSrc, setEditedSrc] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState({ type: 'idle', message: '' });
  const [claudeStatus, setClaudeStatus] = useState('disconnected');

  // Derived state
  const selectedMedia = mediaFiles.find((f) => f.id === selectedMediaId) || null;
  const isConnected = claudeStatus === 'connected';

  const handleConnect = async () => {
    setClaudeStatus('connecting');
    setStatus({ type: 'processing', message: 'Connecting to Claude Code...' });
    try {
      const result = await window.electronAPI.connectClaude();
      if (result.connected) {
        setClaudeStatus('connected');
        setStatus({ type: 'success', message: 'Claude Code connected — all tools ready.' });
      } else {
        setClaudeStatus('error');
        setStatus({ type: 'error', message: `Connection failed: ${result.error}` });
      }
    } catch (err) {
      setClaudeStatus('error');
      setStatus({ type: 'error', message: `Connection failed: ${err.message}` });
    }
  };

  const addMediaFiles = (filePaths, type) => {
    const newFiles = filePaths.map((fp) => ({
      id: `media-${nextId++}`,
      filePath: fp,
      src: `file://${fp}`,
      name: fp.split(/[/\\]/).pop(),
      type,
    }));
    setMediaFiles((prev) => [...prev, ...newFiles]);
    if (!selectedMediaId && newFiles.length > 0) {
      setSelectedMediaId(newFiles[0].id);
    }
    setStatus({
      type: 'success',
      message: `Added ${newFiles.length} ${type} file${newFiles.length > 1 ? 's' : ''}.`,
    });
  };

  const handleAddVideos = async () => {
    const paths = await window.electronAPI.openVideosDialog();
    if (paths.length > 0) addMediaFiles(paths, 'video');
  };

  const handleAddImages = async () => {
    const paths = await window.electronAPI.openImagesDialog();
    if (paths.length > 0) addMediaFiles(paths, 'image');
  };

  const handleRemoveMedia = (id) => {
    setMediaFiles((prev) => prev.filter((f) => f.id !== id));
    if (selectedMediaId === id) {
      const remaining = mediaFiles.filter((f) => f.id !== id);
      setSelectedMediaId(remaining.length > 0 ? remaining[0].id : null);
    }
  };

  const handleReorderMedia = (fromIdx, toIdx) => {
    setMediaFiles((prev) => {
      const next = [...prev];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      return next;
    });
  };

  const handleEdit = async (prompt) => {
    if (mediaFiles.length === 0 || !prompt.trim()) return;

    setProcessing(true);
    setEditedSrc(null);
    setStatus({ type: 'processing', message: 'Claude Code is working on your edit...' });

    try {
      const result = await window.electronAPI.editVideo(mediaFiles, prompt);
      if (result.success) {
        setEditedSrc(`file://${result.outputPath}?t=${Date.now()}`);
        setStatus({
          type: 'success',
          message: `Edit complete! Saved to: ${result.outputPath}`,
        });
      } else {
        setStatus({ type: 'error', message: result.error });
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.message });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-slate-700 bg-slate-800/50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-violet-600 flex items-center justify-center font-bold text-sm">
            AI
          </div>
          <h1 className="text-lg font-semibold tracking-tight">
            AI Video Editor
          </h1>
        </div>
        <ConnectButton status={claudeStatus} onConnect={handleConnect} />
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {isConnected && (
          <aside className="w-64 shrink-0 border-r border-slate-700 bg-slate-800/30">
            <MediaLibrary
              mediaFiles={mediaFiles}
              selectedMediaId={selectedMediaId}
              onSelect={setSelectedMediaId}
              onAddVideos={handleAddVideos}
              onAddImages={handleAddImages}
              onRemove={handleRemoveMedia}
              onReorder={handleReorderMedia}
            />
          </aside>
        )}

        <main className="flex-1 overflow-auto p-6">
          {!isConnected ? (
            <DisconnectedState claudeStatus={claudeStatus} onConnect={handleConnect} />
          ) : mediaFiles.length === 0 ? (
            <EmptyState onAddVideos={handleAddVideos} onAddImages={handleAddImages} />
          ) : (
            <div className="max-w-4xl mx-auto space-y-6">
              <VideoPlayer
                label="Original"
                src={selectedMedia?.src}
                placeholder="Select a file from the media library"
              />
              <VideoPlayer
                label="Edited"
                src={editedSrc}
                placeholder="Your edited video will appear here"
              />
              <EditPanel onEdit={handleEdit} processing={processing} />
            </div>
          )}
        </main>
      </div>

      <StatusBar status={status} />
    </div>
  );
}

function DisconnectedState({ claudeStatus, onConnect }) {
  const isConnecting = claudeStatus === 'connecting';
  const isError = claudeStatus === 'error';

  return (
    <div className="flex flex-col items-center justify-center h-full text-center">
      <div className="w-20 h-20 rounded-2xl bg-slate-800 border-2 border-dashed border-slate-600 flex items-center justify-center mb-6">
        <svg className="w-10 h-10 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
        </svg>
      </div>
      <h2 className="text-xl font-semibold mb-2">Connect to Claude Code</h2>
      <p className="text-slate-400 mb-6 max-w-md">
        This app uses Claude Code as its AI engine. Claude Code has access to FFmpeg,
        Whisper, and other tools to handle any video editing task autonomously.
      </p>
      {isError && (
        <p className="text-red-400 text-sm mb-4 max-w-md">
          Could not reach Claude Code. Make sure it's installed and authenticated.
        </p>
      )}
      <button
        onClick={onConnect}
        disabled={isConnecting}
        className="px-6 py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg font-medium transition-colors flex items-center gap-2"
      >
        {isConnecting ? (
          <>
            <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Connecting...
          </>
        ) : isError ? (
          'Retry Connection'
        ) : (
          'Connect to Claude Code'
        )}
      </button>
    </div>
  );
}

function EmptyState({ onAddVideos, onAddImages }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center">
      <div className="w-20 h-20 rounded-2xl bg-slate-800 border-2 border-dashed border-slate-600 flex items-center justify-center mb-6">
        <svg className="w-10 h-10 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      </div>
      <h2 className="text-xl font-semibold mb-2">No media files</h2>
      <p className="text-slate-400 mb-6 max-w-md">
        Add video or image files to your media library. You can then use natural
        language to describe any edit — Claude Code will handle the rest.
      </p>
      <div className="flex gap-3">
        <button
          onClick={onAddVideos}
          className="px-6 py-2.5 bg-violet-600 hover:bg-violet-500 rounded-lg font-medium transition-colors"
        >
          Add Videos
        </button>
        <button
          onClick={onAddImages}
          className="px-6 py-2.5 bg-slate-700 hover:bg-slate-600 border border-slate-600 rounded-lg font-medium transition-colors"
        >
          Add Images
        </button>
      </div>
    </div>
  );
}
