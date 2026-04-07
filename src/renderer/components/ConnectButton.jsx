import React from 'react';

export default function ConnectButton({ status, onConnect }) {
  const isConnecting = status === 'connecting';
  const isConnected = status === 'connected';

  return (
    <button
      onClick={onConnect}
      disabled={isConnecting || isConnected}
      className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
        isConnected
          ? 'bg-emerald-600/20 border border-emerald-500/50 text-emerald-400 cursor-default'
          : isConnecting
          ? 'bg-slate-700 border border-slate-600 text-slate-400 cursor-wait'
          : 'bg-violet-600 hover:bg-violet-500 border border-violet-500 text-white'
      }`}
    >
      {/* Status dot */}
      <span
        className={`w-2 h-2 rounded-full ${
          isConnected
            ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]'
            : isConnecting
            ? 'bg-amber-400 animate-pulse'
            : 'bg-slate-400'
        }`}
      />

      {isConnecting && (
        <svg
          className="animate-spin h-3.5 w-3.5"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      )}

      {isConnected
        ? 'Claude Connected'
        : isConnecting
        ? 'Connecting...'
        : 'Connect to Claude Code'}
    </button>
  );
}
