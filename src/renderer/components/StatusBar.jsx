import React from 'react';

const statusStyles = {
  idle: 'text-slate-500',
  processing: 'text-amber-400',
  success: 'text-emerald-400',
  error: 'text-red-400',
};

const statusIcons = {
  idle: null,
  processing: (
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
  ),
  success: (
    <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
        clipRule="evenodd"
      />
    </svg>
  ),
  error: (
    <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
        clipRule="evenodd"
      />
    </svg>
  ),
};

export default function StatusBar({ status }) {
  if (status.type === 'idle' && !status.message) return null;

  return (
    <footer className="px-6 py-2.5 border-t border-slate-700 bg-slate-800/50">
      <div
        className={`flex items-center gap-2 text-xs font-medium ${statusStyles[status.type]}`}
      >
        {statusIcons[status.type]}
        <span className="truncate">{status.message}</span>
      </div>
    </footer>
  );
}
