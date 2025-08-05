import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useStore } from '@/store/useStore';

export const ReferenceImage: React.FC = () => {
  const { referenceImage, setReferenceImage } = useStore();
  
  const { isOver, setNodeRef } = useDroppable({
    id: 'reference-image-drop',
  });
  
  const dropAreaStyle = isOver
    ? 'border-green-500 bg-green-500/10'
    : 'border-gray-600';
  
  if (!referenceImage) {
    return (
      <div
        ref={setNodeRef}
        className={`border-2 border-dashed ${dropAreaStyle} rounded-lg p-8 text-center transition-colors`}
      >
        <p className="text-gray-400 mb-2">No reference image selected</p>
        <p className="text-sm text-gray-500">
          Select an image from Explorer or drag from Queue
        </p>
        {isOver && (
          <p className="text-sm text-green-400 mt-2">Drop here to set as reference</p>
        )}
      </div>
    );
  }
  
  return (
    <div className="space-y-4">
      <div
        ref={setNodeRef}
        className={`relative group border-2 border-dashed ${dropAreaStyle} rounded-lg p-1 transition-colors`}
      >
        <img
          src={`/images/${encodeURIComponent(referenceImage)}`}
          alt="Reference"
          className="w-full h-48 object-contain bg-dark-bg rounded"
        />
        
        {/* Remove button */}
        <button
          className="absolute top-2 right-2 px-2 py-1 bg-red-600 hover:bg-red-700 rounded text-sm opacity-0 group-hover:opacity-100 transition-opacity"
          onClick={() => setReferenceImage(null)}
        >
          Remove
        </button>
        
        {isOver && (
          <div className="absolute inset-0 bg-green-500/20 rounded flex items-center justify-center">
            <p className="text-green-400 font-medium">Replace reference image</p>
          </div>
        )}
      </div>
      
      <div className="text-sm">
        <p className="text-gray-400 truncate">
          {referenceImage.split('/').pop()}
        </p>
        <p className="text-xs text-gray-500 mt-1">
          Reference image parameters will be used as base for new generations
        </p>
      </div>
    </div>
  );
};