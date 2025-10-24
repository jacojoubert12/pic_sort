import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '@/store';
import { imageApi } from '@/services/api';
import { useIntersectionObserver } from '@/hooks/useIntersectionObserver';
import { Lightbox } from './Lightbox';
import type { ImageData } from '@/types';
import { Grid, List, RefreshCw, RotateCcw, Copy } from 'lucide-react';

export const TrashTab: React.FC = () => {
  const {
    settings,
    selectedImages,
    isSelectMode,
    toggleImageSelection,
    clearSelection,
    setSelectMode,
    addToQueue,
  } = useStore();

  const [loading, setLoading] = useState(false);
  const [images, setImages] = useState<ImageData[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [currentOffset, setCurrentOffset] = useState(0);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [totalCount, setTotalCount] = useState(0);
  const ITEMS_PER_PAGE = 100;
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'size'>('newest');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  // Load trashed images
  const loadImages = useCallback(async (reset = true) => {
    if (loading) return;

    setLoading(true);
    try {
      const offset = reset ? 0 : currentOffset;

      // Use the filtered API with showTrashed=true to get only trashed images
      const response = await fetch(`/api/images-filtered?${new URLSearchParams({
        showTrashed: 'true',
        sort: sortBy,
        limit: ITEMS_PER_PAGE.toString(),
        offset: offset.toString(),
        ...(searchQuery && { search: searchQuery })
      })}`);

      if (!response.ok) {
        throw new Error('Failed to load trashed images');
      }

      const data = await response.json();
      const newImages = data.images || [];

      if (reset) {
        setImages(newImages);
        setCurrentOffset(ITEMS_PER_PAGE);
      } else {
        setImages(prev => [...prev, ...newImages]);
        setCurrentOffset(prev => prev + ITEMS_PER_PAGE);
      }

      setHasMore(data.hasMore || false);
      setTotalCount(data.total || newImages.length);

    } catch (error) {
      console.error('Failed to load trashed images:', error);
    } finally {
      setLoading(false);
    }
  }, [sortBy, loading, currentOffset, searchQuery, ITEMS_PER_PAGE]);

  // Load more images when scrolled to bottom
  const loadMore = useCallback(() => {
    if (hasMore && !loading) {
      loadImages(false);
    }
  }, [hasMore, loading, loadImages]);

  // Intersection observer for infinite scroll
  const { ref: loadMoreRef } = useIntersectionObserver({
    onIntersect: loadMore,
    threshold: 0.1,
  });

  // Load data on mount and when filters change
  useEffect(() => {
    setCurrentOffset(0);
    setImages([]);
    loadImages(true);
  }, [sortBy, settings.sourcePath]);

  // Debounced search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setCurrentOffset(0);
      setImages([]);
      loadImages(true);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  const handleImageClick = (image: ImageData, index: number) => {
    if (isSelectMode) {
      toggleImageSelection(image.path);
    } else {
      setLightboxIndex(index);
      setLightboxOpen(true);
    }
  };

  const handleRestoreImage = async (imagePath: string) => {
    try {
      // Remove the trash status by setting it to empty string
      await imageApi.markStatus(imagePath, '');
      // Remove the image from the current list without reloading
      setImages(prev => prev.filter(img => img.path !== imagePath));
      setTotalCount(prev => prev - 1);
    } catch (error) {
      console.error('Failed to restore image:', error);
    }
  };

  const handleBulkRestore = async () => {
    try {
      const pathsToRestore = Array.from(selectedImages);
      const promises = pathsToRestore.map(path =>
        imageApi.markStatus(path, '')
      );
      await Promise.all(promises);

      // Remove the restored images from the current list without reloading
      setImages(prev => prev.filter(img => !pathsToRestore.includes(img.path)));
      setTotalCount(prev => prev - pathsToRestore.length);

      clearSelection();
      setSelectMode(false);
    } catch (error) {
      console.error('Failed to restore images:', error);
    }
  };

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

  const filteredImages = images;

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      {/* Header */}
      <div className="bg-dark-surface rounded-lg p-4 mb-4">
        <div className="flex items-center gap-4 mb-4">
          {/* Search */}
          <input
            type="text"
            className="flex-1 px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
            placeholder="Search trashed images..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          {/* Sort */}
          <select
            className="px-3 py-2 bg-dark-bg rounded border border-gray-600"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="name">Name</option>
            <option value="size">Size</option>
          </select>

          {/* Select Mode */}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isSelectMode}
              onChange={(e) => setSelectMode(e.target.checked)}
            />
            Select
          </label>

          {/* View Mode */}
          <button
            className="px-3 py-2 bg-gray-600 hover:bg-gray-700 rounded"
            onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
          >
            {viewMode === 'grid' ? <Grid className="w-4 h-4" /> : <List className="w-4 h-4" />}
          </button>

          {/* Refresh */}
          <button
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded"
            onClick={() => {
              setCurrentOffset(0);
              setImages([]);
              loadImages(true);
            }}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Bulk actions when in select mode */}
        {isSelectMode && selectedImages.size > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400">{selectedImages.size} selected</span>
            <button
              className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-sm flex items-center gap-1"
              onClick={handleBulkRestore}
            >
              <RotateCcw className="w-3 h-3" />
              Restore
            </button>
            <button
              className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-sm"
              onClick={clearSelection}
            >
              Clear
            </button>
          </div>
        )}

        <div className="text-sm text-gray-400">
          <span className="text-orange-400">🗑️ Trash:</span> {filteredImages.length.toLocaleString()} of {totalCount.toLocaleString()} images loaded
          {hasMore && (
            <span className="ml-2 text-blue-400">• Scroll to load more</span>
          )}
        </div>
      </div>

      {/* Images Grid/List */}
      <div className="flex-1 overflow-y-auto">
        {filteredImages.length === 0 && !loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <p className="text-xl mb-2">🎉 Trash is empty!</p>
              <p className="text-gray-400">No trashed images to recover</p>
            </div>
          </div>
        ) : (
          <>
            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 p-4">
                {filteredImages.map((image, index) => {
                  const isSelected = selectedImages.has(image.path);
                  return (
                    <div
                      key={image.path}
                      className={`
                        relative aspect-square bg-gray-800 rounded-lg overflow-hidden cursor-pointer
                        hover:ring-2 hover:ring-gray-600 transition-all group
                        ${isSelected ? 'ring-2 ring-green-500' : ''}
                      `}
                      onClick={() => handleImageClick(image, index)}
                    >
                      <img
                        src={`/images/${encodeURIComponent(image.path)}`}
                        alt={image.name}
                        className="w-full h-full object-cover opacity-60"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />

                      {/* Trash overlay */}
                      <div className="absolute inset-0 bg-red-900 bg-opacity-30 flex items-center justify-center">
                        <div className="text-4xl">🗑️</div>
                      </div>

                      {/* Copy path button */}
                      <button
                        className="absolute top-2 left-2 w-6 h-6 bg-black bg-opacity-70 hover:bg-opacity-90 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={async (e) => {
                          e.stopPropagation();
                          handleCopyPath(image.path);
                        }}
                        title="Copy image path"
                      >
                        <Copy className="w-3 h-3 text-white" />
                      </button>

                      {/* Selection indicator */}
                      {isSelected && (
                        <div className="absolute top-2 left-10 w-6 h-6 bg-green-500 rounded-full flex items-center justify-center">
                          <span className="text-white text-xs">✓</span>
                        </div>
                      )}

                      {/* Score/Status overlay */}
                      {(image.score !== undefined || image.status) && (
                        <div className="absolute top-2 right-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-xs">
                          {image.score !== undefined && <div>{image.score}</div>}
                          {image.status && <div className="capitalize">{image.status}</div>}
                        </div>
                      )}

                      {/* Action buttons */}
                      {!isSelectMode && (
                        <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                          <button
                            className="px-2 py-1 bg-green-600 hover:bg-green-700 rounded text-xs flex items-center gap-1"
                            onClick={async (e) => {
                              e.stopPropagation();
                              handleRestoreImage(image.path);
                            }}
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restore
                          </button>
                          <button
                            className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await addToQueue(image.path);
                            }}
                          >
                            Queue
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4 p-4">
                {filteredImages.map((image, index) => {
                  const isSelected = selectedImages.has(image.path);
                  return (
                    <div
                      key={image.path}
                      className={`
                        bg-dark-surface rounded-lg overflow-hidden cursor-pointer hover:bg-gray-800
                        ${isSelected ? 'ring-2 ring-green-500' : ''}
                      `}
                      onClick={() => handleImageClick(image, index)}
                    >
                      <div className="flex gap-4 p-4">
                        <div className="relative">
                          <img
                            src={`/images/${encodeURIComponent(image.path)}`}
                            alt="Trashed image"
                            className="w-24 h-24 object-cover rounded opacity-60"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-red-900 bg-opacity-30 rounded flex items-center justify-center">
                            <div className="text-xl">🗑️</div>
                          </div>
                          {/* Copy path button */}
                          <button
                            className="absolute top-1 left-1 w-5 h-5 bg-black bg-opacity-70 hover:bg-opacity-90 rounded flex items-center justify-center"
                            onClick={async (e) => {
                              e.stopPropagation();
                              handleCopyPath(image.path);
                            }}
                            title="Copy image path"
                          >
                            <Copy className="w-3 h-3 text-white" />
                          </button>
                        </div>
                        <div className="flex-1">
                          <div className="text-sm text-gray-400 mt-1">
                            <span className="text-red-400">Trashed</span>
                            {image.score !== undefined && <span> • Score: {image.score}</span>}
                            {image.created && (
                              <span> • {new Date(image.created).toLocaleDateString()}</span>
                            )}
                          </div>
                        </div>
                        {!isSelectMode && (
                          <div className="flex gap-2">
                            <button
                              className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-sm flex items-center gap-1"
                              onClick={async (e) => {
                                e.stopPropagation();
                                handleRestoreImage(image.path);
                              }}
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </button>
                            <button
                              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-sm"
                              onClick={async (e) => {
                                e.stopPropagation();
                                await addToQueue(image.path);
                              }}
                            >
                              Queue
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Load more trigger */}
            {hasMore && (
              <div ref={loadMoreRef} className="p-6 text-center">
                {loading ? (
                  <div className="flex items-center justify-center gap-2 text-gray-400">
                    <div className="w-4 h-4 border-2 border-gray-400 border-t-white rounded-full animate-spin" />
                    Loading more images...
                  </div>
                ) : (
                  <div className="text-gray-500">Scroll for more images</div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Lightbox */}
      {lightboxOpen && (
        <Lightbox
          images={filteredImages}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
};