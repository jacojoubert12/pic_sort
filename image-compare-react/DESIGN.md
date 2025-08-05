# Image Compare App - Design Document

## CRITICAL: React Version Must Match Original JS/HTML Functionality

This document includes the complete specification from the original JS/HTML version that MUST be implemented in the React version. Currently, many critical features are missing or broken.

## Core Purpose
A sophisticated image comparison, ranking, and regeneration system for managing thousands of AI-generated images. The app intelligently bubbles the best images to the top through user interactions while providing powerful tools for image curation and regeneration.

## Key Principles
1. **Performance First**: Handle thousands of images with virtual scrolling/infinite pagination
2. **Smart Ranking**: Every interaction affects image scores to surface quality content
3. **Efficient Workflow**: Keyboard shortcuts and bulk operations for rapid curation
4. **Intelligent Generation**: Smart parameter merging with LoRA/trigger word management
5. **Feature Parity**: React version must have ALL features from the original JS/HTML version

## Data Model

### Score Storage
- Scores stored in JSON files in `/data/` directory
- Format: `scores_[safe_path_name].json`
- Structure: `{ "/full/path/to/image.png": { score: 0, status: "wow", tags: [] } }`

### Image Scoring System
- **Score increases (+)**: 
  - Selected in comparison (+5)
  - Vote up button clicked (+1)
  - Marked as "wow" (+100)
  - Added to queue (+5)
  - Used as reference (+10)
- **Score decreases (-)**: 
  - Not selected in comparison (-2)
  - Vote down button clicked (-1)
  - Marked with negative status (varies)
- **Hidden by default**: Images marked as "bad" (unless specifically filtered)

### Image Statuses
- `wow` - Exceptional image (score +100, loads next pair)
- `almost` - Almost perfect
- `face-fix` - Needs face correction
- `deformed` - Has deformities
- `artifact` - Has artifacts
- `bad` - Poor quality (hidden from normal views)

## Feature Specifications

### 1. Explorer Tab
- **Directory Structure**: 
  - Shows selected directory AND all subdirectories
  - Sorted by newest first (creation date)
  - Collapsible directory tree in dropdown
- **Image Display**:
  - Virtual scrolling for thousands of images
  - Grid view: No filenames, only score/status overlay
  - List view: Compact with metadata
  - Infinite scroll pagination
- **Actions**: 
  - Click: Open in lightbox
  - Q key or button: Add to queue
  - Vote buttons: Adjust score
  - Bulk select mode for multiple operations

### 2. Compare Tab
- **Behavior**:
  - Shows 2 random unscored images
  - Selection increases winner's score (+5), decreases loser's (-2)
  - Marking as "bad" replaces just that image
  - Marking as "wow" loads next pair
  - Other marks just update status
- **Shortcuts**:
  - A/B: Select image
  - S: Skip both
  - D: Choose both
  - Number keys: Quick mark status

### 3. Results Tab
- **Display**:
  - Shows all scored/marked images
  - Sorted by score descending
  - Filters show accurate counts from database
  - "Bad" images hidden unless filtered
- **Features**:
  - Infinite scroll
  - Bulk operations on selected
  - Export capabilities

### 4. Generate Tab
- **Queue Management**:
  - Drag & drop from queue to reference
  - Edit generation parameters per item
  - Preview final prompts before generation
- **Parameter Merging Logic**:
  ```
  1. Start with queued image metadata
  2. Apply reference image params (priority for width/height/seed)
  3. Remove cs/csn LoRAs and triggers ("cs woman", "csn nude")
  4. Apply custom LoRA text box additions
  5. Apply ADetailer prompts
  6. Deduplicate LoRA tags
  ```

### 5. Lightbox/Fullscreen
- **Mobile**: 
  - Swipe navigation
  - Exit button bottom-left
  - Fullscreen button above exit
  - No vote buttons (clean view)
- **Desktop**:
  - Full controls visible
  - Keyboard navigation
  - Vote buttons for score adjustment

## API Endpoints Used

### From Server (`/api/`)
- `GET /scores` - Get all scores for current directory
- `GET /results` - Get scored/marked images
- `GET /images-filtered` - Get images with filtering
- `GET /directories` - Get directory tree
- `GET /comparison-images` - Get pair for comparison
- `POST /select` - Mark image as selected in comparison
- `POST /skip` - Skip images
- `POST /mark-status` - Set image status
- `POST /adjust-score` - Adjust image score
- `POST /export` - Export images
- `DELETE /image` - Delete image

### Image Serving
- `/images/[encoded_path]` - Serves images by absolute path

## Technical Implementation

### Performance Optimizations
- Virtual scrolling with react-window
- Lazy loading images with Intersection Observer
- Debounced search and API calls
- Optimistic UI updates

### State Management
- Zustand for global state
- Local component state for UI
- Persistent settings in localStorage

### Best Practices
1. **Optimistic Updates**: UI updates immediately, sync in background
2. **Error Boundaries**: Graceful failure handling
3. **Accessible**: Keyboard navigation throughout
4. **Responsive**: Mobile-first design
5. **Type Safety**: Full TypeScript coverage

## MISSING FEATURES FROM ORIGINAL (MUST IMPLEMENT)

### 1. Settings Tab - Complete Overhaul Required
**Current React**: Only has default generation parameters and LoRA replacements
**Required Features**:
- Source Directory input with Update button
- Export Directory input with Update button
- Recent directories dropdown (tracks last used directories)
- Display which JSON file is being used for scores (based on source path)
- Reset All Scores button
- Move current settings content to Generate tab below recent generations

### 2. Explorer Tab - Directory Navigation
**Current Issue**: Directory tree hidden in collapsible filter, no proper navigation
**Required Features**:
- Collapsible "Directories" dropdown at top
- Directory tree shows from main source directory
- Click any subdirectory to filter images to that directory only
- Breadcrumb navigation showing current path
- Default sort: Newest first (by file modification time)
- Full width grid using all horizontal space

### 3. Results Tab - Show Only Scored/Marked Images
**Current Issue**: May show same images as Explorer
**Required Features**:
- Only show images that have been scored or marked
- Different from Explorer (which shows ALL images)
- Sort by score descending by default
- Show proper filters with counts
- Hide "bad" images unless specifically filtered

### 4. Compare Tab - Full Voting/Marking System
**Required Features**:
- Skip Both and Choose Both buttons in header
- Mark dropdown for each image with options:
  - Face Fix
  - Deformed
  - Has Artifacts
  - Almost Perfect
  - Bad Image
- Wow link (marks as wow and loads next pair)
- Reload link (↻) to reload individual image
- Proper scoring: winner +5, loser -2

### 5. Layout Issues
**Current**: Only 2 columns, wasted horizontal space
**Required**: 
- Dynamic columns based on screen width
- Mobile: 2 columns
- Tablet: 3-4 columns
- Desktop: 4-6 columns
- Full width utilization

### 6. Grid/List Toggle
**Current**: Basic button
**Required**:
- Styled toggle with icons: ⊞ for Grid, ⊡ for List
- Proper visual feedback
- List view shows compact layout with metadata

### 7. Generation Parameters
**Current Issue**: Missing proper parameter inheritance
**Required Logic**:
1. Start with selected/queued image metadata
2. Apply reference image params if set
3. Handle LoRA replacements with format: `<cs:*>` → cs woman, `<csn:*>` → csn nude
4. Populate ADetailer prompts with same LoRA replacements
5. Show full parameter preview before generation

### 8. Bulk Actions in Explorer
**Required Features**:
- Select Mode toggle button
- Select All/Deselect All
- Bulk mark as: Bad, Face Fix, Deformed, Artifact, Almost Perfect
- Bulk score adjust: +1, +5, -1, +100 (Wow)
- Add selected to queue

### 9. Lightbox Enhancements
**Required Features**:
- Score adjustment controls (▼ score ▲)
- Touch gestures: pinch zoom, pan, swipe navigate
- True fullscreen button (⛶)
- Keyboard navigation (arrow keys)
- Show image metadata

### 10. Mobile Optimizations
**Required**:
- Collapsible sections on mobile
- Touch-optimized controls
- Swipe gestures in lightbox
- Responsive breakpoints
- Mobile-specific UI adjustments

## Implementation Priority
1. Fix Settings tab - restore directory management
2. Fix Explorer directory navigation and layout
3. Implement proper Compare tab marking system
4. Fix Results to show only scored images
5. Implement bulk actions
6. Fix generation parameter logic
7. Enhance lightbox functionality
8. Mobile optimizations