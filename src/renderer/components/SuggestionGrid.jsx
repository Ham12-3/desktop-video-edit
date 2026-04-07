import React, { useState } from 'react';
import { suggestionCategories } from '../data/suggestions';

export default function SuggestionGrid({ onToggle, selected, disabled }) {
  const [openCategories, setOpenCategories] = useState(
    new Set(suggestionCategories.slice(0, 3).map((c) => c.name))
  );

  const toggleCategory = (name) => {
    setOpenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  };

  return (
    <div className="space-y-2">
      {suggestionCategories.map((cat) => {
        const isOpen = openCategories.has(cat.name);
        return (
          <div key={cat.name}>
            <button
              type="button"
              onClick={() => toggleCategory(cat.name)}
              className="flex items-center gap-2 w-full text-left py-1"
            >
              <svg
                className={`w-3 h-3 text-slate-500 transition-transform ${
                  isOpen ? 'rotate-90' : ''
                }`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {cat.name}
              </span>
            </button>

            {isOpen && (
              <div className="flex flex-wrap gap-1.5 pl-5 pt-1 pb-1">
                {cat.suggestions.map((s) => {
                  const isSelected = selected.has(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={disabled}
                      onClick={() => onToggle(s)}
                      className={`px-3 py-1 text-xs rounded-full border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-violet-600/30 border-violet-500 text-violet-300'
                          : 'border-slate-600 text-slate-400 hover:text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
