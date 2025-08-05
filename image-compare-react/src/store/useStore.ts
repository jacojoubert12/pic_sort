import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { imageApi } from '@/services/api';
import type { ImageData, QueueItem, Settings, ComparisonPair, FilterOptions, GenerationParams } from '@/types';

interface AppState {
  // Images
  images: ImageData[];
  selectedImages: Set<string>;
  comparisonPair: ComparisonPair | null;
  
  // Queue
  queue: QueueItem[];
  isProcessingQueue: boolean;
  currentQueueIndex: number;
  
  // UI State
  activeTab: 'compare' | 'results' | 'explorer' | 'generate' | 'settings';
  isSelectMode: boolean;
  referenceImage: string | null;
  explorerPath: string;
  explorerView: 'grid' | 'list';
  filters: FilterOptions;
  
  // Settings
  settings: Settings;
  
  // Actions
  setImages: (images: ImageData[]) => void;
  toggleImageSelection: (path: string) => void;
  clearSelection: () => void;
  selectAll: () => void;
  
  setComparisonPair: (pair: ComparisonPair | null) => void;
  
  addToQueue: (imagePath: string, customParams?: Partial<GenerationParams>) => void;
  updateQueueItem: (id: string, updates: Partial<QueueItem>) => void;
  removeFromQueue: (id: string) => void;
  clearQueue: () => void;
  
  setActiveTab: (tab: AppState['activeTab']) => void;
  setSelectMode: (mode: boolean) => void;
  setReferenceImage: (path: string | null) => void;
  setExplorerPath: (path: string) => void;
  setExplorerView: (view: 'grid' | 'list') => void;
  updateFilters: (filters: Partial<FilterOptions>) => void;
  
  updateSettings: (settings: Partial<Settings>) => void;
  
  setProcessingQueue: (processing: boolean) => void;
  setCurrentQueueIndex: (index: number) => void;
}

const defaultSettings: Settings = {
  sourcePath: '/media/ai/Lexar/Other/Gen/incoming/output',
  exportPath: '/media/ai/Lexar/Other/Gen/best/sorted_results',
  sdApiUrl: 'https://192.168.115.107:7860',
  imageDirs: ['/media/ai/Lexar/Other/Gen/incoming/output'],
  showVoteButtons: true,
  imagesPerPage: 50,
  loraReplacements: [
    { search: /<lora:more_details:0\.3>/g, replace: '<lora:CS3_negkk:0.8>' },
    { search: /<lora:CS3_negkk:0\.8>/g, replace: '<lora:more_details:0.3>' },
    { search: /<lora:cs-000002:0\.7>\s*cs\s+woman/g, replace: '<lora:csn:0.6> csn nude' },
    { search: /<lora:csn:0\.6>\s*csn\s+nude/g, replace: '<lora:cs-000002:0.7> cs woman' },
  ],
  defaultParams: {
    steps: 20,
    cfg_scale: 7,
    width: 512,
    height: 512,
    sampler_name: 'Euler a',
    denoising_strength: 0.75,
  }
};

const defaultFilters: FilterOptions = {
  search: '',
  tags: [],
  status: '',
  sortBy: 'date-desc',
  hideBad: true,
};

export const useStore = create<AppState>()(
  devtools(
    persist(
      (set) => ({
        // Initial state
        images: [],
        selectedImages: new Set(),
        comparisonPair: null,
        queue: [],
        isProcessingQueue: false,
        currentQueueIndex: 0,
        activeTab: 'compare',
        isSelectMode: false,
        referenceImage: null,
        explorerPath: defaultSettings.sourcePath,
        explorerView: 'grid',
        filters: defaultFilters,
        settings: defaultSettings,
        
        // Actions
        setImages: (images) => set({ images }),
        
        toggleImageSelection: (path) => set((state) => {
          const newSelected = new Set(state.selectedImages);
          if (newSelected.has(path)) {
            newSelected.delete(path);
          } else {
            newSelected.add(path);
          }
          return { selectedImages: newSelected };
        }),
        
        clearSelection: () => set({ selectedImages: new Set() }),
        
        selectAll: () => set((state) => ({
          selectedImages: new Set(state.images.map(img => img.path))
        })),
        
        setComparisonPair: (pair) => set({ comparisonPair: pair }),
        
        addToQueue: async (imagePath, customParams) => {
          set((state) => ({
            queue: [
              ...state.queue,
              {
                id: `${Date.now()}-${Math.random()}`,
                imagePath,
                status: 'pending' as const,
                customParams,
              }
            ]
          }));
          
          // Track the interaction
          try {
            await imageApi.trackInteraction(imagePath, 'timesQueued');
          } catch (error) {
            console.error('Failed to track queue interaction:', error);
          }
        },
        
        updateQueueItem: (id, updates) => set((state) => ({
          queue: state.queue.map(item =>
            item.id === id ? { ...item, ...updates } : item
          )
        })),
        
        removeFromQueue: (id) => set((state) => ({
          queue: state.queue.filter(item => item.id !== id)
        })),
        
        clearQueue: () => set({ queue: [] }),
        
        setActiveTab: (tab) => set({ activeTab: tab }),
        setSelectMode: (mode) => set({ isSelectMode: mode }),
        setReferenceImage: async (path) => {
          set({ referenceImage: path });
          
          // Track the interaction if setting a reference (not clearing)
          if (path) {
            try {
              await imageApi.trackInteraction(path, 'timesUsedAsReference');
            } catch (error) {
              console.error('Failed to track reference interaction:', error);
            }
          }
        },
        setExplorerPath: (path) => set({ explorerPath: path }),
        setExplorerView: (view) => set({ explorerView: view }),
        
        updateFilters: (filters) => set((state) => ({
          filters: { ...state.filters, ...filters }
        })),
        
        updateSettings: (settings) => set((state) => ({
          settings: { ...state.settings, ...settings }
        })),
        
        setProcessingQueue: (processing) => set({ isProcessingQueue: processing }),
        setCurrentQueueIndex: (index) => set({ currentQueueIndex: index }),
      }),
      {
        name: 'image-compare-store',
        partialize: (state) => ({
          settings: state.settings,
          filters: state.filters,
          explorerView: state.explorerView,
        }),
      }
    )
  )
);