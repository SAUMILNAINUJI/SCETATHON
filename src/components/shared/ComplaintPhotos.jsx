import React, { useState } from 'react';
import { Modal } from '../ui/Modal';

export function ComplaintPhotos({ beforePhotoUrl, afterPhotoUrl, status }) {
  const [enlarged, setEnlarged] = useState('');
  const isResolved = status === 'resolved' || status === 'verified' || status === 'closed';

  if (!beforePhotoUrl && !afterPhotoUrl && isResolved) return null;

  return (
    <>
      <div className={`grid gap-3 ${beforePhotoUrl ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {beforePhotoUrl && (
          <div>
            <p className="text-[11px] font-medium text-slate-500 mb-1">Before</p>
            <img
              src={beforePhotoUrl}
              alt="Before"
              onClick={() => setEnlarged(beforePhotoUrl)}
              className="w-full h-32 object-cover rounded-xl border border-slate-200 cursor-pointer hover:opacity-90"
            />
          </div>
        )}

        <div>
          <p className="text-[11px] font-medium text-slate-500 mb-1">After</p>
          {afterPhotoUrl ? (
            <img
              src={afterPhotoUrl}
              alt="After"
              onClick={() => setEnlarged(afterPhotoUrl)}
              className="w-full h-32 object-cover rounded-xl border border-slate-200 cursor-pointer hover:opacity-90"
            />
          ) : (
            <div className="w-full h-32 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
              After photo pending
            </div>
          )}
        </div>
      </div>

      <Modal open={Boolean(enlarged)} onClose={() => setEnlarged('')} title="Photo Preview" maxWidth="max-w-2xl">
        {enlarged && <img src={enlarged} alt="Enlarged" className="w-full max-h-[70vh] object-contain rounded-xl" />}
      </Modal>
    </>
  );
}
