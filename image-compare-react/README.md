# AI Image Compare - React App

A comprehensive web application for comparing, organizing, and regenerating AI-generated images using Stable Diffusion.

## Features

- **Image Comparison**: Compare images side-by-side with scoring and tagging
- **Virtual Scrolling**: Handle thousands of images efficiently without performance issues
- **Batch Generation**: Queue-based image generation with parameter inheritance
- **LoRA Management**: Automatic LoRA replacement (cs ↔ csn swapping)
- **Reference Images**: Use existing images as references with parameter merging
- **Touch Support**: Double-tap zoom, pinch, and pan gestures
- **Bulk Operations**: Select and process multiple images at once
- **Metadata Extraction**: Read generation parameters from PNG metadata

## Setup

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm run dev
```

3. Make sure the backend server is running on port 3000:
```bash
cd ../image-compare
node server.js
```

4. Open http://localhost:5173 in your browser

## Project Structure

```
src/
├── components/
│   ├── common/         # Shared components (VirtualImageGrid, Lightbox, etc.)
│   ├── explorer/       # Explorer tab components
│   ├── generate/       # Generation queue components
│   └── tabs/          # Main tab components
├── services/
│   └── api.ts         # API service layer
├── store/
│   └── useStore.ts    # Zustand state management
├── types/
│   └── index.ts       # TypeScript type definitions
└── utils/
    └── loraUtils.ts   # LoRA replacement utilities
```

## Configuration

The app connects to:
- Backend API: http://localhost:3000
- Stable Diffusion API: Configured in backend (https://einstein.za.netronome.com:7861)

## Key Technologies

- React 18 with TypeScript
- Vite for fast development
- Tailwind CSS for styling
- Zustand for state management
- react-window for virtual scrolling
- @dnd-kit for drag-and-drop
- react-hotkeys-hook for keyboard shortcuts

## Usage

### Compare Tab
- Press A/B to select images
- Press S to skip both
- Press D to choose both
- Press R to refresh

### Explorer Tab
- Toggle selection mode to bulk select images
- Add selected images to generation queue
- Search and filter images by directory
- Sort by date, name, or size

### Generate Tab
- Drag to reorder queue items
- Click to edit generation parameters
- Set reference images for parameter inheritance
- Monitor generation progress

### Results Tab
- View all marked/scored images
- Filter by status (wow, face-fix, deformed, etc.)
- Regenerate or use as reference

### Settings Tab
- Configure default generation parameters
- Manage LoRA replacements
- Set API endpoints and directories