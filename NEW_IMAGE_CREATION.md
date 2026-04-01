# New Image Creation Feature Specification

## Overview

The enhanced image creation system enables intelligent parameter inheritance, smart LoRA management, and streamlined batch processing for AI image generation. This builds upon the existing SD WebUI API integration while adding sophisticated parameter merging and queue management capabilities.

## Core Features

### 1. Smart Parameter Inheritance System

#### Parameter Priority (Highest to Lowest)
1. **User Manual Edits** - Direct parameter modifications in the UI
2. **Source Image Metadata** - Parameters extracted from PNG text chunks
3. **Reference Image Parameters** - Base settings from selected reference
4. **Application Defaults** - Fallback values

#### Implementation Logic
```typescript
interface GenerationParameters {
  // Core parameters
  prompt: string;
  negative_prompt: string;
  steps: number;
  sampler_name: string;
  cfg_scale: number;
  width: number;
  height: number;
  seed: number;

  // Advanced parameters
  batch_size: number;
  n_iter: number;
  denoising_strength?: number; // img2img only

  // LoRA management
  loras: LoRAEntry[];
  custom_lora_text: string;

  // ADetailer integration
  adetailer_enable: boolean;
  adetailer_prompt: string;
  adetailer_negative_prompt: string;
}

interface LoRAEntry {
  name: string;        // e.g., "cs-person-v1"
  weight: number;      // e.g., 0.8
  triggers: string[];  // e.g., ["cs woman"]
  category: 'character' | 'style' | 'concept' | 'technical';
}

function mergeParameters(
  sourceMetadata: Partial<GenerationParameters>,
  referenceParams: Partial<GenerationParameters>,
  userEdits: Partial<GenerationParameters>,
  defaults: GenerationParameters
): GenerationParameters {
  // Start with defaults
  let merged = { ...defaults };

  // Apply reference image parameters
  if (referenceParams) {
    merged = { ...merged, ...referenceParams };
  }

  // Apply source image metadata
  if (sourceMetadata) {
    merged = { ...merged, ...sourceMetadata };
  }

  // Apply user edits (highest priority)
  if (userEdits) {
    merged = { ...merged, ...userEdits };
  }

  // Special handling for prompts (additive)
  merged.prompt = buildFinalPrompt(
    sourceMetadata.prompt || '',
    referenceParams.prompt || '',
    userEdits.prompt || '',
    merged.loras,
    merged.custom_lora_text
  );

  // Process ADetailer with same LoRA logic
  merged.adetailer_prompt = processADetailerPrompt(
    merged.adetailer_prompt,
    merged.loras
  );

  return merged;
}
```

### 2. Advanced LoRA Management

#### Pattern Recognition and Replacement
```typescript
interface LoRAPattern {
  pattern: RegExp;
  replacement: string;
  triggers: string[];
}

const LORA_PATTERNS: LoRAPattern[] = [
  {
    pattern: /<cs:([^>]+)>/g,
    replacement: '<lora:cs-$1:0.8>',
    triggers: ['cs woman']
  },
  {
    pattern: /<csn:([^>]+)>/g,
    replacement: '<lora:csn-$1:0.8>',
    triggers: ['csn nude']
  },
  {
    pattern: /<style:([^>]+)>/g,
    replacement: '<lora:style-$1:0.6>',
    triggers: []
  }
];

function processLoRAPatterns(text: string): ProcessedLoRA {
  let processedText = text;
  const detectedLoras: LoRAEntry[] = [];
  const addedTriggers: string[] = [];

  LORA_PATTERNS.forEach(pattern => {
    const matches = [...text.matchAll(pattern.pattern)];

    matches.forEach(match => {
      const [fullMatch, identifier] = match;

      // Replace pattern with full LoRA syntax
      processedText = processedText.replace(fullMatch, pattern.replacement.replace('$1', identifier));

      // Track detected LoRA
      detectedLoras.push({
        name: `${pattern.replacement.split('-')[0]}-${identifier}`,
        weight: extractWeightFromPattern(pattern.replacement),
        triggers: pattern.triggers,
        category: categorizeLoRA(identifier)
      });

      // Add triggers to text if not already present
      pattern.triggers.forEach(trigger => {
        if (!processedText.toLowerCase().includes(trigger.toLowerCase())) {
          addedTriggers.push(trigger);
        }
      });
    });
  });

  // Add triggers to beginning of prompt
  if (addedTriggers.length > 0) {
    processedText = `${addedTriggers.join(', ')}, ${processedText}`;
  }

  return {
    text: processedText.trim(),
    loras: detectedLoras,
    triggers: addedTriggers
  };
}
```

#### LoRA Deduplication
```typescript
function deduplicateLoRAs(existingPrompt: string, newLoRAs: LoRAEntry[]): string {
  let cleanedPrompt = existingPrompt;

  newLoRAs.forEach(lora => {
    // Remove existing instances of this LoRA
    const loraRegex = new RegExp(`<lora:${lora.name}:[^>]*>`, 'gi');
    cleanedPrompt = cleanedPrompt.replace(loraRegex, '');

    // Remove associated trigger words to avoid duplication
    lora.triggers.forEach(trigger => {
      const triggerRegex = new RegExp(`\\b${escapeRegex(trigger)}\\b`, 'gi');
      cleanedPrompt = cleanedPrompt.replace(triggerRegex, '');
    });
  });

  // Clean up extra commas and spaces
  cleanedPrompt = cleanedPrompt
    .replace(/,\s*,/g, ',')
    .replace(/,\s*$/, '')
    .replace(/^\s*,/, '')
    .trim();

  return cleanedPrompt;
}
```

### 3. Queue Management System

#### Queue Item Structure
```typescript
interface QueueItem {
  id: string;
  type: 'txt2img' | 'img2img';

  // Source information
  sourceImage?: string;     // Path to source image
  sourceName: string;       // Display name

  // Generation parameters
  originalParams: GenerationParameters;  // From source metadata
  userEdits: Partial<GenerationParameters>;  // User modifications
  finalParams: GenerationParameters;     // Computed final parameters

  // Status tracking
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress?: number;        // 0-100 for processing items
  error?: string;          // Error message if failed

  // Results
  generatedImages?: string[];  // Paths to generated images
  generationTime?: number;     // Time taken in seconds

  // UI state
  expanded: boolean;        // Whether details are shown
  selected: boolean;       // For bulk operations
}

interface GenerationQueue {
  items: QueueItem[];
  processing: boolean;
  currentIndex: number;
  referenceImage?: string;  // Global reference for all items

  // Statistics
  totalCompleted: number;
  totalFailed: number;
  totalTime: number;
}
```

#### Queue Operations
```typescript
class QueueManager {
  private queue: GenerationQueue = {
    items: [],
    processing: false,
    currentIndex: -1,
    totalCompleted: 0,
    totalFailed: 0,
    totalTime: 0
  };

  // Add items to queue
  addItem(item: Omit<QueueItem, 'id' | 'status' | 'finalParams'>): void {
    const queueItem: QueueItem = {
      ...item,
      id: generateId(),
      status: 'pending',
      finalParams: this.computeFinalParams(item),
      expanded: false,
      selected: false
    };

    this.queue.items.push(queueItem);
    this.notifyChange();
  }

  // Bulk add from selected images
  addFromSelection(imagePaths: string[]): Promise<void> {
    return Promise.all(
      imagePaths.map(async (path) => {
        const metadata = await this.extractMetadata(path);
        const name = path.split('/').pop() || 'Unknown';

        this.addItem({
          type: metadata.denoising_strength ? 'img2img' : 'txt2img',
          sourceImage: path,
          sourceName: name,
          originalParams: metadata,
          userEdits: {}
        });
      })
    );
  }

  // Process queue sequentially
  async processQueue(): Promise<void> {
    if (this.queue.processing) return;

    this.queue.processing = true;
    this.queue.currentIndex = 0;

    for (let i = 0; i < this.queue.items.length; i++) {
      const item = this.queue.items[i];

      if (item.status !== 'pending') continue;

      this.queue.currentIndex = i;
      item.status = 'processing';
      this.notifyChange();

      try {
        const startTime = Date.now();
        const result = await this.generateImage(item);
        const endTime = Date.now();

        item.status = 'completed';
        item.generatedImages = result.images;
        item.generationTime = (endTime - startTime) / 1000;

        this.queue.totalCompleted++;
        this.queue.totalTime += item.generationTime;

      } catch (error) {
        item.status = 'failed';
        item.error = error.message;
        this.queue.totalFailed++;
      }

      this.notifyChange();

      // Check for pause/stop conditions
      if (this.shouldPause()) break;
    }

    this.queue.processing = false;
    this.queue.currentIndex = -1;
    this.notifyChange();
  }

  // Parameter computation
  private computeFinalParams(item: QueueItem): GenerationParameters {
    const referenceParams = this.queue.referenceImage
      ? this.extractMetadata(this.queue.referenceImage)
      : {};

    return mergeParameters(
      item.originalParams,
      referenceParams,
      item.userEdits,
      DEFAULT_GENERATION_PARAMS
    );
  }
}
```

### 4. UI Components

#### Queue Management Interface
```typescript
interface QueuePanelProps {
  queue: GenerationQueue;
  onUpdateItem: (id: string, updates: Partial<QueueItem>) => void;
  onRemoveItem: (id: string) => void;
  onProcessQueue: () => void;
  onPauseQueue: () => void;
  onClearQueue: () => void;
}

const QueuePanel: React.FC<QueuePanelProps> = ({
  queue,
  onUpdateItem,
  onRemoveItem,
  onProcessQueue,
  onPauseQueue,
  onClearQueue
}) => {
  return (
    <div className="queue-panel">
      {/* Queue Header */}
      <div className="queue-header">
        <h3>Generation Queue ({queue.items.length})</h3>
        <div className="queue-actions">
          <button
            onClick={onProcessQueue}
            disabled={queue.processing || queue.items.length === 0}
            className="btn-primary"
          >
            {queue.processing ? 'Processing...' : 'Process Queue'}
          </button>

          {queue.processing && (
            <button onClick={onPauseQueue} className="btn-secondary">
              Pause
            </button>
          )}

          <button
            onClick={onClearQueue}
            disabled={queue.processing}
            className="btn-danger"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Queue Progress */}
      {queue.processing && (
        <div className="queue-progress">
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${(queue.currentIndex / queue.items.length) * 100}%` }}
            />
          </div>
          <div className="progress-text">
            Processing {queue.currentIndex + 1} of {queue.items.length}
          </div>
        </div>
      )}

      {/* Queue Items */}
      <div className="queue-items">
        {queue.items.map((item, index) => (
          <QueueItemCard
            key={item.id}
            item={item}
            index={index}
            isActive={index === queue.currentIndex}
            onUpdate={(updates) => onUpdateItem(item.id, updates)}
            onRemove={() => onRemoveItem(item.id)}
          />
        ))}
      </div>

      {/* Queue Statistics */}
      <div className="queue-stats">
        <div>Completed: {queue.totalCompleted}</div>
        <div>Failed: {queue.totalFailed}</div>
        <div>Avg Time: {(queue.totalTime / Math.max(queue.totalCompleted, 1)).toFixed(1)}s</div>
      </div>
    </div>
  );
};
```

#### Parameter Editor
```typescript
interface ParameterEditorProps {
  item: QueueItem;
  referenceParams?: GenerationParameters;
  onUpdate: (updates: Partial<GenerationParameters>) => void;
}

const ParameterEditor: React.FC<ParameterEditorProps> = ({
  item,
  referenceParams,
  onUpdate
}) => {
  const [expandedSections, setExpandedSections] = useState({
    basic: true,
    advanced: false,
    loras: false,
    adetailer: false
  });

  return (
    <div className="parameter-editor">
      {/* Basic Parameters */}
      <CollapsibleSection
        title="Basic Parameters"
        expanded={expandedSections.basic}
        onToggle={() => setExpandedSections(prev => ({ ...prev, basic: !prev.basic }))}
      >
        <div className="param-grid">
          <TextArea
            label="Prompt"
            value={item.finalParams.prompt}
            onChange={(value) => onUpdate({ prompt: value })}
            placeholder="Enter generation prompt..."
          />

          <TextArea
            label="Negative Prompt"
            value={item.finalParams.negative_prompt}
            onChange={(value) => onUpdate({ negative_prompt: value })}
            placeholder="Enter negative prompt..."
          />

          <NumberInput
            label="Steps"
            value={item.finalParams.steps}
            min={1}
            max={150}
            onChange={(value) => onUpdate({ steps: value })}
          />

          <Select
            label="Sampler"
            value={item.finalParams.sampler_name}
            options={SAMPLER_OPTIONS}
            onChange={(value) => onUpdate({ sampler_name: value })}
          />

          <NumberInput
            label="CFG Scale"
            value={item.finalParams.cfg_scale}
            min={1}
            max={30}
            step={0.1}
            onChange={(value) => onUpdate({ cfg_scale: value })}
          />
        </div>
      </CollapsibleSection>

      {/* LoRA Management */}
      <CollapsibleSection
        title="LoRA Management"
        expanded={expandedSections.loras}
        onToggle={() => setExpandedSections(prev => ({ ...prev, loras: !prev.loras }))}
      >
        <LoRAEditor
          prompt={item.finalParams.prompt}
          customText={item.finalParams.custom_lora_text}
          onPromptChange={(value) => onUpdate({ prompt: value })}
          onCustomTextChange={(value) => onUpdate({ custom_lora_text: value })}
        />
      </CollapsibleSection>

      {/* Parameter Preview */}
      <div className="parameter-preview">
        <h4>Final Generation Parameters</h4>
        <pre className="params-json">
          {JSON.stringify(item.finalParams, null, 2)}
        </pre>
      </div>
    </div>
  );
};
```

### 5. Integration with Existing System

#### API Endpoint Extensions
```typescript
// New endpoints to add to existing server
app.post('/api/queue/add', async (req, res) => {
  const { items } = req.body;
  // Add items to generation queue
});

app.get('/api/queue/status', async (req, res) => {
  // Return current queue status
});

app.post('/api/queue/process', async (req, res) => {
  // Start processing queue
});

app.post('/api/queue/pause', async (req, res) => {
  // Pause queue processing
});

app.delete('/api/queue/clear', async (req, res) => {
  // Clear queue
});
```

#### Enhanced Metadata Extraction
```typescript
async function extractEnhancedMetadata(imagePath: string): Promise<GenerationParameters> {
  const metadata = await extractMetadata(imagePath); // Existing function

  // Process LoRA patterns in prompt
  const processedPrompt = processLoRAPatterns(metadata.prompt || '');

  return {
    ...metadata,
    prompt: processedPrompt.text,
    loras: processedPrompt.loras,
    custom_lora_text: '', // Will be populated by user
    adetailer_enable: detectADetailerUsage(metadata),
    adetailer_prompt: extractADetailerPrompt(metadata)
  };
}
```

## Implementation Plan

### Phase 1: Core Infrastructure (Week 1)
- [ ] Set up parameter merging system
- [ ] Implement LoRA pattern recognition
- [ ] Create queue data structures
- [ ] Basic UI components for parameter editing

### Phase 2: Queue Management (Week 2)
- [ ] Queue item creation and management
- [ ] Sequential processing system
- [ ] Progress tracking and status updates
- [ ] Error handling and retry logic

### Phase 3: UI Integration (Week 3)
- [ ] Queue panel component
- [ ] Parameter editor with collapsible sections
- [ ] Bulk selection and queue addition
- [ ] Preview and validation systems

### Phase 4: Advanced Features (Week 4)
- [ ] Reference image system
- [ ] ADetailer integration
- [ ] Export and save functionality
- [ ] Performance optimization

This new image creation system will provide users with unprecedented control over AI image generation while maintaining ease of use through intelligent parameter inheritance and smart automation.