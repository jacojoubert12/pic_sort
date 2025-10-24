# AI Image Generation System Design

## Overview
A production-ready system for generating, managing, and comparing AI-generated images with full control over parameters and workflow.

## Core Features

### 1. Image Generation
- **txt2img**: Generate from text prompts
- **img2img**: Generate variations using reference images
- **LoRA Support**: Smart deduplication and merging of LoRA models
- **ADetailer Integration**: Face/hand/person refinement
- **Batch Processing**: Queue-based generation with progress tracking

### 2. Parameter Management
- **Parameter Inheritance**: Base settings from reference image, overridable per item
- **LoRA Deduplication**: Intelligent regex-based duplicate prevention
- **Metadata Extraction**: Parse parameters from PNG chunks
- **Template System**: Save/load common parameter sets

### 3. Queue System
- **Visual Queue**: Thumbnail grid with drag-and-drop reordering
- **Editable Items**: Click to modify individual queue items
- **Bulk Operations**: Add multiple images from selection
- **Progress Tracking**: Real-time status and API queue monitoring
- **Pause/Resume**: Stop after current item completes

### 4. User Interface
- **Unified Generate Tab**: Combined generation and queue management
- **Mobile Responsive**: Collapsible panels, touch gestures
- **Lightbox Viewer**: Pinch zoom, double-tap, pan controls
- **Recent Generations**: Auto-refreshing grid with quick actions
- **Explorer View**: List/grid toggle, bulk selection, filtering

## Workflow

### Basic Generation Flow
1. Select image(s) in Explorer or use "Select Image" button
2. Image metadata auto-populates generation parameters
3. Modify prompts, add LoRAs, adjust settings
4. Click FAB to add to queue or generate immediately
5. Monitor progress in queue section
6. View results in Recent Generations grid

### Reference Image Workflow
1. Set reference image (provides base parameters)
2. Each queue item inherits reference settings
3. Individual items can override any parameter
4. LoRAs merge intelligently without duplication

### Bulk Regeneration Workflow
1. Enable select mode in Explorer
2. Select multiple images
3. "Add to Queue" bulk action
4. Edit individual items as needed
5. Process queue with pause capability

## Technical Implementation

### Parameter Inheritance Logic
```javascript
// Priority order (highest to lowest):
// 1. User edits on queue item
// 2. Original image parameters
// 3. Reference image parameters
// 4. Default values

function mergeParameters(queueItem, referenceImage) {
    const merged = {
        // Start with defaults
        ...DEFAULT_PARAMS,
        
        // Apply reference image settings
        ...(referenceImage?.params || {}),
        
        // Apply original image settings
        ...(queueItem.metadata || {}),
        
        // Apply user edits (highest priority)
        ...(queueItem.userEdits || {})
    };
    
    // Special handling for prompts (append, don't replace)
    if (referenceImage?.params?.prompt && !queueItem.userEdits?.prompt) {
        merged.prompt = appendPrompts(
            referenceImage.params.prompt,
            queueItem.metadata?.prompt || ''
        );
    }
    
    // LoRA deduplication
    merged.loras = deduplicateLoras(
        extractLoras(merged.prompt),
        merged.loras || ''
    );
    
    return merged;
}
```

### LoRA Management
```javascript
// Extract and deduplicate LoRAs
function processLoras(basePrompt, loraField) {
    // Extract LoRAs from field
    const lorasToAdd = loraField.match(/<lora:[^>]+>/g) || [];
    const triggerWords = extractTriggerWords(lorasToAdd);
    
    // Remove duplicates from base prompt
    let cleanPrompt = basePrompt;
    lorasToAdd.forEach(lora => {
        const regex = new RegExp(escapeRegex(lora), 'g');
        cleanPrompt = cleanPrompt.replace(regex, '');
    });
    
    // Remove trigger words
    triggerWords.forEach(trigger => {
        const regex = new RegExp(`\\b${escapeRegex(trigger)}\\b`, 'gi');
        cleanPrompt = cleanPrompt.replace(regex, '');
    });
    
    // Rebuild prompt
    return {
        prompt: cleanPrompt.trim(),
        loras: lorasToAdd.join(', '),
        finalPrompt: `${cleanPrompt}, ${lorasToAdd.join(', ')}`
    };
}
```

## UI Components

### Generate Tab Layout
```
┌─────────────────────────────────────────────────┐
│ Header: Queue Status | Process/Clear Buttons    │
├─────────────────┬───────────────────────────────┤
│                 │                               │
│ Generation      │  Queue Grid                   │
│ Settings        │  ┌───┬───┬───┐               │
│                 │  │ 1 │ 2 │ 3 │               │
│ - Reference     │  └───┴───┴───┘               │
│ - Prompts       │                               │
│ - LoRAs         │  Recent Generations           │
│ - Settings      │  ┌───┬───┬───┬───┐           │
│ - Selected Img  │  │   │   │   │   │           │
│                 │  └───┴───┴───┴───┘           │
├─────────────────┴───────────────────────────────┤
│ Status Bar / Progress Indicator                 │
└─────────────────────────────────────────────────┘
     [FAB: Generate/Add to Queue]
```

### Mobile Optimizations
- Collapsible filter panels
- Bottom-positioned lightbox controls
- Touch-optimized spacing
- Floating action button
- Responsive grid layouts

## API Integration

### SD WebUI API Endpoints
- `/sdapi/v1/txt2img` - Text to image generation
- `/sdapi/v1/img2img` - Image to image generation
- `/sdapi/v1/progress` - Generation progress (if available)
- `/sdapi/v1/sd-models` - Available models

### Request Queue
- Sequential processing (SD limitation)
- Retry logic with exponential backoff
- Timeout handling (10 minutes)
- Error recovery and reporting

## Data Flow

### Generation Pipeline
1. **Input**: User parameters + reference + queue items
2. **Processing**: Parameter merging → LoRA dedup → Validation
3. **Request**: Build payload → Queue → Send to SD API
4. **Response**: Save to disk → Update UI → Refresh grids
5. **Result**: PNG with metadata → Display in Recent

### Storage Structure
```
/media/ai/Lexar/Other/Gen/incoming/output/image_compare/
├── 2024-01-15/
│   ├── txt2img/
│   │   ├── 00001-10-30-45.png
│   │   └── 00002-10-31-20.png
│   └── img2img/
│       └── 00001-10-35-15.png
└── 2024-01-16/
    └── txt2img/
        └── 00001-09-15-30.png
```

## Error Handling

### Common Issues
1. **Network Errors**: Retry with backoff
2. **Timeout**: Show clear message, allow retry
3. **Invalid Parameters**: Client-side validation
4. **Queue Corruption**: Local storage backup
5. **Memory Issues**: Pagination, lazy loading

## Testing Checklist

### Core Functionality
- [ ] Single image generation (txt2img)
- [ ] Reference image generation (img2img)
- [ ] LoRA deduplication working correctly
- [ ] ADetailer prompt inheritance
- [ ] Queue add/remove/reorder
- [ ] Parameter editing per queue item
- [ ] Bulk selection and queuing
- [ ] Progress tracking accurate

### UI/UX
- [ ] Mobile responsive layout
- [ ] Touch gestures working
- [ ] Lightbox zoom/pan smooth
- [ ] Auto-refresh recent generations
- [ ] Filters apply correctly
- [ ] Sort orders work on load

### Edge Cases
- [ ] Empty queue handling
- [ ] Network disconnect recovery
- [ ] Large batch processing
- [ ] Concurrent tab usage
- [ ] Parameter validation

### Performance
- [ ] Large directory loading
- [ ] Many images in queue
- [ ] Smooth scrolling
- [ ] Memory usage stable

## Future Enhancements
1. **Templates**: Save/load parameter presets
2. **History**: Track all generations with search
3. **Comparison**: Side-by-side parameter diffs
4. **Automation**: Schedule batch jobs
5. **Analytics**: Generation success rates, popular settings