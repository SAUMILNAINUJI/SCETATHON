import React, { useRef } from 'react';
import { Camera, X } from 'lucide-react';

export function PhotoUpload({ value, onChange, label = 'Upload Photo' }) {
  const inputRef = useRef(null);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 1280;
        let { width, height } = img;
        if (width > MAX || height > MAX) {
          if (width > height) {
            height = Math.round((height * MAX) / width);
            width = MAX;
          } else {
            width = Math.round((width * MAX) / height);
            height = MAX;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        onChange?.(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div>
      {label && <label className="block text-sm font-medium text-[#0F172A] mb-1.5">{label}</label>}
      {value ? (
        <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
          <img src={value} alt="Uploaded preview" className="w-full h-44 object-cover" />
          <button
            type="button"
            onClick={() => onChange?.('')}
            className="absolute top-2 right-2 min-w-[36px] min-h-[36px] rounded-full bg-slate-900/70 text-white flex items-center justify-center hover:bg-slate-900 cursor-pointer"
            aria-label="Remove photo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full min-h-[112px] rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#047857] bg-slate-50/60 hover:bg-emerald-50/30 flex flex-col items-center justify-center gap-2 text-slate-600 transition-colors cursor-pointer"
        >
          <Camera className="w-6 h-6 text-[#047857]" />
          <span className="text-sm font-medium">Tap to capture or upload photo</span>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        className="hidden"
      />
    </div>
  );
}
