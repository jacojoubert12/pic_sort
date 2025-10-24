import { create } from 'zustand';
import type { AppState, ComparisonPair, Settings, QueueItem } from '@/types';

interface AppStore extends AppState {
  // Actions
  setActiveTab: (tab: AppState['activeTab']) => void;
  setSettings: (settings: Settings) => void;
  setComparisonPair: (pair: ComparisonPair | null) => void;

  // Selection
  toggleImageSelection: (path: string) => void;
  clearSelection: () => void;
  setSelectMode: (mode: boolean) => void;

  // Queue
  addToQueue: (imagePath: string) => Promise<void>;
  removeFromQueue: (id: string) => void;
  clearQueue: () => void;
  updateQueueItem: (id: string, updates: Partial<QueueItem>) => void;

  // Reference image
  setReferenceImage: (path: string | null) => void;
}

export const useStore = create<AppStore>((set) => ({
  // Initial state
  activeTab: 'compare',
  settings: {
    sourcePath: '/media/ai/Lexar/Other/Gen/incoming/output',
    exportPath: '/media/ai/Lexar/Other/Gen/best/sorted_results',
    recentDirs: [],
  },
  comparisonPair: null,
  selectedImages: new Set(),
  isSelectMode: false,
  queue: [],
  referenceImage: null,

  // Actions
  setActiveTab: (tab) => set({ activeTab: tab }),

  setSettings: (settings) => set({ settings }),

  setComparisonPair: (pair) => set({ comparisonPair: pair }),

  toggleImageSelection: (path) => set((state) => {
    const newSelection = new Set(state.selectedImages);
    if (newSelection.has(path)) {
      newSelection.delete(path);
    } else {
      newSelection.add(path);
    }
    return { selectedImages: newSelection };
  }),

  clearSelection: () => set({ selectedImages: new Set() }),

  setSelectMode: (mode) => set({ isSelectMode: mode }),

  addToQueue: async (imagePath) => {
    try {
      // Try to extract metadata from the image
      let extractedMetadata = undefined;
      try {
        const response = await fetch(`/api/image-metadata?path=${encodeURIComponent(imagePath)}`);
        if (response.ok) {
          extractedMetadata = await response.json();
        }
      } catch (error) {
        console.warn('Failed to extract metadata for queued image:', error);
        // Continue without metadata - it's not critical
      }

      const newItem: QueueItem = {
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        imagePath,
        status: 'pending',
        extractedMetadata,
      };

      set((state) => ({
        queue: [...state.queue, newItem]
      }));
    } catch (error) {
      console.error('Error adding to queue:', error);
    }
  },

  removeFromQueue: (id) => set((state) => ({
    queue: state.queue.filter(item => item.id !== id)
  })),

  clearQueue: () => set({ queue: [] }),

  updateQueueItem: (id, updates) => set((state) => ({
    queue: state.queue.map(item =>
      item.id === id ? { ...item, ...updates } : item
    )
  })),

  setReferenceImage: (path) => set({ referenceImage: path }),
}));