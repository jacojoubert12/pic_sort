import axios from 'axios';
import type { ImageData, GenerationParams, Settings } from '@/types';

const api = axios.create({
  baseURL: '/api',
  timeout: 600000, // 10 minutes for generation requests
});

export { api };

export const imageApi = {
  // Get random images for comparison
  getComparisonImages: async (): Promise<{ images: string[], imageData: Record<string, any> }> => {
    const { data } = await api.get('/comparison-images');
    return data;
  },
  
  // Select image in comparison
  selectImage: async (selected: string): Promise<void> => {
    await api.post('/select', { selected });
  },
  
  // Skip both images
  skipImages: async (images: string[]): Promise<void> => {
    await api.post('/skip', { images });
  },
  
  // Get scored/marked images
  getResults: async (filter?: string): Promise<{ images: ImageData[], stats: Record<string, number> }> => {
    const { data } = await api.get('/results');
    
    // Server returns { results: [...] }
    const allResults: ImageData[] = (data.results || []).map((img: any) => ({
      path: img.path,
      name: img.name || img.path.split('/').pop() || '',
      score: img.score || 0,
      status: img.status,
      tags: img.tags || [],
      created: img.created || img.mtime || Date.now(),
      size: img.size || 0,
      winner: img.winner || img.status === 'wow'
    }));
    
    // Calculate stats from ALL results (before filtering)
    const stats: Record<string, number> = {
      all: allResults.length,
      scored: allResults.filter(img => (img.score || 0) > 0).length,
      wow: allResults.filter(img => img.status === 'wow').length,
      'face-fix': allResults.filter(img => img.status === 'face-fix').length,
      deformed: allResults.filter(img => img.status === 'deformed').length,
      artifact: allResults.filter(img => img.status === 'artifact').length,
      almost: allResults.filter(img => img.status === 'almost').length,
      bad: allResults.filter(img => img.status === 'bad').length,
    };
    
    // Apply filter
    let filteredImages = allResults;
    if (filter && filter !== 'all') {
      if (filter === 'scored') {
        filteredImages = allResults.filter(img => (img.score || 0) > 0);
      } else {
        filteredImages = allResults.filter(img => img.status === filter);
      }
    }
    
    return { images: filteredImages, stats };
  },
  
  // Get images with filtering
  getImages: async (options?: {
    directory?: string;
    limit?: number;
    sort?: 'newest' | 'oldest' | 'name' | 'size';
  }): Promise<{ images: ImageData[] }> => {
    // Default to newest first
    const params = { sort: 'newest', ...options };
    const { data } = await api.get('/images-filtered', { params });
    
    // Get scores for these images
    const scores = await api.get('/scores');
    const scoreData = scores.data || {};
    
    // Transform the response to ensure consistent ImageData format
    const images = (data.images || []).map((img: any) => {
      const imageScore = scoreData[img.path] || {};
      return {
        ...img,
        name: img.name || img.path.split('/').pop() || '',
        score: imageScore.score || 0,
        status: imageScore.status,
        tags: imageScore.tags || [],
        created: img.created || img.mtime || Date.now(),
      };
    });
    
    return { images };
  },
  
  // Explorer directory
  getExplorerContents: async (path: string): Promise<{ directories: any[], images: ImageData[] }> => {
    const { data } = await api.get('/explorer', { params: { path, includeSubdirs: true } });
    
    // Get scores for these images
    const scores = await api.get('/scores');
    const scoreData = scores.data || {};
    
    // Transform images to include score data
    const images = (data.images || []).map((img: any) => {
      const imageScore = scoreData[img.path] || {};
      return {
        ...img,
        name: img.name || img.path.split('/').pop() || '',
        score: imageScore.score || 0,
        status: imageScore.status,
        tags: imageScore.tags || [],
        created: img.modified || img.mtime || Date.now(),
        mtime: img.modified,
      };
    });
    
    return { directories: data.directories || [], images };
  },
  
  // Get directory tree
  getDirectoryTree: async (path?: string): Promise<any> => {
    const { data } = await api.get('/simple-directory-tree', {
      params: path ? { path } : {}
    });
    return data;
  },
  
  // Get directories list
  getDirectories: async (): Promise<{ directories: string[] }> => {
    const { data } = await api.get('/directories');
    return data;
  },
  
  // Mark image status
  markStatus: async (path: string, status: string): Promise<void> => {
    await api.post('/mark-status', { path, status });
  },
  
  // Adjust score
  adjustScore: async (path: string, adjustment: number): Promise<void> => {
    await api.post('/adjust-score', { path, adjustment });
  },
  
  // Track ranking interaction
  trackInteraction: async (_path: string, _interactionType: string): Promise<void> => {
    // Silently skip tracking for now as endpoint doesn't exist
    // await api.post('/track-interaction', { path, interactionType });
    return Promise.resolve();
  },
  
  // Get image ranking data
  getRankingData: async (path: string): Promise<any> => {
    const { data } = await api.get('/ranking-data', { params: { path } });
    return data;
  },
  
  // Export images
  exportImages: async (status?: string): Promise<{ count: number }> => {
    const { data } = await api.post('/export', { status });
    return data;
  },
  
  // Delete image
  deleteImage: async (path: string): Promise<void> => {
    await api.delete('/image', { params: { path } });
  },
  
  // Get individual image data
  getImageData: async (path: string): Promise<any> => {
    const scores = await api.get('/scores');
    const scoreData = scores.data || {};
    return scoreData[path] || { score: 0 };
  },
};

export const generationApi = {
  // Get recent generations
  getRecentGenerations: async (): Promise<{ images: ImageData[] }> => {
    const { data } = await api.get('/recent-generations');
    return data;
  },
  
  // Extract metadata from image
  getImageMetadata: async (path: string): Promise<GenerationParams> => {
    const { data } = await api.get('/image-metadata', { params: { path } });
    return data;
  },
  
  // Generate image
  generateImage: async (params: GenerationParams): Promise<any> => {
    const endpoint = params.init_images ? '/sd-proxy/img2img' : '/sd-proxy/txt2img';
    const { data } = await api.post(endpoint, params);
    return data;
  },
  
  // Get SD models
  getModels: async (): Promise<any> => {
    const { data } = await api.get('/sd-proxy/sd-models');
    return data;
  },
  
  // Get generation progress
  getProgress: async (): Promise<any> => {
    try {
      const { data } = await api.get('/sd-proxy/progress');
      return data;
    } catch {
      return null;
    }
  },
  
  // Get queue status
  getQueueStatus: async (): Promise<{ queueLength: number, isProcessing: boolean }> => {
    const { data } = await api.get('/queue-status');
    return data;
  },
};

export const settingsApi = {
  // Get settings
  getSettings: async (): Promise<Settings> => {
    const { data } = await api.get('/settings');
    return data;
  },
  
  // Save settings
  saveSettings: async (settings: Partial<Settings>): Promise<void> => {
    await api.post('/settings', settings);
  },
};

// Helper to convert image path to base64
export const imageToBase64 = async (imagePath: string): Promise<string> => {
  const response = await fetch(`/images/${encodeURIComponent(imagePath)}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      resolve(base64.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};