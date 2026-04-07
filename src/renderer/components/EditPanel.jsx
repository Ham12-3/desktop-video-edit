import React, { useState } from 'react';
import SuggestionGrid from './SuggestionGrid';

export default function EditPanel({ onEdit, processing }) {
  const [prompt, setPrompt] = useState('');
  const [selectedSuggestions, setSelectedSuggestions] = useState(new Set());

  const handleSubmit = (e) => {
    e.preventDefault();
    if (prompt.trim() && !processing) {
      onEdit(prompt);
    }
  };

  const handleSuggestionToggle = (suggestion) => {
    setSelectedSuggestions((prev) => {
      const next = new Set(prev);
      if (next.has(suggestion)) {
        next.delete(suggestion);
      } else {
        next.add(suggestion);
      }

      // Rebuild prompt from selected suggestions + any custom text the user typed
      // that isn't part of a suggestion
      const parts = Array.from(next);
      setPrompt(parts.join(', '));
      return next;
    });
  };

  const handlePromptChange = (e) => {
    setPrompt(e.target.value);
    // If user manually clears the input, clear selections too
    if (e.target.value === '') {
      setSelectedSuggestions(new Set());
    }
  };

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="prompt"
            className="block text-sm font-medium text-slate-300 mb-2"
          >
            Describe your edit
            {selectedSuggestions.size > 0 && (
              <span className="ml-2 text-xs text-violet-400 font-normal">
                ({selectedSuggestions.size} selected)
              </span>
            )}
          </label>
          <div className="flex gap-3">
            <input
              id="prompt"
              type="text"
              value={prompt}
              onChange={handlePromptChange}
              placeholder='Click suggestions below or type your own edit...'
              disabled={processing}
              className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-2.5 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <button
              type="submit"
              disabled={processing || !prompt.trim()}
              className="px-6 py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg font-medium text-sm transition-colors disabled:cursor-not-allowed flex items-center gap-2"
            >
              {processing ? (
                <>
                  <Spinner />
                  Processing...
                </>
              ) : (
                'Edit Video'
              )}
            </button>
          </div>
        </div>

        {!processing && (
          <SuggestionGrid
            onToggle={handleSuggestionToggle}
            selected={selectedSuggestions}
            disabled={processing}
          />
        )}
      </form>
    </div>
  );
}

function Spinner() {
  return (
    <svg
      className="animate-spin h-4 w-4"
      xmlns="http://www.w3.org/2000/svg"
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
  );
}
