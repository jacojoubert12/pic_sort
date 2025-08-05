import React, { useState } from 'react';
import { useStore } from '@/store/useStore';
import type { QueueItem, GenerationParams } from '@/types';

interface QueueItemEditorProps {
  item: QueueItem;
}

export const QueueItemEditor: React.FC<QueueItemEditorProps> = ({ item }) => {
  const { updateQueueItem, referenceImage } = useStore();
  const [params, setParams] = useState<Partial<GenerationParams>>(item.customParams || {});
  const [enableImg2Img, setEnableImg2Img] = useState<boolean>(
    !!(item.referenceImage || referenceImage || params.init_images)
  );
  
  const handleUpdate = (field: keyof GenerationParams, value: any) => {
    const newParams = { ...params, [field]: value };
    setParams(newParams);
    updateQueueItem(item.id, { customParams: newParams });
  };
  
  return (
    <div className="space-y-3">
      {/* Prompt */}
      <div>
        <label className="block text-sm font-medium mb-1">Prompt</label>
        <textarea
          className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
          rows={3}
          value={params.prompt || ''}
          onChange={(e) => handleUpdate('prompt', e.target.value)}
          placeholder="Additional prompts to append..."
        />
      </div>
      
      {/* Negative Prompt */}
      <div>
        <label className="block text-sm font-medium mb-1">Negative Prompt</label>
        <textarea
          className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
          rows={2}
          value={params.negative_prompt || ''}
          onChange={(e) => handleUpdate('negative_prompt', e.target.value)}
          placeholder="Additional negative prompts..."
        />
      </div>
      
      {/* Generation Parameters */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium mb-1">Steps</label>
          <input
            type="number"
            className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
            value={params.steps || ''}
            onChange={(e) => handleUpdate('steps', parseInt(e.target.value))}
            placeholder="Default"
            min={1}
            max={150}
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-1">CFG Scale</label>
          <input
            type="number"
            className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
            value={params.cfg_scale || ''}
            onChange={(e) => handleUpdate('cfg_scale', parseFloat(e.target.value))}
            placeholder="Default"
            min={1}
            max={30}
            step={0.5}
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-1">Width</label>
          <input
            type="number"
            className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
            value={params.width || ''}
            onChange={(e) => handleUpdate('width', parseInt(e.target.value))}
            placeholder="Default"
            min={64}
            max={2048}
            step={64}
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-1">Height</label>
          <input
            type="number"
            className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
            value={params.height || ''}
            onChange={(e) => handleUpdate('height', parseInt(e.target.value))}
            placeholder="Default"
            min={64}
            max={2048}
            step={64}
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-1">Sampler</label>
          <select
            className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
            value={params.sampler_name || ''}
            onChange={(e) => handleUpdate('sampler_name', e.target.value)}
          >
            <option value="">Default</option>
            <option value="Euler">Euler</option>
            <option value="Euler a">Euler a</option>
            <option value="DPM++ 2M Karras">DPM++ 2M Karras</option>
            <option value="DPM++ SDE Karras">DPM++ SDE Karras</option>
            <option value="DPM++ 2M SDE Karras">DPM++ 2M SDE Karras</option>
            <option value="DDIM">DDIM</option>
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-1">Seed</label>
          <input
            type="number"
            className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
            value={params.seed || ''}
            onChange={(e) => handleUpdate('seed', parseInt(e.target.value))}
            placeholder="-1 (Random)"
          />
        </div>
        
        {(item.referenceImage || params.init_images) && (
          <div>
            <label className="block text-sm font-medium mb-1">Denoising Strength</label>
            <input
              type="number"
              className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500 text-sm"
              value={params.denoising_strength || 0.75}
              onChange={(e) => handleUpdate('denoising_strength', parseFloat(e.target.value))}
              min={0}
              max={1}
              step={0.05}
            />
          </div>
        )}
      </div>
      
      {/* Img2Img Settings */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id={`img2img-${item.id}`}
            checked={enableImg2Img}
            onChange={(e) => {
              setEnableImg2Img(e.target.checked);
              if (!e.target.checked) {
                // Clear reference image if disabling img2img
                updateQueueItem(item.id, { referenceImage: undefined });
              }
            }}
            className="rounded"
          />
          <label htmlFor={`img2img-${item.id}`} className="text-sm font-medium">
            Enable Image to Image
          </label>
        </div>
        
        {enableImg2Img && (
          <div className="ml-6 space-y-3">
            <p className="text-xs text-gray-400">
              Use the queue item image as base for img2img generation.
              {(item.referenceImage || referenceImage) && ' A reference image is also set.'}
            </p>
          </div>
        )}
      </div>
      
      {/* Reference Image */}
      {item.referenceImage && (
        <div>
          <label className="block text-sm font-medium mb-1">Reference Image</label>
          <div className="flex items-center gap-2">
            <img
              src={`/images/${encodeURIComponent(item.referenceImage)}`}
              alt="Reference"
              className="w-12 h-12 object-cover rounded"
            />
            <span className="text-sm text-gray-400">
              {item.referenceImage.split('/').pop()}
            </span>
            <button
              className="ml-auto px-2 py-1 bg-red-600 hover:bg-red-700 rounded text-sm"
              onClick={() => updateQueueItem(item.id, { referenceImage: undefined })}
            >
              Remove
            </button>
          </div>
        </div>
      )}
      
      <div className="text-xs text-gray-500 italic">
        Parameters will be merged with original image metadata and reference image (if set).
        Reference image parameters take priority unless overridden here.
        {enableImg2Img && ' The queue item image will be used as the base for img2img.'}
      </div>
    </div>
  );
};