# Pic Sort App Overhaul - Design Document

## Executive Summary

The current pic sort app has two implementations:
1. **image-compare** - Fully functional Node.js/Express server with HTML/JS frontend
2. **image-compare-react** - Incomplete React rewrite missing critical features

This document outlines a complete overhaul to create a modern, performant, and feature-complete image management and generation system.

## Current State Analysis

### Working Features (image-compare)
- ✅ Complete Express.js backend with all API endpoints
- ✅ Image scoring and comparison system
- ✅ Directory navigation and image scanning
- ✅ AI image generation (txt2img/img2img) via SD WebUI API
- ✅ Metadata extraction and PNG text chunk support
- ✅ Export and bulk operations
- ✅ Recent generations tracking
- ✅ Queue management for SD API requests
- ✅ Full CORS support and network access

### Incomplete Features (image-compare-react)
- ❌ Missing proper Settings tab functionality
- ❌ Broken directory navigation in Explorer
- ❌ No bulk operations or select mode
- ❌ Missing Compare tab marking system
- ❌ Results tab shows same data as Explorer
- ❌ Generation parameter inheritance incomplete
- ❌ Poor mobile optimization
- ❌ Limited grid layout (only 2 columns)

## Overhaul Strategy

### Phase 1: Foundation & Server Integration
1. **Unified Backend**: Use the proven image-compare server as the backend
2. **API Standardization**: Ensure React frontend uses all existing endpoints
3. **Data Model Alignment**: Match React state to backend data structures
4. **Performance Foundation**: Implement virtual scrolling and lazy loading

### Phase 2: Feature Parity
1. **Settings Tab Restoration**: Full directory management and configuration
2. **Explorer Enhancement**: Proper directory navigation and bulk operations
3. **Compare System**: Complete voting and marking functionality
4. **Results Filtering**: Show only scored/marked images
5. **Generation Logic**: Proper parameter inheritance and LoRA management

### Phase 3: User Experience
1. **Layout Optimization**: Dynamic grid columns and full-width utilization
2. **Mobile Experience**: Touch gestures, responsive design, collapsible UI
3. **Lightbox Enhancement**: Zoom, pan, keyboard navigation
4. **Bulk Operations**: Multi-select and batch processing

### Phase 4: Advanced Features
1. **Smart Image Creation**: Enhanced parameter merging and queue management
2. **Performance Optimization**: Caching, prefetching, and memory management
3. **Workflow Improvements**: Keyboard shortcuts and power user features
4. **Analytics**: Usage tracking and performance metrics

## Core Architecture

### Backend (Keep Existing)
- **Server**: image-compare/server.js (proven and complete)
- **Data Storage**: JSON files in data/ directory
- **Image Serving**: Absolute path serving via /images/ route
- **API Endpoints**: All existing /api/ routes maintained
- **SD Integration**: Queue-based generation with timeout handling

### Frontend (React Overhaul)
```
src/
├── components/
│   ├── tabs/                  # Main tab components
│   ├── common/               # Reusable UI components
│   ├── explorer/             # Image grid, lightbox, filters
│   ├── compare/              # Comparison interface
│   ├── generate/             # Generation queue and settings
│   └── settings/             # Configuration interface
├── services/                 # API client and data fetching
├── store/                    # Zustand state management
├── types/                    # TypeScript definitions
└── utils/                    # Helper functions
```

### State Management
- **Global State**: Zustand for cross-component data
- **Local State**: React hooks for UI-specific state
- **Persistence**: localStorage for user preferences
- **Server Sync**: Optimistic updates with background sync

## New Image Creation Functionality

### Smart Parameter Inheritance
```typescript
interface GenerationParams {
  // Base parameters from reference image
  prompt: string;
  negative_prompt: string;
  steps: number;
  sampler_name: string;
  cfg_scale: number;
  width: number;
  height: number;
  seed: number;

  // Enhanced features
  loras: LoRAConfig[];
  adetailer_prompts: string[];
  batch_size: number;
  denoising_strength?: number;
}

interface LoRAConfig {
  name: string;
  weight: number;
  triggers: string[];
}
```

### Generation Workflow
1. **Queue Building**: Add images from Explorer or manual entry
2. **Parameter Merging**: Inherit from reference + override per item
3. **LoRA Management**: Automatic deduplication and trigger word handling
4. **Preview Mode**: Show final parameters before generation
5. **Batch Processing**: Queue-based generation with progress tracking
6. **Result Integration**: Auto-import results into current directory

### Advanced LoRA Handling
- **Pattern Recognition**: Detect `<cs:*>` and `<csn:*>` patterns
- **Trigger Injection**: Auto-add "cs woman" and "csn nude" triggers
- **Deduplication**: Remove conflicting LoRAs from base prompts
- **ADetailer Integration**: Apply same LoRA logic to face refinement prompts

## Key Features Specification

### Enhanced Explorer Tab
```typescript
interface ExplorerFeatures {
  // Directory navigation
  directoryTree: boolean;        // Collapsible directory dropdown
  breadcrumbs: boolean;          // Current path navigation
  subDirectoryFilter: boolean;   // Filter to specific subdirectory

  // Display options
  viewMode: 'grid' | 'list';     // Toggle between layouts
  gridColumns: number;           // Dynamic based on screen width
  sortBy: 'newest' | 'oldest' | 'score' | 'name';

  // Selection and bulk operations
  selectMode: boolean;           // Multi-select toggle
  bulkActions: BulkAction[];     // Mark, score, queue operations

  // Performance
  virtualScrolling: boolean;     // Handle thousands of images
  lazyLoading: boolean;          // Intersection Observer
  infiniteScroll: boolean;       // Pagination
}
```

### Compare Tab Enhancement
```typescript
interface CompareFeatures {
  // Core functionality
  randomPairSelection: boolean;  // Unscored images only
  scoreAdjustment: boolean;      // Winner +5, loser -2
  quickMarking: boolean;         // Status dropdown per image

  // Actions
  skipBoth: boolean;            // S key or button
  chooseBoth: boolean;          // D key or button
  markAsWow: boolean;           // Special action loads next pair
  individualReload: boolean;    // Refresh single image

  // Keyboard shortcuts
  leftSelect: 'a';              // Select left image
  rightSelect: 'b';             // Select right image
  statusMarks: '1-6';           // Quick status marking
}
```

### Results Tab Specification
```typescript
interface ResultsFeatures {
  // Data filtering
  scoredOnly: boolean;          // Only images with scores/status
  hideBadImages: boolean;       // Unless specifically filtered
  sortByScore: boolean;         // Descending by default

  // Filter categories with counts
  filters: {
    status: StatusFilter[];     // wow, almost, face-fix, etc.
    scoreRange: ScoreRange;     // Min/max score filtering
    tags: TagFilter[];          // Custom tags
  };

  // Export functionality
  exportBest: boolean;          // Score-based export
  exportByStatus: boolean;      // Status-based export
  bulkExport: boolean;         // Selected images
}
```

## Mobile Optimization Strategy

### Responsive Breakpoints
- **Mobile**: 1-2 columns, collapsible sections, touch-optimized
- **Tablet**: 3-4 columns, partial desktop features
- **Desktop**: 4-6 columns, full feature set

### Touch Interactions
- **Lightbox**: Pinch zoom, pan, swipe navigation
- **Grid**: Long press for selection mode
- **Compare**: Touch select, swipe for next pair
- **Generation**: Touch-friendly parameter editing

### UI Adaptations
- **Collapsible Panels**: Hide secondary content on mobile
- **Bottom Navigation**: Key actions accessible via thumb
- **Gesture Support**: Standard mobile interaction patterns
- **Optimized Loading**: Reduced image sizes on mobile networks

## Performance Requirements

### Image Handling
- **Virtual Scrolling**: Handle 10,000+ images smoothly
- **Lazy Loading**: Images load as they enter viewport
- **Caching Strategy**: Smart prefetching based on user patterns
- **Memory Management**: Cleanup offscreen images

### Network Optimization
- **API Batching**: Combine multiple requests where possible
- **Optimistic Updates**: Immediate UI feedback
- **Background Sync**: Queue operations when offline
- **Image Compression**: Thumbnails for grid views

### State Management
- **Selective Updates**: Only re-render affected components
- **Debounced Operations**: Search, filtering, and API calls
- **Persistent State**: Maintain UI state across sessions
- **Error Recovery**: Graceful handling of failed operations

## Implementation Timeline

### Week 1-2: Foundation
- [ ] Set up development environment with existing backend
- [ ] Create base React components and routing
- [ ] Implement API service layer
- [ ] Basic state management setup

### Week 3-4: Core Features
- [ ] Settings tab with full directory management
- [ ] Explorer tab with proper navigation and grid
- [ ] Compare tab with complete voting system
- [ ] Results tab with filtering

### Week 5-6: Advanced Features
- [ ] Generation tab with parameter inheritance
- [ ] Bulk operations and select mode
- [ ] Lightbox with full functionality
- [ ] Mobile optimizations

### Week 7-8: Polish & Optimization
- [ ] Performance tuning and virtual scrolling
- [ ] Keyboard shortcuts and accessibility
- [ ] Error handling and edge cases
- [ ] Testing and bug fixes

## Success Metrics

### Functional Requirements
- [ ] All features from original image-compare implemented
- [ ] Handle 10,000+ images without performance degradation
- [ ] Sub-second response times for all operations
- [ ] Mobile-responsive across all device sizes

### User Experience
- [ ] Intuitive navigation and keyboard shortcuts
- [ ] Smooth animations and transitions
- [ ] Accessible to users with disabilities
- [ ] Offline capability for basic operations

### Technical Quality
- [ ] TypeScript coverage >95%
- [ ] Unit test coverage >80%
- [ ] Performance budgets met
- [ ] Zero memory leaks in long-running sessions

## Conclusion

This overhaul will transform the pic sort app from a partially-functional React prototype into a production-ready image management and generation system. By leveraging the proven backend while completely rebuilding the frontend, we can achieve both feature parity and modern user experience standards.

The focus on performance, mobile optimization, and advanced image creation features will make this a powerful tool for managing and generating AI images at scale.