import React, { useState } from 'react';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useStore } from '@/store/useStore';
import { QueueItemEditor } from './QueueItemEditor';
import type { QueueItem } from '@/types';

export const QueueManager: React.FC = () => {
  const { queue, removeFromQueue } = useStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  
  if (queue.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        Queue is empty. Add images from Explorer or Recent Generations.
      </div>
    );
  }
  
  return (
    <SortableContext items={queue.map(item => item.id)} strategy={verticalListSortingStrategy}>
      <div className="space-y-2">
        {queue.map((item, index) => (
          <SortableQueueItem
            key={item.id}
            item={item}
            index={index}
            isEditing={editingId === item.id}
            isPreviewing={previewingId === item.id}
            onEdit={() => setEditingId(item.id)}
            onSave={() => setEditingId(null)}
            onPreview={() => setPreviewingId(previewingId === item.id ? null : item.id)}
            onRemove={() => removeFromQueue(item.id)}
          />
        ))}
      </div>
    </SortableContext>
  );
};

interface SortableQueueItemProps {
  item: QueueItem;
  index: number;
  isEditing: boolean;
  isPreviewing: boolean;
  onEdit: () => void;
  onSave: () => void;
  onPreview: () => void;
  onRemove: () => void;
}

const SortableQueueItem: React.FC<SortableQueueItemProps> = ({
  item,
  index,
  isEditing,
  isPreviewing,
  onEdit,
  onSave,
  onPreview,
  onRemove,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });
  
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  
  const statusColors = {
    pending: 'bg-gray-700',
    processing: 'bg-blue-600',
    completed: 'bg-green-600',
    error: 'bg-red-600',
  };
  
  // Generate preview prompt
  const getPreviewPrompt = async () => {
    const { generationApi } = await import('@/services/api');
    const { referenceImage } = useStore.getState();
    
    try {
      // Get original metadata
      const metadata = await generationApi.getImageMetadata(item.imagePath);
      let prompt = metadata.prompt || '';
      let negPrompt = metadata.negative_prompt || '';
      
      // Clean cs/csn
      prompt = prompt
        .replace(/\bcs\s+woman\b/gi, '')
        .replace(/\bcsn\s+nude\b/gi, '')
        .replace(/<lora:[^>]*cs[^>]*:[^>]+>/gi, '');
        
      negPrompt = negPrompt
        .replace(/\bcs\s+woman\b/gi, '')
        .replace(/\bcsn\s+nude\b/gi, '')
        .replace(/<lora:[^>]*cs[^>]*:[^>]+>/gi, '');
      
      // Apply custom params
      if (item.customParams?.prompt) {
        prompt = prompt ? `${prompt}, ${item.customParams.prompt}` : item.customParams.prompt;
      }
      if (item.customParams?.negative_prompt) {
        negPrompt = negPrompt ? `${negPrompt}, ${item.customParams.negative_prompt}` : item.customParams.negative_prompt;
      }
      
      // Apply reference image params
      if (item.referenceImage || referenceImage) {
        const refPath = item.referenceImage || referenceImage;
        if (refPath) {
          const refMetadata = await generationApi.getImageMetadata(refPath);
        
          if (refMetadata.prompt) {
            const cleanRefPrompt = refMetadata.prompt
              .replace(/\bcs\s+woman\b/gi, '')
              .replace(/\bcsn\s+nude\b/gi, '')
              .replace(/<lora:[^>]*cs[^>]*:[^>]+>/gi, '');
            
            const parts = [...new Set([...prompt.split(',').map(p => p.trim()), ...cleanRefPrompt.split(',').map(p => p.trim())])];
            prompt = parts.join(', ');
          }
        }
      }
      
      return { prompt, negPrompt };
    } catch (error) {
      console.error('Failed to generate preview:', error);
      return null;
    }
  };
  
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`
        ${statusColors[item.status]} 
        rounded-lg p-3 transition-all
        ${isDragging ? 'shadow-lg z-50' : ''}
      `}
    >
      <div className="flex items-start gap-3">
        {/* Drag Handle */}
        <div
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing p-1 hover:bg-gray-600 rounded"
        >
          ⋮⋮
        </div>
        
        {/* Thumbnail */}
        <img
          src={`/images/${encodeURIComponent(item.imagePath)}`}
          alt="Queue item"
          className="w-16 h-16 object-cover rounded"
        />
        
        {/* Info */}
        <div className="flex-1">
          <div className="flex justify-between items-start">
            <div>
              <p className="font-medium">#{index + 1}</p>
              <p className="text-sm text-gray-400 truncate max-w-xs">
                {item.imagePath.split('/').pop()}
              </p>
              <p className="text-xs capitalize">{item.status}</p>
              {item.error && (
                <p className="text-xs text-red-300">{item.error}</p>
              )}
            </div>
            
            {/* Actions */}
            <div className="flex gap-1">
              {(item.status === 'pending' || item.status === 'completed' || item.status === 'error') && (
                <>
                  <button
                    className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-sm"
                    onClick={isEditing ? onSave : onEdit}
                  >
                    {isEditing ? 'Save' : 'Edit'}
                  </button>
                  <button
                    className="px-2 py-1 bg-purple-600 hover:bg-purple-700 rounded text-sm"
                    onClick={async () => {
                      if (!isPreviewing) {
                        const preview = await getPreviewPrompt();
                        if (preview) {
                          console.log('Preview:', preview);
                        }
                      }
                      onPreview();
                    }}
                  >
                    Preview
                  </button>
                  {item.status !== 'pending' && (
                    <button
                      className="px-2 py-1 bg-green-600 hover:bg-green-700 rounded text-sm"
                      onClick={() => {
                        // Reset status to re-process
                        const { updateQueueItem } = useStore.getState();
                        updateQueueItem(item.id, { status: 'pending' });
                      }}
                    >
                      Retry
                    </button>
                  )}
                </>
              )}
              <button
                className="px-2 py-1 bg-red-600 hover:bg-red-700 rounded text-sm"
                onClick={onRemove}
              >
                ×
              </button>
            </div>
          </div>
          
          {/* Custom Parameters */}
          {item.customParams && Object.keys(item.customParams).length > 0 && (
            <div className="mt-2 text-xs text-gray-300">
              Custom params: {Object.keys(item.customParams).join(', ')}
            </div>
          )}
          
          {/* Reference Image */}
          {item.referenceImage && (
            <div className="mt-2 text-xs text-blue-300">
              Reference: {item.referenceImage.split('/').pop()}
            </div>
          )}
        </div>
      </div>
      
      {/* Parameter Editor */}
      {isEditing && (
        <div className="mt-3 border-t border-gray-600 pt-3">
          <QueueItemEditor item={item} />
        </div>
      )}
      
      {/* Preview */}
      {isPreviewing && (
        <div className="mt-3 border-t border-gray-600 pt-3">
          <PreviewPrompt itemId={item.id} />
        </div>
      )}
    </div>
  );
};

// Preview component
const PreviewPrompt: React.FC<{ itemId: string }> = ({ itemId }) => {
  const [preview, setPreview] = useState<{ prompt: string; negPrompt: string } | null>(null);
  const [loading, setLoading] = useState(true);
  
  React.useEffect(() => {
    const loadPreview = async () => {
      const { queue, referenceImage } = useStore.getState();
      const item = queue.find(q => q.id === itemId);
      if (!item) return;
      
      const { generationApi } = await import('@/services/api');
      
      try {
        // Get original metadata
        const metadata = await generationApi.getImageMetadata(item.imagePath);
        let prompt = metadata.prompt || '';
        let negPrompt = metadata.negative_prompt || '';
        
        // Clean cs/csn
        prompt = prompt
          .replace(/\bcs\s+woman\b/gi, '')
          .replace(/\bcsn\s+nude\b/gi, '')
          .replace(/<lora:[^>]*cs[^>]*:[^>]+>/gi, '');
          
        negPrompt = negPrompt
          .replace(/\bcs\s+woman\b/gi, '')
          .replace(/\bcsn\s+nude\b/gi, '')
          .replace(/<lora:[^>]*cs[^>]*:[^>]+>/gi, '');
        
        // Apply custom params
        if (item.customParams?.prompt) {
          prompt = prompt ? `${prompt}, ${item.customParams.prompt}` : item.customParams.prompt;
        }
        if (item.customParams?.negative_prompt) {
          negPrompt = negPrompt ? `${negPrompt}, ${item.customParams.negative_prompt}` : item.customParams.negative_prompt;
        }
        
        // Apply reference image params
        if (item.referenceImage || referenceImage) {
          const refPath = item.referenceImage || referenceImage;
          if (refPath) {
            const refMetadata = await generationApi.getImageMetadata(refPath);
          
            if (refMetadata.prompt) {
              const cleanRefPrompt = refMetadata.prompt
                .replace(/\bcs\s+woman\b/gi, '')
                .replace(/\bcsn\s+nude\b/gi, '')
                .replace(/<lora:[^>]*cs[^>]*:[^>]+>/gi, '');
              
              const parts = [...new Set([...prompt.split(',').map(p => p.trim()), ...cleanRefPrompt.split(',').map(p => p.trim())])];
              prompt = parts.join(', ');
            }
          }
        }
        
        setPreview({ prompt, negPrompt });
      } catch (error) {
        console.error('Failed to load preview:', error);
      } finally {
        setLoading(false);
      }
    };
    
    loadPreview();
  }, [itemId]);
  
  if (loading) {
    return <div className="text-sm text-gray-400">Loading preview...</div>;
  }
  
  if (!preview) {
    return <div className="text-sm text-red-400">Failed to load preview</div>;
  }
  
  return (
    <div className="space-y-2 text-xs">
      <div>
        <p className="font-medium text-green-400">Final Prompt:</p>
        <p className="text-gray-300 whitespace-pre-wrap">{preview.prompt}</p>
      </div>
      {preview.negPrompt && (
        <div>
          <p className="font-medium text-red-400">Final Negative Prompt:</p>
          <p className="text-gray-300 whitespace-pre-wrap">{preview.negPrompt}</p>
        </div>
      )}
    </div>
  );
};