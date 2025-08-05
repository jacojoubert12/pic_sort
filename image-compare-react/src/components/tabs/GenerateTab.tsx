import React, { useState, useEffect } from 'react';
import { DndContext, DragEndEvent, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { QueueManager } from '@/components/generate/QueueManager';
import { RecentGenerations } from '@/components/generate/RecentGenerations';
import { ReferenceImage } from '@/components/generate/ReferenceImage';
import { GenerationProgress } from '@/components/generate/GenerationProgress';
import { useStore } from '@/store/useStore';
import { generationApi, imageToBase64 } from '@/services/api';
import { processLoraReplacements, deduplicateLoraTags } from '@/utils/loraUtils';
import type { GenerationParams } from '@/types';

// Helper to handle cs/csn LoRA format
function processLoraFormat(prompt: string): string {
  // Replace <cs:*> with cs woman
  let processed = prompt.replace(/<cs:\*>/gi, 'cs woman');
  
  // Replace <csn:*> with csn nude
  processed = processed.replace(/<csn:\*>/gi, 'csn nude');
  
  return processed;
}

// Helper to remove cs/csn loras and trigger words
function cleanPromptForGeneration(prompt: string): string {
  // Remove cs woman and csn nude trigger words
  let cleaned = prompt
    .replace(/\bcs\s+woman\b/gi, '')
    .replace(/\bcsn\s+nude\b/gi, '')
    .replace(/,\s*,/g, ',') // Remove double commas
    .replace(/^\s*,\s*/, '') // Remove leading comma
    .replace(/\s*,\s*$/, '') // Remove trailing comma
    .trim();
  
  // Remove cs/csn lora tags
  cleaned = cleaned.replace(/<lora:[^>]*cs[^>]*:[^>]+>/gi, '');
  
  return cleaned;
}

// Merge prompts without duplicates
function mergePrompts(base: string, additional: string): string {
  if (!base) return additional;
  if (!additional) return base;
  
  // Split into individual items
  const baseItems = base.split(',').map(s => s.trim()).filter(Boolean);
  const additionalItems = additional.split(',').map(s => s.trim()).filter(Boolean);
  
  // Merge without duplicates
  const merged = new Set([...baseItems, ...additionalItems]);
  
  return Array.from(merged).join(', ');
}

export const GenerateTab: React.FC = () => {
  const {
    queue,
    isProcessingQueue,
    currentQueueIndex,
    referenceImage,
    settings,
    updateSettings,
    updateQueueItem,
    setProcessingQueue,
    setCurrentQueueIndex,
    setReferenceImage,
  } = useStore();
  
  const [progress, setProgress] = useState<number>(0);
  const [currentGenerating, setCurrentGenerating] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [loraText, setLoraText] = useState('<lora:cs-000002:0.7> cs woman, <lora:csn:0.6> csn nude');
  const [adetailerPrompt, setAdetailerPrompt] = useState('<lora:cs-000002:0.7> cs woman, <lora:csn:0.6> csn nude');
  const [adetailerNegPrompt, setAdetailerNegPrompt] = useState('');
  
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor)
  );
  
  // Update default params when reference image changes
  useEffect(() => {
    if (referenceImage) {
      generationApi.getImageMetadata(referenceImage).then(metadata => {
        if (metadata) {
          // Don't clean prompts here - keep them as is for display
          updateSettings({
            defaultParams: {
              ...settings.defaultParams,
              prompt: metadata.prompt || settings.defaultParams.prompt || '',
              negative_prompt: metadata.negative_prompt || settings.defaultParams.negative_prompt || '',
              steps: metadata.steps || settings.defaultParams.steps || 20,
              cfg_scale: metadata.cfg_scale || settings.defaultParams.cfg_scale || 7,
              width: metadata.width || settings.defaultParams.width || 512,
              height: metadata.height || settings.defaultParams.height || 512,
              sampler_name: metadata.sampler_name || settings.defaultParams.sampler_name || 'Euler a',
              seed: metadata.seed || settings.defaultParams.seed || -1,
            }
          });
        }
      }).catch(console.error);
    }
  }, [referenceImage]);
  
  // Handle drag end for both queue reordering and reference image drop
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over) return;
    
    // Check if dropped on reference image
    if (over.id === 'reference-image-drop') {
      const draggedItem = queue.find(item => item.id === active.id);
      if (draggedItem) {
        setReferenceImage(draggedItem.imagePath);
      }
      return;
    }
    
    // Otherwise handle queue reordering
    if (active.id !== over.id) {
      const oldIndex = queue.findIndex(item => item.id === active.id);
      const newIndex = queue.findIndex(item => item.id === over.id);
      
      if (oldIndex !== -1 && newIndex !== -1) {
        const newQueue = arrayMove(queue, oldIndex, newIndex);
        useStore.setState({ queue: newQueue });
      }
    }
  };
  
  // Process queue
  const processQueue = async () => {
    if (isProcessingQueue || queue.length === 0) return;
    
    setProcessingQueue(true);
    setIsPaused(false);
    
    for (let i = currentQueueIndex; i < queue.length; i++) {
      if (isPaused) break;
      
      const item = queue[i];
      setCurrentQueueIndex(i);
      setCurrentGenerating(item.imagePath);
      
      try {
        updateQueueItem(item.id, { status: 'processing' });
        
        // Get original image metadata
        const metadata = await generationApi.getImageMetadata(item.imagePath);
        
        // Build generation parameters - start with defaults
        let params: GenerationParams = {
          prompt: settings.defaultParams.prompt || '',
          negative_prompt: settings.defaultParams.negative_prompt || '',
          steps: settings.defaultParams.steps || 20,
          cfg_scale: settings.defaultParams.cfg_scale || 7,
          width: settings.defaultParams.width || 512,
          height: settings.defaultParams.height || 512,
          sampler_name: settings.defaultParams.sampler_name || 'Euler a',
          seed: -1, // Always random for variations
        };
        
        // Merge metadata if available - especially width/height from queued image
        if (metadata) {
          if (metadata.prompt) params.prompt = metadata.prompt;
          if (metadata.negative_prompt) params.negative_prompt = metadata.negative_prompt;
          if (metadata.steps) params.steps = metadata.steps;
          if (metadata.cfg_scale) params.cfg_scale = metadata.cfg_scale;
          // Always use dimensions from the queued image
          if (metadata.width) params.width = metadata.width;
          if (metadata.height) params.height = metadata.height;
          if (metadata.sampler_name) params.sampler_name = metadata.sampler_name;
        }
        
        // Apply custom params on top
        if (item.customParams) {
          params = { ...params, ...item.customParams };
        }
        
        // Clean prompts from cs/csn
        params.prompt = cleanPromptForGeneration(params.prompt || '');
        params.negative_prompt = cleanPromptForGeneration(params.negative_prompt || '');
        
        // Handle reference image
        if (item.referenceImage || referenceImage) {
          const refPath = item.referenceImage || referenceImage!;
          const refMetadata = await generationApi.getImageMetadata(refPath);
          
          // Clean reference prompts
          const cleanRefPrompt = cleanPromptForGeneration(refMetadata.prompt || '');
          const cleanRefNegPrompt = cleanPromptForGeneration(refMetadata.negative_prompt || '');
          
          // Merge prompts
          params.prompt = mergePrompts(params.prompt, cleanRefPrompt);
          params.negative_prompt = mergePrompts(params.negative_prompt, cleanRefNegPrompt);
          
          // Reference seed but keep dimensions from queued image
          params.seed = refMetadata.seed || params.seed;
          // Don't override width/height if they came from the queued image metadata
          if (!metadata?.width && refMetadata.width) params.width = refMetadata.width;
          if (!metadata?.height && refMetadata.height) params.height = refMetadata.height;
          
          // Other params from reference unless custom params override
          if (!item.customParams?.steps) params.steps = refMetadata.steps || params.steps;
          if (!item.customParams?.cfg_scale) params.cfg_scale = refMetadata.cfg_scale || params.cfg_scale;
          if (!item.customParams?.sampler_name) params.sampler_name = refMetadata.sampler_name || params.sampler_name;
          
          // Set up img2img if enabled
          if (settings.defaultParams.enable_img2img !== false) {
            params.init_images = [await imageToBase64(refPath)];
            params.denoising_strength = item.customParams?.denoising_strength || settings.defaultParams.denoising_strength || 0.75;
          }
        } else if (settings.defaultParams.enable_img2img !== false && item.imagePath) {
          // Use queue item image for img2img if no reference image
          params.init_images = [await imageToBase64(item.imagePath)];
          params.denoising_strength = item.customParams?.denoising_strength || settings.defaultParams.denoising_strength || 0.75;
        }
        
        // Add loras from text box
        if (loraText) {
          // Process LoRA format first
          const processedLora = processLoraFormat(loraText);
          params.prompt = params.prompt ? `${params.prompt}, ${processedLora}` : processedLora;
        }
        
        // Add adetailer prompts
        if (adetailerPrompt) {
          // Process LoRA format for ADetailer too
          const processedAdetailer = processLoraFormat(adetailerPrompt);
          params.prompt = params.prompt ? `${params.prompt}, ${processedAdetailer}` : processedAdetailer;
        }
        if (adetailerNegPrompt) {
          params.negative_prompt = params.negative_prompt ? `${params.negative_prompt}, ${adetailerNegPrompt}` : adetailerNegPrompt;
        }
        
        // Apply LoRA replacements
        params.prompt = processLoraReplacements(params.prompt, settings.loraReplacements);
        params.negative_prompt = processLoraReplacements(params.negative_prompt, settings.loraReplacements);
        
        // Deduplicate LoRA tags
        params.prompt = deduplicateLoraTags(params.prompt);
        params.negative_prompt = deduplicateLoraTags(params.negative_prompt);
        
        // Generate image
        await generationApi.generateImage(params);
        
        updateQueueItem(item.id, { status: 'completed' });
      } catch (error) {
        console.error('Generation failed:', error);
        updateQueueItem(item.id, { 
          status: 'error', 
          error: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
      
      // Small delay between generations
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    setProcessingQueue(false);
    setCurrentGenerating(null);
    setCurrentQueueIndex(0);
  };
  
  const pauseQueue = () => {
    setIsPaused(true);
  };
  
  // Poll for progress while generating
  useEffect(() => {
    if (!isProcessingQueue || !currentGenerating) {
      setProgress(0);
      return;
    }
    
    const interval = setInterval(async () => {
      const progressData = await generationApi.getProgress();
      if (progressData && progressData.progress) {
        setProgress(progressData.progress * 100);
      }
    }, 500);
    
    return () => clearInterval(interval);
  }, [isProcessingQueue, currentGenerating]);
  
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[calc(100vh-120px)]">
        {/* Left: Queue and Controls */}
        <div className="lg:col-span-2 space-y-6 overflow-y-auto">
          {/* Queue Status */}
          <div className="bg-dark-surface p-4 rounded-lg">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">Generation Queue</h2>
              <div className="flex gap-4">
                <span>Queue: {queue.length} items</span>
                {isProcessingQueue && (
                  <span className="text-green-400">Processing...</span>
                )}
              </div>
            </div>
            
            {/* Queue Controls */}
            <div className="flex gap-2 mb-4">
              {!isProcessingQueue ? (
                <button
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 rounded disabled:opacity-50"
                  onClick={processQueue}
                  disabled={queue.length === 0}
                >
                  Process Queue
                </button>
              ) : (
                <button
                  className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 rounded"
                  onClick={pauseQueue}
                >
                  Pause After Current
                </button>
              )}
              <button
                className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded"
                onClick={() => useStore.getState().clearQueue()}
              >
                Clear Queue
              </button>
            </div>
            
            {/* Progress */}
            {isProcessingQueue && currentGenerating && (
              <GenerationProgress
                currentImage={currentGenerating}
                progress={progress}
                queuePosition={currentQueueIndex + 1}
                totalItems={queue.length}
              />
            )}
          </div>
          
          {/* Generation Settings */}
          <div className="bg-dark-surface p-4 rounded-lg space-y-6">
            <div>
              <h3 className="text-lg font-bold mb-4">Generation Settings</h3>
              <div className="space-y-4">
                {/* LoRA text box */}
                <div>
                  <label className="block text-sm font-medium mb-1">Additional LoRAs</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                    placeholder="e.g., <lora:style_name:0.5>"
                    value={loraText}
                    onChange={(e) => setLoraText(e.target.value)}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    These LoRAs will be added to all generations
                  </p>
                </div>
                
                {/* ADetailer prompts */}
                <div>
                  <label className="block text-sm font-medium mb-1">ADetailer Prompt</label>
                  <textarea
                    className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                    rows={2}
                    placeholder="Additional prompts for ADetailer..."
                    value={adetailerPrompt}
                    onChange={(e) => setAdetailerPrompt(e.target.value)}
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">ADetailer Negative Prompt</label>
                  <textarea
                    className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                    rows={2}
                    placeholder="Additional negative prompts for ADetailer..."
                    value={adetailerNegPrompt}
                    onChange={(e) => setAdetailerNegPrompt(e.target.value)}
                  />
                </div>
              </div>
            </div>
            
            {/* Default Parameters */}
            <div>
              <h3 className="text-lg font-bold mb-4">Default Parameters</h3>
              <div className="space-y-3">
                {/* Prompt fields */}
                <div>
                  <label className="text-xs text-gray-400">Prompt</label>
                  <textarea
                    className="w-full px-2 py-1 bg-dark-bg rounded border border-gray-600 text-sm"
                    value={settings.defaultParams.prompt || ''}
                    onChange={(e) => updateSettings({
                      defaultParams: { ...settings.defaultParams, prompt: e.target.value }
                    })}
                    rows={3}
                    placeholder="Default prompt..."
                  />
                </div>
                
                <div>
                  <label className="text-xs text-gray-400">Negative Prompt</label>
                  <textarea
                    className="w-full px-2 py-1 bg-dark-bg rounded border border-gray-600 text-sm"
                    value={settings.defaultParams.negative_prompt || ''}
                    onChange={(e) => updateSettings({
                      defaultParams: { ...settings.defaultParams, negative_prompt: e.target.value }
                    })}
                    rows={2}
                    placeholder="Default negative prompt..."
                  />
                </div>
                
                {/* Other parameters */}
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <label className="text-xs text-gray-400">Steps</label>
                    <input
                      type="number"
                      className="w-full px-2 py-1 bg-dark-bg rounded border border-gray-600"
                      value={settings.defaultParams.steps}
                      onChange={(e) => updateSettings({
                        defaultParams: { ...settings.defaultParams, steps: parseInt(e.target.value) }
                      })}
                      min={1}
                      max={150}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400">CFG Scale</label>
                    <input
                      type="number"
                      className="w-full px-2 py-1 bg-dark-bg rounded border border-gray-600"
                      value={settings.defaultParams.cfg_scale}
                      onChange={(e) => updateSettings({
                        defaultParams: { ...settings.defaultParams, cfg_scale: parseFloat(e.target.value) }
                      })}
                      min={1}
                      max={30}
                      step={0.5}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400">Width</label>
                    <input
                      type="number"
                      className="w-full px-2 py-1 bg-dark-bg rounded border border-gray-600"
                      value={settings.defaultParams.width}
                      onChange={(e) => updateSettings({
                        defaultParams: { ...settings.defaultParams, width: parseInt(e.target.value) }
                      })}
                      min={64}
                      max={2048}
                      step={64}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400">Height</label>
                    <input
                      type="number"
                      className="w-full px-2 py-1 bg-dark-bg rounded border border-gray-600"
                      value={settings.defaultParams.height}
                      onChange={(e) => updateSettings({
                        defaultParams: { ...settings.defaultParams, height: parseInt(e.target.value) }
                      })}
                      min={64}
                      max={2048}
                      step={64}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs text-gray-400">Sampler</label>
                    <select
                      className="w-full px-2 py-1 bg-dark-bg rounded border border-gray-600"
                      value={settings.defaultParams.sampler_name}
                      onChange={(e) => updateSettings({
                        defaultParams: { ...settings.defaultParams, sampler_name: e.target.value }
                      })}
                    >
                      <option value="Euler a">Euler a</option>
                      <option value="Euler">Euler</option>
                      <option value="LMS">LMS</option>
                      <option value="Heun">Heun</option>
                      <option value="DPM2">DPM2</option>
                      <option value="DPM2 a">DPM2 a</option>
                      <option value="DPM++ 2S a">DPM++ 2S a</option>
                      <option value="DPM++ 2M">DPM++ 2M</option>
                      <option value="DPM++ SDE">DPM++ SDE</option>
                      <option value="DPM++ 2M SDE">DPM++ 2M SDE</option>
                      <option value="DPM fast">DPM fast</option>
                      <option value="DPM adaptive">DPM adaptive</option>
                      <option value="LMS Karras">LMS Karras</option>
                      <option value="DPM2 Karras">DPM2 Karras</option>
                      <option value="DPM2 a Karras">DPM2 a Karras</option>
                      <option value="DPM++ 2S a Karras">DPM++ 2S a Karras</option>
                      <option value="DPM++ 2M Karras">DPM++ 2M Karras</option>
                      <option value="DPM++ SDE Karras">DPM++ SDE Karras</option>
                      <option value="DPM++ 2M SDE Karras">DPM++ 2M SDE Karras</option>
                      <option value="DDIM">DDIM</option>
                      <option value="PLMS">PLMS</option>
                      <option value="UniPC">UniPC</option>
                    </select>
                  </div>
                </div>
                
                {/* Show info if reference image is set */}
                {referenceImage && (
                  <div className="mt-3 space-y-3">
                    <div className="text-xs text-gray-400">
                      <p>Parameters populated from reference image</p>
                    </div>
                    
                    {/* Img2Img Settings */}
                    <div className="p-3 bg-dark-bg rounded-lg border border-gray-700">
                      <h4 className="text-sm font-medium mb-2">Image to Image Settings</h4>
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="enable-img2img"
                            checked={settings.defaultParams.enable_img2img !== false}
                            onChange={(e) => updateSettings({
                              defaultParams: { ...settings.defaultParams, enable_img2img: e.target.checked }
                            })}
                            className="rounded"
                          />
                          <label htmlFor="enable-img2img" className="text-sm">
                            Enable img2img for all queue items
                          </label>
                        </div>
                        
                        <div>
                          <label className="text-xs text-gray-400">Denoising Strength</label>
                          <input
                            type="range"
                            className="w-full"
                            value={settings.defaultParams.denoising_strength || 0.75}
                            onChange={(e) => updateSettings({
                              defaultParams: { ...settings.defaultParams, denoising_strength: parseFloat(e.target.value) }
                            })}
                            min={0}
                            max={1}
                            step={0.05}
                          />
                          <div className="flex justify-between text-xs text-gray-500 mt-1">
                            <span>0 (identical)</span>
                            <span className="font-medium">{(settings.defaultParams.denoising_strength || 0.75).toFixed(2)}</span>
                            <span>1 (new)</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          
          {/* Queue Items */}
          <div className="bg-dark-surface p-4 rounded-lg">
            <QueueManager />
          </div>
        </div>
        
        {/* Right: Reference and Recent */}
        <div className="space-y-6">
          {/* Reference Image */}
          <div className="bg-dark-surface p-4 rounded-lg">
            <h3 className="text-lg font-bold mb-4">Reference Image</h3>
            <ReferenceImage />
          </div>
          
          {/* Recent Generations */}
          <div className="bg-dark-surface p-4 rounded-lg overflow-hidden" style={{ maxHeight: '50vh' }}>
            <RecentGenerations />
          </div>
        </div>
      </div>
    </DndContext>
  );
};

