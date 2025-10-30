import React, { useState, useEffect, useRef } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useStore } from '@/store';
import { generationApi } from '@/services/api';
import type { QueueItem } from '@/types';
import {
  mergeParameters,
  parseSDWebUIMetadata,
  validateParameters,
  type GenerationParameters,
  DEFAULT_GENERATION_PARAMS
} from '@/utils/parameterMerging';
import {
  Play,
  Pause,
  Trash2,
  ChevronDown,
  ChevronUp,
  FileImage,
  AlertCircle,
  CheckCircle,
  Clock,
  GripVertical,
  X,
  Upload,
  Loader2,
} from 'lucide-react';

// Enhanced types for generation
// GenerationParameters is now imported from utils

interface EnhancedQueueItem extends QueueItem {
  type: 'txt2img' | 'img2img';
  sourceName: string;
  originalParams: Partial<GenerationParameters>;
  userEdits: Partial<GenerationParameters>;
  finalParams: GenerationParameters;
  progress?: number;
  generatedImages?: string[];
  generationTime?: number;
  expanded: boolean;
  selected: boolean;
}

// Default generation parameters (imported from utils)
// const DEFAULT_PARAMS is now DEFAULT_GENERATION_PARAMS

// Sortable queue item component
interface SortableQueueItemProps {
  item: EnhancedQueueItem;
  isActive: boolean;
  onUpdate: (updates: Partial<EnhancedQueueItem>) => void;
  onRemove: () => void;
  availableModels: any[];
  availableSamplers: any[];
}

const SortableQueueItem: React.FC<SortableQueueItemProps> = ({
  item,
  isActive,
  onUpdate,
  onRemove,
  availableModels,
  availableSamplers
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

  const getStatusIcon = () => {
    switch (item.status) {
      case 'pending': return <Clock className="w-4 h-4 text-gray-400" />;
      case 'processing': return <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />;
      case 'completed': return <CheckCircle className="w-4 h-4 text-green-400" />;
      case 'error': return <AlertCircle className="w-4 h-4 text-red-400" />;
    }
  };

  const getStatusColor = () => {
    switch (item.status) {
      case 'pending': return 'border-gray-600';
      case 'processing': return 'border-blue-500 bg-blue-900/20';
      case 'completed': return 'border-green-500 bg-green-900/20';
      case 'error': return 'border-red-500 bg-red-900/20';
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`bg-dark-surface rounded-lg border-2 ${getStatusColor()} ${
        isActive ? 'ring-2 ring-blue-500' : ''
      } transition-all`}
    >
      <div className="p-4">
        {/* Header */}
        <div className="flex items-center gap-3 mb-3">
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-white"
          >
            <GripVertical className="w-4 h-4" />
          </div>

          {item.imagePath && (
            <div className="w-12 h-12 bg-gray-800 rounded overflow-hidden">
              <img
                src={`/images/${encodeURIComponent(item.imagePath)}`}
                alt="Source"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="flex-1">
            <div className="flex items-center gap-2">
              {getStatusIcon()}
              <span className="font-medium">{item.sourceName}</span>
              <span className="text-xs px-2 py-1 bg-gray-700 rounded">
                {item.type}
              </span>
            </div>
            {item.status === 'processing' && item.progress !== undefined && (
              <div className="mt-1">
                <div className="w-full bg-gray-700 rounded-full h-2">
                  <div
                    className="bg-blue-500 h-2 rounded-full transition-all"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
                <div className="text-xs text-gray-400 mt-1">
                  {item.progress.toFixed(1)}%
                </div>
              </div>
            )}
            {item.error && (
              <div className="text-sm text-red-400 mt-1">{item.error}</div>
            )}
            {item.generationTime && (
              <div className="text-xs text-gray-400 mt-1">
                Generated in {item.generationTime.toFixed(1)}s
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              className="p-1 hover:bg-gray-700 rounded"
              onClick={() => onUpdate({ expanded: !item.expanded })}
            >
              {item.expanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            <button
              className="p-1 hover:bg-red-700 rounded text-red-400"
              onClick={onRemove}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expanded Details */}
        {item.expanded && (
          <div className="space-y-4 border-t border-gray-700 pt-4">
            {/* Basic Parameters */}
            <div>
              <label className="block text-sm font-medium mb-2">Prompt</label>
              <textarea
                className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                rows={3}
                value={item.finalParams.prompt}
                onChange={(e) =>
                  onUpdate({
                    userEdits: { ...item.userEdits, prompt: e.target.value },
                    finalParams: { ...item.finalParams, prompt: e.target.value }
                  })
                }
                placeholder="Enter generation prompt..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Negative Prompt</label>
              <textarea
                className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                rows={2}
                value={item.finalParams.negative_prompt}
                onChange={(e) =>
                  onUpdate({
                    userEdits: { ...item.userEdits, negative_prompt: e.target.value },
                    finalParams: { ...item.finalParams, negative_prompt: e.target.value }
                  })
                }
                placeholder="Enter negative prompt..."
              />
            </div>

            {/* Parameter Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Steps</label>
                <input
                  type="number"
                  className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  min={1}
                  max={150}
                  value={item.finalParams.steps}
                  onChange={(e) =>
                    onUpdate({
                      userEdits: { ...item.userEdits, steps: parseInt(e.target.value) },
                      finalParams: { ...item.finalParams, steps: parseInt(e.target.value) }
                    })
                  }
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">CFG Scale</label>
                <input
                  type="number"
                  className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  min={1}
                  max={30}
                  step={0.1}
                  value={item.finalParams.cfg_scale}
                  onChange={(e) =>
                    onUpdate({
                      userEdits: { ...item.userEdits, cfg_scale: parseFloat(e.target.value) },
                      finalParams: { ...item.finalParams, cfg_scale: parseFloat(e.target.value) }
                    })
                  }
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Width</label>
                <input
                  type="number"
                  className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  min={64}
                  max={2048}
                  step={64}
                  value={item.finalParams.width}
                  onChange={(e) =>
                    onUpdate({
                      userEdits: { ...item.userEdits, width: parseInt(e.target.value) },
                      finalParams: { ...item.finalParams, width: parseInt(e.target.value) }
                    })
                  }
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Height</label>
                <input
                  type="number"
                  className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  min={64}
                  max={2048}
                  step={64}
                  value={item.finalParams.height}
                  onChange={(e) =>
                    onUpdate({
                      userEdits: { ...item.userEdits, height: parseInt(e.target.value) },
                      finalParams: { ...item.finalParams, height: parseInt(e.target.value) }
                    })
                  }
                />
              </div>
            </div>

            {/* Model and Sampler */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2">Model</label>
                <select
                  className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  value={item.finalParams.override_settings?.sd_model_checkpoint || ''}
                  onChange={(e) => {
                    const overrideSettings = { ...item.finalParams.override_settings };
                    if (e.target.value) {
                      overrideSettings.sd_model_checkpoint = e.target.value;
                    } else {
                      delete overrideSettings.sd_model_checkpoint;
                    }
                    onUpdate({
                      userEdits: { ...item.userEdits, override_settings: overrideSettings },
                      finalParams: { ...item.finalParams, override_settings: overrideSettings }
                    });
                  }}
                >
                  <option value="">Default Model</option>
                  {availableModels.map((model, index) => (
                    <option key={index} value={model.model_name}>
                      {model.title || model.model_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Sampler</label>
                <select
                  className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  value={item.finalParams.sampler_name}
                  onChange={(e) =>
                    onUpdate({
                      userEdits: { ...item.userEdits, sampler_name: e.target.value },
                      finalParams: { ...item.finalParams, sampler_name: e.target.value }
                    })
                  }
                >
                  <option value="Euler a">Euler a</option>
                  {availableSamplers.map((sampler, index) => (
                    <option key={index} value={sampler.name}>
                      {sampler.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Seed and Other Advanced Settings */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2">Seed (-1 for random)</label>
                <input
                  type="number"
                  className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  value={item.finalParams.seed}
                  onChange={(e) =>
                    onUpdate({
                      userEdits: { ...item.userEdits, seed: parseInt(e.target.value) },
                      finalParams: { ...item.finalParams, seed: parseInt(e.target.value) }
                    })
                  }
                />
              </div>

              <div className="flex items-center">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={item.finalParams.restore_faces || false}
                    onChange={(e) =>
                      onUpdate({
                        userEdits: { ...item.userEdits, restore_faces: e.target.checked },
                        finalParams: { ...item.finalParams, restore_faces: e.target.checked }
                      })
                    }
                  />
                  <span className="text-sm">Restore Faces</span>
                </label>
              </div>
            </div>

            {/* Batch Settings */}
            {item.type === 'txt2img' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Batch Size</label>
                  <input
                    type="number"
                    className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                    min={1}
                    max={8}
                    value={item.finalParams.batch_size}
                    onChange={(e) =>
                      onUpdate({
                        userEdits: { ...item.userEdits, batch_size: parseInt(e.target.value) },
                        finalParams: { ...item.finalParams, batch_size: parseInt(e.target.value) }
                      })
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Batch Count</label>
                  <input
                    type="number"
                    className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                    min={1}
                    max={10}
                    value={item.finalParams.n_iter}
                    onChange={(e) =>
                      onUpdate({
                        userEdits: { ...item.userEdits, n_iter: parseInt(e.target.value) },
                        finalParams: { ...item.finalParams, n_iter: parseInt(e.target.value) }
                      })
                    }
                  />
                </div>
              </div>
            )}

            {/* ADetailer Settings */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <input
                  type="checkbox"
                  id={`adetailer-${item.id}`}
                  checked={item.finalParams.adetailer_enable || false}
                  onChange={(e) =>
                    onUpdate({
                      userEdits: { ...item.userEdits, adetailer_enable: e.target.checked },
                      finalParams: { ...item.finalParams, adetailer_enable: e.target.checked }
                    })
                  }
                />
                <label htmlFor={`adetailer-${item.id}`} className="text-sm font-medium">
                  Enable ADetailer
                </label>
              </div>

              {item.finalParams.adetailer_enable && (
                <div className="space-y-3 pl-6 border-l-2 border-blue-500">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">Model</label>
                      <select
                        className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                        value={item.finalParams.adetailer_model || 'face_yolov8n.pt'}
                        onChange={(e) =>
                          onUpdate({
                            userEdits: { ...item.userEdits, adetailer_model: e.target.value },
                            finalParams: { ...item.finalParams, adetailer_model: e.target.value }
                          })
                        }
                      >
                        <option value="face_yolov8n.pt">Face</option>
                        <option value="hand_yolov8n.pt">Hand</option>
                        <option value="person_yolov8n-seg.pt">Person</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">Strength</label>
                      <input
                        type="number"
                        className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                        min={0}
                        max={1}
                        step={0.1}
                        value={item.finalParams.adetailer_strength || 0.35}
                        onChange={(e) =>
                          onUpdate({
                            userEdits: { ...item.userEdits, adetailer_strength: parseFloat(e.target.value) },
                            finalParams: { ...item.finalParams, adetailer_strength: parseFloat(e.target.value) }
                          })
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">ADetailer Prompt</label>
                    <textarea
                      className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                      rows={2}
                      value={item.finalParams.adetailer_prompt || ''}
                      onChange={(e) =>
                        onUpdate({
                          userEdits: { ...item.userEdits, adetailer_prompt: e.target.value },
                          finalParams: { ...item.finalParams, adetailer_prompt: e.target.value }
                        })
                      }
                      placeholder="Additional prompt for ADetailer..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">ADetailer Negative</label>
                    <textarea
                      className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                      rows={1}
                      value={item.finalParams.adetailer_negative_prompt || ''}
                      onChange={(e) =>
                        onUpdate({
                          userEdits: { ...item.userEdits, adetailer_negative_prompt: e.target.value },
                          finalParams: { ...item.finalParams, adetailer_negative_prompt: e.target.value }
                        })
                      }
                      placeholder="Additional negative prompt for ADetailer..."
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Img2Img specific settings */}
            {item.type === 'img2img' && (
              <div>
                <label className="block text-sm font-medium mb-2">Denoising Strength</label>
                <input
                  type="number"
                  className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  min={0}
                  max={1}
                  step={0.05}
                  value={item.finalParams.denoising_strength || 0.7}
                  onChange={(e) =>
                    onUpdate({
                      userEdits: { ...item.userEdits, denoising_strength: parseFloat(e.target.value) },
                      finalParams: { ...item.finalParams, denoising_strength: parseFloat(e.target.value) }
                    })
                  }
                />
                <div className="text-xs text-gray-400 mt-1">
                  Lower values preserve more of the original image
                </div>
              </div>
            )}

            {/* Parameter validation */}
            {(() => {
              const validation = validateParameters(item.finalParams);
              return (
                <>
                  {validation.errors.length > 0 && (
                    <div className="p-3 bg-red-900/20 border border-red-700 rounded">
                      <div className="text-sm font-medium text-red-400 mb-1">Validation Errors:</div>
                      <ul className="text-xs text-red-300 list-disc list-inside">
                        {validation.errors.map((error: string, index: number) => (
                          <li key={index}>{error}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {validation.warnings.length > 0 && (
                    <div className="p-3 bg-yellow-900/20 border border-yellow-700 rounded">
                      <div className="text-sm font-medium text-yellow-400 mb-1">Warnings:</div>
                      <ul className="text-xs text-yellow-300 list-disc list-inside">
                        {validation.warnings.map((warning: string, index: number) => (
                          <li key={index}>{warning}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              );
            })()}

            {/* Generated Images Preview */}
            {item.generatedImages && item.generatedImages.length > 0 && (
              <div>
                <label className="block text-sm font-medium mb-2">Generated Images</label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {item.generatedImages.map((imagePath, index) => (
                    <div key={index} className="aspect-square bg-gray-800 rounded overflow-hidden">
                      <img
                        src={`/images/${encodeURIComponent(imagePath)}`}
                        alt={`Generated ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const GenerateTab: React.FC = () => {
  const { queue, referenceImage, clearQueue, removeFromQueue } = useStore();
  const [enhancedQueue, setEnhancedQueue] = useState<EnhancedQueueItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [stats, setStats] = useState({
    totalCompleted: 0,
    totalFailed: 0,
    totalTime: 0
  });
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [uploadBoxVisible, setUploadBoxVisible] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [availableModels, setAvailableModels] = useState<any[]>([]);
  const [availableSamplers, setAvailableSamplers] = useState<any[]>([]);
  const [customLoraText1, setCustomLoraText1] = useState('<lora:cs-000002:0.7> cs woman');
  const [customLoraText2, setCustomLoraText2] = useState('<lora:csn:0.6> csn nude');
  const [loraDefault1, setLoraDefault1] = useState('<lora:cs-[^>]*>');
  const [loraDefault2, setLoraDefault2] = useState('<lora:csn[^>]*>');
  const [loraCollapsed, setLoraCollapsed] = useState(true);

  // Prompt Info state for standalone generation
  const [promptInfo, setPromptInfo] = useState<Partial<GenerationParameters>>({
    ...DEFAULT_GENERATION_PARAMS,
    prompt: '',
    negative_prompt: DEFAULT_GENERATION_PARAMS.negative_prompt
  });
  const [promptInfoCollapsed, setPromptInfoCollapsed] = useState(false);

  // Generated images gallery state
  const [generatedImages, setGeneratedImages] = useState<string[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const processingRef = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Function to replace specific LoRA pattern 1 in main prompt
  const applyLora1ToAll = () => {
    const updated = enhancedQueue.map(item => {
      let newPrompt = item.finalParams.prompt;
      try {
        const pattern = new RegExp(loraDefault1, 'g');
        newPrompt = newPrompt.replace(pattern, customLoraText1);
      } catch (e) {
        console.error('Invalid regex pattern for LoRA 1:', e);
      }
      const newFinalParams = { ...item.finalParams, prompt: newPrompt };
      return {
        ...item,
        finalParams: newFinalParams
      };
    });
    setEnhancedQueue(updated);
  };

  // Function to append LoRA text to adetailer prompt
  const applyLora1ToAdetail = () => {
    const updated = enhancedQueue.map(item => {
      let newAdetailPrompt = item.finalParams.adetailer_prompt || '';
      // Append the custom text to the prompt
      if (newAdetailPrompt.trim()) {
        newAdetailPrompt = newAdetailPrompt + ' ' + customLoraText1;
      } else {
        newAdetailPrompt = customLoraText1;
      }
      const newFinalParams = {
        ...item.finalParams,
        adetailer_prompt: newAdetailPrompt
      };
      return {
        ...item,
        finalParams: newFinalParams
      };
    });
    setEnhancedQueue(updated);
  };

  // Function to replace specific LoRA pattern 2 in main prompt
  const applyLora2ToAll = () => {
    const updated = enhancedQueue.map(item => {
      let newPrompt = item.finalParams.prompt;
      try {
        const pattern = new RegExp(loraDefault2, 'g');
        newPrompt = newPrompt.replace(pattern, customLoraText2);
      } catch (e) {
        console.error('Invalid regex pattern for LoRA 2:', e);
      }
      const newFinalParams = { ...item.finalParams, prompt: newPrompt };
      return {
        ...item,
        finalParams: newFinalParams
      };
    });
    setEnhancedQueue(updated);
  };

  // Function to append LoRA text to adetailer prompt
  const applyLora2ToAdetail = () => {
    const updated = enhancedQueue.map(item => {
      let newAdetailPrompt = item.finalParams.adetailer_prompt || '';
      // Append the custom text to the prompt
      if (newAdetailPrompt.trim()) {
        newAdetailPrompt = newAdetailPrompt + ' ' + customLoraText2;
      } else {
        newAdetailPrompt = customLoraText2;
      }
      const newFinalParams = {
        ...item.finalParams,
        adetailer_prompt: newAdetailPrompt
      };
      return {
        ...item,
        finalParams: newFinalParams
      };
    });
    setEnhancedQueue(updated);
  };

  // Load available models, samplers, and generated images on mount and after generation
  useEffect(() => {
    const loadGenerationOptions = async () => {
      try {
        const [models, samplers] = await Promise.all([
          generationApi.getModels(),
          generationApi.getSamplers()
        ]);
        setAvailableModels(models);
        setAvailableSamplers(samplers);
      } catch (error) {
        console.error('Failed to load generation options:', error);
      }
    };

    loadGenerationOptions();
  }, []);

  // Load generated images on mount and periodically
  const loadGeneratedImages = async () => {
    try {
      setGalleryLoading(true);
      const response = await fetch('/api/generated-images');
      if (response.ok) {
        const data = await response.json();
        setGeneratedImages((data.images || []).slice(0, 20)); // Show latest 20
      }
    } catch (error) {
      console.error('Failed to load generated images:', error);
    } finally {
      setGalleryLoading(false);
    }
  };

  useEffect(() => {
    loadGeneratedImages();
    // Reload gallery when processing completes
    const interval = setInterval(loadGeneratedImages, 5000);
    return () => clearInterval(interval);
  }, []);

  // Convert basic queue items to enhanced queue items with smart parameter merging
  useEffect(() => {
    const convertQueueItems = async () => {
      // Get reference parameters once if available
      let referenceParams: Partial<GenerationParameters> = {};
      if (referenceImage) {
        try {
          const refResponse = await fetch(`/api/image-metadata?path=${encodeURIComponent(referenceImage)}`);
          if (refResponse.ok) {
            const refMetadata = await refResponse.json();
            if (refMetadata.raw_parameters) {
              referenceParams = parseSDWebUIMetadata(refMetadata.raw_parameters);
            } else {
              referenceParams = refMetadata;
            }
          }
        } catch (error) {
          console.error('Failed to extract reference metadata:', error);
        }
      }

      const enhanced: EnhancedQueueItem[] = await Promise.all(
        queue.map(async (item): Promise<EnhancedQueueItem> => {
          // Extract metadata if it's an image file
          let originalParams: Partial<GenerationParameters> = {};
          let type: 'txt2img' | 'img2img' = 'txt2img';

          if (item.imagePath) {
            // First try to use pre-extracted metadata from the queue item
            if (item.extractedMetadata) {
              try {
                const rawMetadata = item.extractedMetadata;
                // Parse using smart metadata parser
                if (rawMetadata.raw_parameters) {
                  originalParams = parseSDWebUIMetadata(rawMetadata.raw_parameters);
                } else {
                  originalParams = rawMetadata;
                }
                type = originalParams.denoising_strength ? 'img2img' : 'txt2img';
              } catch (error) {
                console.warn('Failed to parse pre-extracted metadata:', error);
              }
            } else {
              // Fallback: try to extract metadata from the image
              try {
                const response = await fetch(`/api/image-metadata?path=${encodeURIComponent(item.imagePath)}`);
                if (response.ok) {
                  const rawMetadata = await response.json();
                  // Parse using smart metadata parser
                  if (rawMetadata.raw_parameters) {
                    originalParams = parseSDWebUIMetadata(rawMetadata.raw_parameters);
                  } else {
                    originalParams = rawMetadata;
                  }
                  type = originalParams.denoising_strength ? 'img2img' : 'txt2img';
                }
              } catch (error) {
                console.warn('Failed to extract metadata from image:', error);
              }
            }
          }

          // Smart parameter merging with priority: userEdits > originalParams > referenceParams > defaults
          const finalParams = mergeParameters(
            originalParams,
            referenceParams,
            item.customParams || {},
            DEFAULT_GENERATION_PARAMS
          );

          return {
            ...item,
            type,
            sourceName: item.imagePath?.split('/').pop() || 'Custom Generation',
            originalParams,
            userEdits: item.customParams || {},
            finalParams,
            expanded: false,
            selected: false
          };
        })
      );

      setEnhancedQueue(enhanced);
    };

    convertQueueItems();
  }, [queue, referenceImage]);

  // Generate from Prompt Info (standalone generation without queue)
  const generateFromPromptInfo = async () => {
    if (processing) return;

    // Validate that we have at least a prompt or some generation params
    if (!promptInfo.prompt?.trim() && !customLoraText1?.trim() && !customLoraText2?.trim()) {
      alert('Please enter a prompt or LoRA text');
      return;
    }

    setProcessing(true);
    processingRef.current = true;

    try {
      const startTime = Date.now();

      // Prepare request body
      const requestBody = {
        ...promptInfo,
        prompt: promptInfo.prompt || '',
      };

      // Poll for progress
      const progressInterval = setInterval(async () => {
        try {
          const progressRes = await fetch('/api/sd-proxy/progress');
          if (progressRes.ok) {
            const progressData = await progressRes.json();
            if (progressData.progress !== undefined) {
              // We could update a progress bar here if we add one
            }
          }
        } catch (err) {
          // Ignore progress errors
        }
      }, 1000);

      // Make generation request
      const response = await fetch('/api/sd-proxy/txt2img', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      clearInterval(progressInterval);

      if (!response.ok) {
        throw new Error(`Generation failed: ${response.statusText}`);
      }

      await response.json(); // Response received successfully
      const endTime = Date.now();
      const generationTime = (endTime - startTime) / 1000;

      setStats(prev => ({
        ...prev,
        totalCompleted: prev.totalCompleted + 1,
        totalTime: prev.totalTime + generationTime
      }));

      // Reload gallery to show new images
      await new Promise(resolve => setTimeout(resolve, 1000));
      loadGeneratedImages();
    } catch (error) {
      alert(`Generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setStats(prev => ({
        ...prev,
        totalFailed: prev.totalFailed + 1
      }));
    } finally {
      setProcessing(false);
      processingRef.current = false;
    }
  };

  // Process queue sequentially
  const processQueue = async () => {
    if (processing || enhancedQueue.length === 0) return;

    setProcessing(true);
    processingRef.current = true;
    setCurrentIndex(0);

    for (let i = 0; i < enhancedQueue.length; i++) {
      if (!processingRef.current) break;

      const item = enhancedQueue[i];
      if (item.status !== 'pending') continue;

      setCurrentIndex(i);
      updateEnhancedQueueItem(item.id, { status: 'processing', progress: 0 });

      try {
        const startTime = Date.now();

        // Prepare API request
        const apiEndpoint = item.type === 'img2img' ? '/api/sd-proxy/img2img' : '/api/sd-proxy/txt2img';
        const requestBody = {
          ...item.finalParams,
          ...(item.type === 'img2img' && item.imagePath ? {
            init_images: [await imageToBase64(item.imagePath)],
            denoising_strength: item.finalParams.denoising_strength || 0.7
          } : {})
        };

        // Poll for progress
        const progressInterval = setInterval(async () => {
          try {
            const progressRes = await fetch('/api/sd-proxy/progress');
            if (progressRes.ok) {
              const progressData = await progressRes.json();
              if (progressData.progress !== undefined) {
                updateEnhancedQueueItem(item.id, {
                  progress: Math.round(progressData.progress * 100)
                });
              }
            }
          } catch (err) {
            // Ignore progress errors
          }
        }, 1000);

        // Validate parameters before sending
        const validation = validateParameters(item.finalParams);
        if (!validation.isValid) {
          throw new Error(`Invalid parameters: ${validation.errors.join(', ')}`);
        }

        // Make generation request
        const response = await fetch(apiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });

        clearInterval(progressInterval);

        if (!response.ok) {
          throw new Error(`Generation failed: ${response.statusText}`);
        }

        const result = await response.json();
        const endTime = Date.now();
        const generationTime = (endTime - startTime) / 1000;

        updateEnhancedQueueItem(item.id, {
          status: 'completed',
          progress: 100,
          generatedImages: result.savedPaths || [],
          generationTime
        });

        setStats(prev => ({
          ...prev,
          totalCompleted: prev.totalCompleted + 1,
          totalTime: prev.totalTime + generationTime
        }));

      } catch (error) {
        updateEnhancedQueueItem(item.id, {
          status: 'error',
          error: error instanceof Error ? error.message : 'Unknown error'
        });

        setStats(prev => ({
          ...prev,
          totalFailed: prev.totalFailed + 1
        }));
      }
    }

    setProcessing(false);
    processingRef.current = false;
    setCurrentIndex(-1);
  };

  const pauseQueue = () => {
    processingRef.current = false;
    setProcessing(false);
    setCurrentIndex(-1);
  };

  const updateEnhancedQueueItem = (id: string, updates: Partial<EnhancedQueueItem>) => {
    setEnhancedQueue(prev =>
      prev.map(item => item.id === id ? { ...item, ...updates } : item)
    );
  };

  const removeEnhancedQueueItem = (id: string) => {
    setEnhancedQueue(prev => prev.filter(item => item.id !== id));
    removeFromQueue(id);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (active.id !== over?.id) {
      setEnhancedQueue((items) => {
        const oldIndex = items.findIndex(item => item.id === active.id);
        const newIndex = items.findIndex(item => item.id === over?.id);

        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  // Helper function to convert image to base64
  const imageToBase64 = async (imagePath: string): Promise<string> => {
    const response = await fetch(`/images/${encodeURIComponent(imagePath)}`);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(',')[1]); // Remove data:image/jpeg;base64, prefix
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const clearQueueAndStats = () => {
    clearQueue();
    setEnhancedQueue([]);
    setStats({ totalCompleted: 0, totalFailed: 0, totalTime: 0 });
  };

  // Image upload/drag handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFiles(e.target.files);
    }
  };

  const handleFiles = async (files: FileList) => {
    const imageFiles = Array.from(files).filter(file =>
      file.type.startsWith('image/')
    );

    if (imageFiles.length === 0) {
      alert('Please select valid image files.');
      return;
    }

    for (const file of imageFiles) {
      try {
        // Upload the file to the server
        const formData = new FormData();
        formData.append('image', file);

        const response = await fetch('/api/upload-image', {
          method: 'POST',
          body: formData
        });

        if (!response.ok) {
          throw new Error('Failed to upload image');
        }

        const result = await response.json();

        // Add the uploaded image to the queue
        const newQueueItem = {
          id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
          imagePath: result.imagePath,
          addedAt: Date.now(),
          customParams: {
            denoising_strength: 0.7, // Default for img2img
          }
        };

        // Add to the store queue
        const { addToQueue } = useStore.getState();
        addToQueue(newQueueItem.imagePath);

      } catch (error) {
        console.error('Failed to upload image:', error);
        alert(`Failed to upload ${file.name}. Please try again.`);
      }
    }

    setUploadBoxVisible(false);
  };

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      {/* Compact Stats Badge - Top Right */}
      <div className="flex justify-end mb-2">
        <div className="px-3 py-2 bg-dark-surface border border-gray-700 rounded-lg text-xs flex gap-4">
          <div className="flex items-center gap-1">
            <span className="text-green-400 font-bold">{stats.totalCompleted}</span>
            <span className="text-gray-400">generated</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-red-400 font-bold">{stats.totalFailed}</span>
            <span className="text-gray-400">failed</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-blue-400 font-bold">{stats.totalCompleted > 0 ? (stats.totalTime / stats.totalCompleted).toFixed(1) : 0}s</span>
            <span className="text-gray-400">avg</span>
          </div>
        </div>
      </div>

      {/* Prompt Info Section - Primary Generation Interface */}
      <div className="bg-dark-surface rounded-lg mb-4 border border-gray-700">
        <button
          onClick={() => setPromptInfoCollapsed(!promptInfoCollapsed)}
          className="w-full px-4 py-3 flex items-center justify-between hover:bg-dark-bg/50 transition-colors"
        >
          <span className="text-lg font-bold">Prompt Info & Generation</span>
          <span className="text-xs">{promptInfoCollapsed ? '▶' : '▼'}</span>
        </button>

        {!promptInfoCollapsed && (
          <div className="px-4 pb-4 border-t border-gray-700 pt-4 space-y-4">
            {/* Prompt */}
            <div>
              <label className="block text-sm font-medium mb-2">Prompt</label>
              <textarea
                className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                rows={3}
                value={promptInfo.prompt || ''}
                onChange={(e) => setPromptInfo({ ...promptInfo, prompt: e.target.value })}
                placeholder="Enter generation prompt..."
              />
            </div>

            {/* Negative Prompt */}
            <div>
              <label className="block text-sm font-medium mb-2">Negative Prompt</label>
              <textarea
                className="w-full px-3 py-2 bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                rows={2}
                value={promptInfo.negative_prompt || ''}
                onChange={(e) => setPromptInfo({ ...promptInfo, negative_prompt: e.target.value })}
                placeholder="Enter negative prompt..."
              />
            </div>

            {/* Generation Settings Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Steps</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 text-sm"
                  min={1}
                  max={150}
                  value={promptInfo.steps || 20}
                  onChange={(e) => setPromptInfo({ ...promptInfo, steps: parseInt(e.target.value) })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">CFG Scale</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 text-sm"
                  min={1}
                  max={30}
                  step={0.1}
                  value={promptInfo.cfg_scale || 7.0}
                  onChange={(e) => setPromptInfo({ ...promptInfo, cfg_scale: parseFloat(e.target.value) })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Width</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 text-sm"
                  min={64}
                  max={2048}
                  step={64}
                  value={promptInfo.width || 512}
                  onChange={(e) => setPromptInfo({ ...promptInfo, width: parseInt(e.target.value) })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Height</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 text-sm"
                  min={64}
                  max={2048}
                  step={64}
                  value={promptInfo.height || 512}
                  onChange={(e) => setPromptInfo({ ...promptInfo, height: parseInt(e.target.value) })}
                />
              </div>
            </div>

            {/* Model and Sampler */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Model</label>
                <select
                  className="w-full px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 text-sm"
                  value={promptInfo.override_settings?.sd_model_checkpoint || ''}
                  onChange={(e) => {
                    const overrideSettings = { ...promptInfo.override_settings };
                    if (e.target.value) {
                      overrideSettings.sd_model_checkpoint = e.target.value;
                    } else {
                      delete overrideSettings.sd_model_checkpoint;
                    }
                    setPromptInfo({ ...promptInfo, override_settings: overrideSettings });
                  }}
                >
                  <option value="">Default Model</option>
                  {availableModels.map((model, index) => (
                    <option key={index} value={model.model_name}>
                      {model.title || model.model_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Sampler</label>
                <select
                  className="w-full px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 text-sm"
                  value={promptInfo.sampler_name || 'Euler a'}
                  onChange={(e) => setPromptInfo({ ...promptInfo, sampler_name: e.target.value })}
                >
                  <option value="Euler a">Euler a</option>
                  {availableSamplers.map((sampler, index) => (
                    <option key={index} value={sampler.name}>
                      {sampler.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Seed and Batch Settings */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Seed</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 text-sm"
                  value={promptInfo.seed || -1}
                  onChange={(e) => setPromptInfo({ ...promptInfo, seed: parseInt(e.target.value) })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Batch Size</label>
                <input
                  type="number"
                  className="w-full px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 text-sm"
                  min={1}
                  max={8}
                  value={promptInfo.batch_size || 1}
                  onChange={(e) => setPromptInfo({ ...promptInfo, batch_size: parseInt(e.target.value) })}
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={promptInfo.restore_faces || false}
                    onChange={(e) => setPromptInfo({ ...promptInfo, restore_faces: e.target.checked })}
                  />
                  <span className="text-xs">Restore Faces</span>
                </label>
              </div>
            </div>

            {/* Generation Button */}
            <button
              className="w-full px-4 py-3 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-bold flex items-center justify-center gap-2 transition-colors"
              onClick={generateFromPromptInfo}
              disabled={processing}
            >
              {processing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Generate Image
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Custom LoRA Management - Collapsible */}
      <div className="bg-dark-surface rounded-lg mb-4 border border-gray-700">
        {/* Header - Always Visible */}
        <button
          onClick={() => setLoraCollapsed(!loraCollapsed)}
          className="w-full px-4 py-2 flex items-center justify-between hover:bg-dark-bg/50 transition-colors rounded-lg"
        >
          <span className="text-sm font-bold">LoRA Management</span>
          <span className="text-xs">{loraCollapsed ? '▶' : '▼'}</span>
        </button>

        {/* Expanded Content */}
        {!loraCollapsed && (
          <div className="px-4 pb-4 border-t border-gray-700 pt-3 space-y-2">
            {/* Pattern 1: Pattern input on left, Custom LoRA on right */}
            <div className="flex items-center gap-2 text-xs">
              <div className="flex-1 flex flex-col">
                <label className="block text-xs font-medium mb-1">Pattern 1</label>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    className="flex-1 px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 font-mono text-xs"
                    value={loraDefault1}
                    onChange={(e) => setLoraDefault1(e.target.value)}
                    placeholder="Regex pattern"
                  />
                  <button
                    className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs transition-colors disabled:bg-gray-600 disabled:cursor-not-allowed whitespace-nowrap h-fit"
                    onClick={applyLora1ToAll}
                    disabled={enhancedQueue.length === 0 || !customLoraText1.trim()}
                    title="Apply to main prompt"
                  >
                    Main
                  </button>
                  <button
                    className="px-2 py-1 bg-cyan-600 hover:bg-cyan-700 rounded text-xs transition-colors disabled:bg-gray-600 disabled:cursor-not-allowed whitespace-nowrap h-fit"
                    onClick={applyLora1ToAdetail}
                    disabled={enhancedQueue.length === 0 || !customLoraText1.trim()}
                    title="Apply to adetailer text"
                  >
                    ADetail
                  </button>
                </div>
              </div>
              <div className="flex-1">
                <label className="block text-xs font-medium mb-1">Custom LoRA 1</label>
                <input
                  type="text"
                  className="w-full px-2 py-1 text-sm bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  value={customLoraText1}
                  onChange={(e) => setCustomLoraText1(e.target.value)}
                  placeholder="Enter replacement"
                />
              </div>
            </div>

            {/* Pattern 2: Pattern input on left, Custom LoRA on right */}
            <div className="flex items-center gap-2 text-xs">
              <div className="flex-1 flex flex-col">
                <label className="block text-xs font-medium mb-1">Pattern 2</label>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    className="flex-1 px-2 py-1 bg-dark-bg border border-gray-600 rounded focus:border-blue-500 font-mono text-xs"
                    value={loraDefault2}
                    onChange={(e) => setLoraDefault2(e.target.value)}
                    placeholder="Regex pattern"
                  />
                  <button
                    className="px-2 py-1 bg-orange-600 hover:bg-orange-700 rounded text-xs transition-colors disabled:bg-gray-600 disabled:cursor-not-allowed whitespace-nowrap h-fit"
                    onClick={applyLora2ToAll}
                    disabled={enhancedQueue.length === 0 || !customLoraText2.trim()}
                    title="Apply to main prompt"
                  >
                    Main
                  </button>
                  <button
                    className="px-2 py-1 bg-amber-600 hover:bg-amber-700 rounded text-xs transition-colors disabled:bg-gray-600 disabled:cursor-not-allowed whitespace-nowrap h-fit"
                    onClick={applyLora2ToAdetail}
                    disabled={enhancedQueue.length === 0 || !customLoraText2.trim()}
                    title="Apply to adetailer text"
                  >
                    ADetail
                  </button>
                </div>
              </div>
              <div className="flex-1">
                <label className="block text-xs font-medium mb-1">Custom LoRA 2</label>
                <input
                  type="text"
                  className="w-full px-2 py-1 text-sm bg-dark-bg border border-gray-600 rounded focus:border-blue-500"
                  value={customLoraText2}
                  onChange={(e) => setCustomLoraText2(e.target.value)}
                  placeholder="Enter replacement"
                />
              </div>
            </div>

            <div className="text-xs text-gray-400">
              Main: apply to main prompt • ADetail: apply to adetailer text
            </div>
          </div>
        )}
      </div>

      {/* Queue and Gallery Section - Collapsible */}
      <div className="flex-1 flex flex-col gap-4 overflow-hidden">
        {/* Queue Section */}
        <div className="bg-dark-surface rounded-lg border border-gray-700 flex flex-col flex-1 overflow-hidden">
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="px-4 py-3 flex items-center justify-between hover:bg-dark-bg/50 transition-colors border-b border-gray-700"
          >
            <div className="flex items-center gap-2">
              <span className="font-bold">Queue ({enhancedQueue.length} items)</span>
              {processing && (
                <div className="flex items-center gap-2 text-blue-400 text-sm">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Processing {currentIndex + 1}/{enhancedQueue.length}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs">{isCollapsed ? '▶' : '▼'}</span>
            </div>
          </button>

          {!isCollapsed && (
            <div className="flex-1 overflow-y-auto">
              {enhancedQueue.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center p-4">
                  <FileImage className="w-12 h-12 text-gray-400 mb-2" />
                  <h3 className="text-lg font-medium mb-2">Queue is Empty</h3>
                  <p className="text-gray-400 text-sm">
                    Add images from Explorer or Compare tabs to batch process them
                  </p>
                  <div className="text-xs text-gray-500 mt-3 space-y-1">
                    <p>• Upload images for Img2Img processing</p>
                    <p>• Configure parameters per image</p>
                    <p>• Process multiple images at once</p>
                  </div>
                </div>
              ) : (
                <div className="p-4">
                  <div className="flex gap-2 mb-4">
                    <button
                      className="flex items-center gap-2 px-3 py-2 bg-purple-600 hover:bg-purple-700 rounded text-sm"
                      onClick={() => setUploadBoxVisible(true)}
                    >
                      <Upload className="w-4 h-4" />
                      Upload
                    </button>
                    <button
                      className="flex items-center gap-2 px-3 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded text-sm"
                      onClick={processQueue}
                      disabled={processing || enhancedQueue.length === 0}
                    >
                      <Play className="w-4 h-4" />
                      Process Queue
                    </button>
                    {processing && (
                      <button
                        className="flex items-center gap-2 px-3 py-2 bg-yellow-600 hover:bg-yellow-700 rounded text-sm"
                        onClick={pauseQueue}
                      >
                        <Pause className="w-4 h-4" />
                        Pause
                      </button>
                    )}
                    <button
                      className="flex items-center gap-2 px-3 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded text-sm ml-auto"
                      onClick={clearQueueAndStats}
                      disabled={processing}
                    >
                      <Trash2 className="w-4 h-4" />
                      Clear
                    </button>
                  </div>

                  {processing && (
                    <div className="mb-4">
                      <div className="w-full bg-gray-700 rounded-full h-2 mb-2">
                        <div
                          className="bg-blue-500 h-2 rounded-full transition-all"
                          style={{ width: `${((currentIndex + 1) / enhancedQueue.length) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                  >
                    <SortableContext
                      items={enhancedQueue.map(item => item.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-2">
                        {enhancedQueue.map((item, index) => (
                          <SortableQueueItem
                            key={item.id}
                            item={item}
                            isActive={index === currentIndex}
                            onUpdate={(updates) => updateEnhancedQueueItem(item.id, updates)}
                            onRemove={() => removeEnhancedQueueItem(item.id)}
                            availableModels={availableModels}
                            availableSamplers={availableSamplers}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Generated Images Gallery */}
        <div className="bg-dark-surface rounded-lg border border-gray-700 flex flex-col max-h-64">
          <div className="px-4 py-3 flex items-center justify-between border-b border-gray-700">
            <span className="font-bold text-sm">Generated Images</span>
            <button
              onClick={loadGeneratedImages}
              className="px-2 py-1 bg-dark-bg hover:bg-gray-700 rounded text-xs transition-colors"
            >
              {galleryLoading ? 'Loading...' : 'Refresh'}
            </button>
          </div>
          <div className="flex-1 overflow-x-auto p-3">
            {generatedImages.length === 0 ? (
              <div className="flex items-center justify-center h-full text-gray-400 text-sm">
                No generated images yet
              </div>
            ) : (
              <div className="flex gap-2 min-w-min pb-2">
                {generatedImages.map((imagePath, index) => (
                  <div
                    key={index}
                    className="h-56 w-40 bg-gray-800 rounded overflow-hidden flex-shrink-0 hover:ring-2 hover:ring-blue-500 transition-all cursor-pointer"
                  >
                    <img
                      src={`/images/${encodeURIComponent(imagePath)}`}
                      alt={`Generated ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload Modal */}
      {uploadBoxVisible && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-dark-surface p-6 rounded-lg max-w-md w-full mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold">Upload Image for Img2Img</h3>
              <button
                className="text-gray-400 hover:text-white"
                onClick={() => setUploadBoxVisible(false)}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                dragActive
                  ? 'border-purple-500 bg-purple-900/20'
                  : 'border-gray-600 hover:border-gray-500'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-lg mb-2">
                {dragActive ? 'Drop images here' : 'Drag & drop images'}
              </p>
              <p className="text-gray-400 text-sm mb-4">
                or click to select files
              </p>
              <button
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded"
                onClick={() => fileInputRef.current?.click()}
              >
                Select Images
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              className="hidden"
              onChange={handleFileInput}
            />

            <div className="mt-4 text-sm text-gray-400">
              <p>• Supported formats: JPG, PNG, WebP, GIF</p>
              <p>• Images will be automatically added to the generation queue</p>
              <p>• Default denoising strength: 0.7 (adjustable after upload)</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
