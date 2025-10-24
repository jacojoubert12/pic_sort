export interface ImageData {
  path: string;
  name: string;
  score?: number;
  status?: 'wow' | 'face-fix' | 'deformed' | 'artifact' | 'almost' | 'bad' | 'trash';
  tags?: string[];
  created?: string | number;
  modified?: string | number;
  mtime?: string | number;
  size?: number;
  winner?: boolean;
}

export interface ComparisonPair {
  imageA: string;
  imageB: string;
}

export interface Settings {
  sourcePath: string;
  exportPath: string;
  recentDirs?: string[];
}

export interface AppState {
  activeTab: 'explorer' | 'compare' | 'results' | 'generate' | 'settings' | 'trash';
  settings: Settings;
  comparisonPair: ComparisonPair | null;
  selectedImages: Set<string>;
  isSelectMode: boolean;
  queue: QueueItem[];
  referenceImage: string | null;
}

export interface QueueItem {
  id: string;
  imagePath: string;
  customParams?: any;
  status: 'pending' | 'processing' | 'completed' | 'error';
  error?: string;
  referenceImage?: string;
  extractedMetadata?: any; // Pre-extracted generation parameters from the image
}