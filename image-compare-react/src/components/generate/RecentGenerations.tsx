import React, { useState, useEffect } from 'react';
import { imageApi } from '@/services/api';
import { useStore } from '@/store/useStore';
import { Lightbox } from '@/components/common/Lightbox';
import { Grid, List, FileImage, Pin, Eye } from 'lucide-react';
import type { ImageData } from '@/types';

export const RecentGenerations: React.FC = () => {
  const [recentImages, setRecentImages] = useState<ImageData[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const { addToQueue, setReferenceImage } = useStore();
  
  // Load recent generations
  const loadRecent = async () => {
    try {
      const data = await imageApi.getImages({ limit: 30, sort: 'newest' });
      setRecentImages(data.images);
    } catch (error) {
      console.error('Failed to load recent generations:', error);
    }
  };
  
  // Auto-refresh every 3 seconds
  useEffect(() => {
    loadRecent();
    const interval = setInterval(loadRecent, 3000);
    return () => clearInterval(interval);
  }, []);
  
  const openLightbox = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  if (recentImages.length === 0) {
    return (
      <div className="text-center py-4 text-gray-500">
        No recent generations
      </div>
    );
  }
  
  return (
    <div className="space-y-3">
      {/* Header with grid/list toggle */}
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-medium text-gray-400">Recent Generations</h3>
        <button
          className={`flex items-center gap-1 px-2 py-1 rounded text-sm ${
            viewMode === 'grid' ? 'bg-blue-600' : 'bg-gray-600 hover:bg-gray-700'
          }`}
          onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
          title="Toggle view mode"
        >
          {viewMode === 'grid' ? <Grid className="w-4 h-4" /> : <List className="w-4 h-4" />}
        </button>
      </div>
      
      {/* Content */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {recentImages.map((image, index) => (
            <div
              key={image.path}
              className="group relative bg-dark-bg rounded-lg overflow-hidden aspect-square cursor-pointer"
              onClick={() => openLightbox(index)}
            >
              <img
                src={`/images/${encodeURIComponent(image.path)}`}
                alt="Recent generation"
                className="w-full h-full object-cover"
                loading="lazy"
              />
              
              {/* Hover Actions - Icon Only */}
              <div className="absolute inset-0 bg-black bg-opacity-60 opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="absolute top-2 right-2 flex gap-1">
                  <button
                    className="p-2 bg-blue-600 hover:bg-blue-700 rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      addToQueue(image.path);
                    }}
                    title="Add to Queue"
                  >
                    <FileImage className="w-4 h-4" />
                  </button>
                  <button
                    className="p-2 bg-green-600 hover:bg-green-700 rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      setReferenceImage(image.path);
                    }}
                    title="Use as Reference"
                  >
                    <Pin className="w-4 h-4" />
                  </button>
                  <button
                    className="p-2 bg-purple-600 hover:bg-purple-700 rounded-full"
                    onClick={(e) => {
                      e.stopPropagation();
                      openLightbox(index);
                    }}
                    title="View"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
              
              {/* Timestamp */}
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black to-transparent p-2">
                <p className="text-xs text-gray-300 truncate">
                  {new Date(image.created || Date.now()).toLocaleTimeString()}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* List View */
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {recentImages.map((image, index) => (
            <div
              key={image.path}
              className="flex items-center gap-3 p-2 bg-dark-surface rounded-lg hover:bg-gray-800 cursor-pointer"
              onClick={() => openLightbox(index)}
            >
              <img
                src={`/images/${encodeURIComponent(image.path)}`}
                alt="Recent generation"
                className="w-16 h-16 object-cover rounded"
                loading="lazy"
              />
              
              <div className="flex-1 min-w-0">
                <p className="text-sm truncate">{image.name}</p>
                <p className="text-xs text-gray-500">
                  {new Date(image.created || Date.now()).toLocaleString()}
                </p>
              </div>
              
              <div className="flex gap-1">
                <button
                  className="p-1.5 bg-blue-600 hover:bg-blue-700 rounded"
                  onClick={(e) => {
                    e.stopPropagation();
                    addToQueue(image.path);
                  }}
                  title="Add to Queue"
                >
                  <FileImage className="w-4 h-4" />
                </button>
                <button
                  className="p-1.5 bg-green-600 hover:bg-green-700 rounded"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReferenceImage(image.path);
                  }}
                  title="Use as Reference"
                >
                  <Pin className="w-4 h-4" />
                </button>
                <button
                  className="p-1.5 bg-purple-600 hover:bg-purple-700 rounded"
                  onClick={(e) => {
                    e.stopPropagation();
                    openLightbox(index);
                  }}
                  title="View"
                >
                  <Eye className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      
      {/* Lightbox */}
      {lightboxOpen && (
        <Lightbox
          images={recentImages}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
};