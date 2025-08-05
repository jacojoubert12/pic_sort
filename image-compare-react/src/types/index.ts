export interface ImageData {
  path: string;
  name: string;
  modified?: number;
  created?: string | number;
  size?: number;
  directory?: string;
  score?: number;
  status?: 'wow' | 'face-fix' | 'deformed' | 'artifact' | 'almost' | 'bad' | string;
  tags?: string[];
  winner?: boolean;
  mtime?: number;
}

export interface GenerationParams {
  prompt: string;
  negative_prompt: string;
  steps: number;
  cfg_scale: number;
  width: number;
  height: number;
  sampler_name: string;
  seed: number;
  model?: string;
  denoising_strength?: number;
  init_images?: string[];
  enable_img2img?: boolean;
}

export interface QueueItem {
  id: string;
  imagePath: string;
  referenceImage?: string;
  customParams?: Partial<GenerationParams>;
  status: 'pending' | 'processing' | 'completed' | 'error';
  progress?: number;
  error?: string;
}

export interface LoraReplacement {
  search: RegExp;
  replace: string;
}

export interface Settings {
  sourcePath: string;
  exportPath: string;
  sdApiUrl: string;
  imageDirs: string[];
  showVoteButtons: boolean;
  imagesPerPage: number;
  loraReplacements: LoraReplacement[];
  defaultParams: Partial<GenerationParams>;
}

export interface ComparisonPair {
  imageA: string;
  imageB: string;
}

export interface FilterOptions {
  search: string;
  tags: string[];
  status: string;
  dateFrom?: Date;
  dateTo?: Date;
  sortBy: 'date-desc' | 'date-asc' | 'name' | 'score-desc' | 'score-asc';
  hideBad: boolean;
}