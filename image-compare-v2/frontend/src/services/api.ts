import axios from 'axios';
import type { ImageData, Settings } from '@/types';

const api = axios.create({
  baseURL: '/api',
  timeout: 600000,
});

export const imageApi = {
  // Get images with pagination
  getImages: async (options?: {
    directory?: string;
    limit?: number;
    offset?: number;
    sort?: 'newest' | 'oldest' | 'name' | 'size';
  }): Promise<{ images: ImageData[]; hasMore: boolean; total: number }> => {
    const params = { sort: 'newest', limit: 50, offset: 0, ...options };
    const { data } = await api.get('/images-filtered', { params });

    // Get scores for these images
    const scores = await api.get('/scores');
    const scoreData = scores.data || {};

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

    return {
      images,
      hasMore: data.hasMore || false,
      total: data.total || images.length
    };
  },

  // Get directory tree
  getDirectoryTree: async (path?: string): Promise<any> => {
    const { data } = await api.get('/simple-directory-tree', {
      params: path ? { path } : {}
    });
    return data;
  },

  // Get explorer contents (images from directory)
  getExplorerContents: async (path: string): Promise<{ directories: any[], images: ImageData[] }> => {
    const { data } = await api.get('/explorer', {
      params: { path, includeSubdirs: true }
    });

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
        modified: img.modified,
        mtime: img.modified,
      };
    });

    return { directories: data.directories || [], images };
  },

  // Get comparison images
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

  // Mark image status
  markStatus: async (path: string, status: string): Promise<void> => {
    await api.post('/mark-status', { path, status });
  },

  // Adjust score
  adjustScore: async (path: string, adjustment: number): Promise<number> => {
    const { data } = await api.post('/adjust-score', { path, adjustment });
    return data.newScore || 0;
  },

  // Get current score for a specific image
  getImageScore: async (path: string): Promise<{ score: number; status?: string }> => {
    try {
      const { data } = await api.get('/image-score', { params: { path } });
      return {
        score: data.score || 0,
        status: data.status
      };
    } catch (error) {
      console.error('Failed to get image score:', error);
      return { score: 0 };
    }
  },

  // Manage tags
  updateTags: async (imagePath: string, tags: string[]): Promise<void> => {
    await api.post('/image-tags', { imagePath, tags });
  },

  // Get results (scored/marked images)
  getResults: async (filter?: string): Promise<{ images: ImageData[], stats: Record<string, number> }> => {
    const { data } = await api.get('/results');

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
};

export const settingsApi = {
  getSettings: async (): Promise<Settings> => {
    const { data } = await api.get('/settings');
    return data;
  },

  saveSettings: async (settings: Partial<Settings>): Promise<void> => {
    await api.post('/settings', settings);
  },
};

export const generationApi = {
  getModels: async (): Promise<any[]> => {
    try {
      const { data } = await api.get('/sd-proxy/sd-models');
      return data || [];
    } catch (error) {
      console.error('Failed to fetch SD models:', error);
      return [];
    }
  },

  getSamplers: async (): Promise<any[]> => {
    try {
      const { data } = await api.get('/sd-proxy/samplers');
      return data || [];
    } catch (error) {
      console.error('Failed to fetch samplers:', error);
      return [];
    }
  },

  getProgress: async (): Promise<any> => {
    try {
      const { data } = await api.get('/sd-proxy/progress');
      return data;
    } catch (error) {
      console.error('Failed to fetch progress:', error);
      return { progress: 0 };
    }
  },
};

export { api };