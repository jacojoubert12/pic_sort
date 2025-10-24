import React, { useState, useEffect } from 'react';
import { imageApi } from '@/services/api';
import { Lightbox } from './Lightbox';
import { useIntersectionObserver } from '@/hooks/useIntersectionObserver';
import type { ImageData } from '@/types';
import { Copy } from 'lucide-react';

export const ResultsTab: React.FC = () => {
  const [results, setResults] = useState<ImageData[]>([]);
  const [allResults, setAllResults] = useState<ImageData[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const ITEMS_PER_PAGE = 50;

  const loadResults = async (resetPagination = true) => {
    if (resetPagination) {
      setLoading(true);
    }

    try {
      const data = await imageApi.getResults(filter);
      setAllResults(data.images);
      setStats(data.stats || {});

      // Apply pagination
      const startIndex = resetPagination ? 0 : results.length;
      const endIndex = startIndex + ITEMS_PER_PAGE;
      const newItems = data.images.slice(startIndex, endIndex);

      if (resetPagination) {
        setResults(newItems);
      } else {
        setResults(prev => [...prev, ...newItems]);
      }

      setHasMore(endIndex < data.images.length);
    } catch (error) {
      console.error('Failed to load results:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadMore = () => {
    if (!hasMore || loading) return;

    const startIndex = results.length;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    const newItems = allResults.slice(startIndex, endIndex);

    setResults(prev => [...prev, ...newItems]);
    setHasMore(endIndex < allResults.length);
  };

  useEffect(() => {
    loadResults(true);
  }, [filter]);

  // Intersection observer for infinite scroll
  const { ref: loadMoreRef } = useIntersectionObserver({
    onIntersect: loadMore,
    threshold: 0.1,
  });

  const handleCopyPath = async (imagePath: string) => {
    try {
      await navigator.clipboard.writeText(imagePath);
      // Could add a toast notification here
    } catch (error) {
      console.error('Failed to copy path:', error);
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = imagePath;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    }
  };

  const handleExport = async (type: string) => {
    try {
      setLoading(true);
      const response = await fetch('/api/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ type }),
      });

      if (!response.ok) {
        throw new Error(`Export failed: ${response.statusText}`);
      }

      const result = await response.json();

      // Show success message
      alert(`Successfully exported ${result.count} images to ${result.path}`);

    } catch (error) {
      console.error('Export failed:', error);
      alert(`Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLoading(false);
    }
  };

  const filters = [
    { value: 'all', label: 'All Marked' },
    { value: 'wow', label: 'Wow', color: 'text-yellow-400' },
    { value: 'face-fix', label: 'Face Fix', color: 'text-orange-400' },
    { value: 'almost', label: 'Almost Perfect', color: 'text-blue-400' },
    { value: 'deformed', label: 'Deformed', color: 'text-red-400' },
    { value: 'artifact', label: 'Has Artifacts', color: 'text-red-500' },
    { value: 'bad', label: 'Bad Image', color: 'text-gray-400' },
    { value: 'scored', label: 'Has Score' },
  ];

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      {/* Header with Export and Filters */}
      <div className="bg-dark-surface p-4 rounded-lg mb-4">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold">Results</h2>
          <div className="flex gap-2">
            <button
              className="px-3 py-2 bg-green-600 hover:bg-green-700 rounded text-sm"
              onClick={() => handleExport('best')}
              disabled={loading || results.length === 0}
            >
              Export Best
            </button>
            <button
              className="px-3 py-2 bg-yellow-600 hover:bg-yellow-700 rounded text-sm"
              onClick={() => handleExport('wow')}
              disabled={loading || !stats.wow}
            >
              Export Wow ({stats.wow || 0})
            </button>
            <button
              className="px-3 py-2 bg-orange-600 hover:bg-orange-700 rounded text-sm"
              onClick={() => handleExport('face-fix')}
              disabled={loading || !stats['face-fix']}
            >
              Export Face Fix ({stats['face-fix'] || 0})
            </button>
            <button
              className="px-3 py-2 bg-red-600 hover:bg-red-700 rounded text-sm"
              onClick={() => handleExport('bad')}
              disabled={loading || !stats.bad}
            >
              Export Bad ({stats.bad || 0})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {filters.map(f => (
            <button
              key={f.value}
              className={`px-3 py-1 rounded text-sm ${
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

        <div className="text-sm text-gray-400">
          Total results: {results.length} |
          Wow: {stats.wow || 0} |
          Needs Fix: {stats['face-fix'] || 0} |
          Bad: {stats.bad || 0}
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
        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 p-4">
            {results.map((image, index) => (
              <div
                key={image.path}
                className="relative aspect-square bg-gray-800 rounded-lg overflow-hidden cursor-pointer hover:ring-2 hover:ring-blue-500 transition-all group"
                onClick={() => {
                  setLightboxIndex(index);
                  setLightboxOpen(true);
                }}
              >
                <img
                  src={`/images/${encodeURIComponent(image.path)}`}
                  alt={image.name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />

                {/* Copy path button */}
                <button
                  className="absolute top-2 left-2 w-6 h-6 bg-black bg-opacity-70 hover:bg-opacity-90 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCopyPath(image.path);
                  }}
                  title="Copy image path"
                >
                  <Copy className="w-3 h-3 text-white" />
                </button>

                {/* Score/Status overlay */}
                <div className="absolute top-2 right-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-xs">
                  {image.score !== undefined && <div>{image.score}</div>}
                  {image.status && (
                    <div className={`capitalize ${
                      image.status === 'wow' ? 'text-yellow-400' :
                      image.status === 'face-fix' ? 'text-orange-400' :
                      image.status === 'almost' ? 'text-blue-400' :
                      image.status === 'deformed' ? 'text-red-400' :
                      image.status === 'artifact' ? 'text-red-500' :
                      'text-gray-400'
                    }`}>
                      {image.status}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Load more trigger */}
          {hasMore && (
            <div ref={loadMoreRef} className="p-4 text-center">
              {loading ? (
                <div className="text-gray-400">Loading more results...</div>
              ) : (
                <div className="text-gray-500">Scroll for more</div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Lightbox */}
      {lightboxOpen && (
        <Lightbox
          images={results}
          initialIndex={lightboxIndex}
          onClose={(scoreChanged) => {
            if (scoreChanged) {
              loadResults(true);
            }
            setLightboxOpen(false);
          }}
        />
      )}
    </div>
  );
};