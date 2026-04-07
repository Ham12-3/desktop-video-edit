import React, { useRef, useEffect } from 'react';

export default function VideoPlayer({ label, src, placeholder }) {
  const videoRef = useRef(null);
  const isImage = src && /\.(png|jpe?g|gif|webp|svg)/i.test(src.split('?')[0]);

  useEffect(() => {
    if (videoRef.current && src && !isImage) {
      videoRef.current.load();
    }
  }, [src, isImage]);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </span>
      <div className="relative aspect-video bg-slate-800 rounded-lg overflow-hidden border border-slate-700">
        {!src ? (
          <div className="absolute inset-0 flex items-center justify-center text-slate-500 text-sm">
            {placeholder || 'No video'}
          </div>
        ) : isImage ? (
          <img
            src={src}
            alt={label}
            className="w-full h-full object-contain"
          />
        ) : (
          <video
            ref={videoRef}
            className="w-full h-full object-contain"
            controls
            src={src}
          />
        )}
      </div>
    </div>
  );
}
