import React, { useState, useEffect, useCallback } from 'react';
import { imageApi } from '@/services/api';
import { useStore } from '@/store/useStore';
import { VirtualImageGrid } from '@/components/common/VirtualImageGrid';
import { Lightbox } from '@/components/common/Lightbox';
import { Grid, List } from 'lucide-react';
import type { ImageData } from '@/types';

export const ResultsTab: React.FC = () => {
  const [results, setResults] = useState<ImageData[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState<ImageData[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const { addToQueue, setReferenceImage } = useStore();
  
  // Load marked/scored images
  const loadResults = async () => {
    setLoading(true);
    try {
      const data = await imageApi.getResults(filter);
      setResults(data.images);
      setStats(data.stats || {});
    } catch (error) {
      console.error('Failed to load results:', error);
    } finally {
      setLoading(false);
    }
  };
  
  useEffect(() => {
    loadResults();
  }, [filter]);
  
  const handleImageClick = useCallback((image: ImageData, __event: React.MouseEvent) => {
    // Open in lightbox
    setLightboxImages(results);
    setLightboxIndex(results.findIndex(img => img.path === image.path));
    setLightboxOpen(true);
  }, [results]);
  
  const handleImageAction = (action: string, imagePath: string) => {
    switch (action) {
      case 'regenerate':
        addToQueue(imagePath);
        break;
      case 'reference':
        setReferenceImage(imagePath);
        break;
      case 'delete':
        if (confirm('Delete this image?')) {
          imageApi.deleteImage(imagePath).then(loadResults);
        }
        break;
    }
  };
  
  const filters = [
    { value: 'all', label: 'All Marked' },
    { value: 'wow', label: 'Wow', color: 'text-yellow-400' },
    { value: 'face-fix', label: 'Face Fix', color: 'text-orange-400' },
    { value: 'deformed', label: 'Deformed', color: 'text-red-400' },
    { value: 'artifact', label: 'Has Artifacts', color: 'text-red-500' },
    { value: 'almost', label: 'Almost Perfect', color: 'text-blue-400' },
    { value: 'bad', label: 'Bad Image', color: 'text-gray-400' },
    { value: 'scored', label: 'Has Score' },
  ];
  
  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      {/* Filters and Stats */}
      <div className="bg-dark-surface p-4 rounded-lg mb-4">
        <div className="flex justify-between items-start mb-4">
          <div className="flex flex-wrap gap-2">
            {filters.map(f => (
              <button
                key={f.value}
                className={`px-3 py-1 rounded ${
                  filter === f.value
                    ? 'bg-blue-600'
                    : 'bg-gray-600 hover:bg-gray-700'
                } ${f.color || ''}`}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
                {stats[f.value] !== undefined && (
                  <span className="ml-2 text-xs opacity-75">({stats[f.value]})</span>
                )}
              </button>
            ))}
          </div>
          
          {/* View mode toggle */}
          <button
            className="flex items-center gap-2 px-3 py-1.5 bg-gray-600 hover:bg-gray-700 rounded ml-4"
            onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
            title="Toggle view mode"
          >
            {viewMode === 'grid' ? <Grid className="w-4 h-4" /> : <List className="w-4 h-4" />}
            <span className="text-sm">{viewMode === 'grid' ? 'Grid' : 'List'}</span>
          </button>
        </div>
        
        <div className="text-sm text-gray-400">
          Total marked images: {results.length}
        </div>
      </div>
      
      {/* Results Grid */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-2xl">Loading results...</div>
        </div>
      ) : results.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-xl mb-2">No results found</p>
            <p className="text-gray-400">
              Mark images in Compare tab to see them here
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-hidden">
          {viewMode === 'grid' ? (
            <VirtualImageGrid
              images={results}
              onImageClick={handleImageClick}
              onImageAction={handleImageAction}
            />
          ) : (
            <div className="overflow-y-auto h-full px-4">
              <ResultsList
                images={results}
                onImageClick={handleImageClick}
                onImageAction={handleImageAction}
              />
            </div>
          )}
        </div>
      )}
      
      {/* Lightbox */}
      {lightboxOpen && (
        <Lightbox
          images={lightboxImages}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
};

// List view component
interface ResultsListProps {
  images: ImageData[];
  onImageClick: (image: ImageData, __event: React.MouseEvent) => void;
  onImageAction: (action: string, imagePath: string) => void;
}

const ResultsList: React.FC<ResultsListProps> = React.memo(({
  images,
  onImageClick,
  onImageAction,
}) => {
  return (
    <div className="space-y-6 pb-4">
      {images.map((image) => {
        return (
          <div
            key={image.path}
            className="bg-dark-surface rounded-lg overflow-hidden hover:bg-gray-800 transition-colors cursor-pointer"
          >
            {/* Full width image */}
            <div 
              className="relative"
              onClick={(e) => onImageClick(image, e)}
            >
              <img
                src={`/images/${encodeURIComponent(image.path)}`}
                alt={image.name}
                className="w-full h-auto"
                loading="lazy"
              />
            </div>
            
            {/* Image details below */}
            <div className="p-4">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <p className="font-medium">{image.name}</p>
                  <div className="flex items-center gap-4 mt-2 text-sm text-gray-400">
                    {image.status && (
                      <span className={`capitalize ${
                        image.status === 'wow' ? 'text-yellow-400' :
                        image.status === 'face-fix' ? 'text-orange-400' :
                        image.status === 'deformed' ? 'text-red-400' :
                        image.status === 'artifact' ? 'text-red-500' :
                        image.status === 'almost' ? 'text-blue-400' :
                        'text-gray-400'
                      }`}>
                        {image.status}
                      </span>
                    )}
                    {image.score !== undefined && (
                      <span>Score: {image.score}</span>
                    )}
                    {image.created && (
                      <span>
                        {new Date(image.created).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
                
                {/* Action buttons */}
                <div className="flex gap-2 ml-4">
                  <button
                    className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onImageAction('regenerate', image.path);
                    }}
                  >
                    Queue
                  </button>
                  <button
                    className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onImageAction('reference', image.path);
                    }}
                  >
                    Reference
                  </button>
                  <button
                    className="px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onImageAction('delete', image.path);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
});