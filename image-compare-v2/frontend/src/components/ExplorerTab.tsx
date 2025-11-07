import React, { useState, useEffect, useCallback } from 'react';
import { useStore } from '@/store';
import { imageApi } from '@/services/api';
import { useIntersectionObserver } from '@/hooks/useIntersectionObserver';
import { Lightbox } from './Lightbox';
import type { ImageData } from '@/types';
import { ChevronDown, Grid, List, Folder, Copy, FolderOpen } from 'lucide-react';

export const ExplorerTab: React.FC = () => {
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
  // Virtual scrolling removed for now
  const [totalCount, setTotalCount] = useState(0);
  const ITEMS_PER_PAGE = 100; // Load 100 images at a time
  const [selectedDir, setSelectedDir] = useState<string | null>(null);
  const [showDirDropdown, setShowDirDropdown] = useState(false);
  const [directories, setDirectories] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'size'>('newest');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // Load directories
  const loadDirectories = useCallback(async () => {
    try {
      const data = await imageApi.getDirectoryTree(settings.sourcePath);
      if (data.directories) {
        setDirectories([
          { name: 'All Images', path: settings.sourcePath },
          ...data.directories
        ]);
      }
    } catch (error) {
      console.error('Failed to load directories:', error);
    }
  }, [settings.sourcePath]);

  // Load images with pagination using the filtered images API
  const loadImages = useCallback(async (reset = true) => {
    if (loading) return;

    setLoading(true);
    try {
      const pathToLoad = selectedDir || settings.sourcePath;
      const offset = reset ? 0 : currentOffset;

      // Use the paginated API instead of loading all images
      const params: Record<string, string> = {
        directory: selectedDir ? pathToLoad.replace(settings.sourcePath + '/', '') : '',
        sort: sortBy,
        limit: ITEMS_PER_PAGE.toString(),
        offset: offset.toString(),
      };

      if (searchQuery) params.search = searchQuery;
      if (statusFilter) params.status = statusFilter;
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;

      const response = await fetch(`/api/images-filtered?${new URLSearchParams(params)}`);

      if (!response.ok) {
        throw new Error('Failed to load images');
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
      console.error('Failed to load images:', error);
    } finally {
      setLoading(false);
    }
  }, [selectedDir, settings.sourcePath, sortBy, loading, currentOffset, searchQuery, statusFilter, dateFrom, dateTo, ITEMS_PER_PAGE]);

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
    loadDirectories();
  }, [loadDirectories]);

  useEffect(() => {
    setCurrentOffset(0);
    setImages([]); // Clear existing images
    loadImages(true);
  }, [selectedDir, sortBy, settings.sourcePath, statusFilter, dateFrom, dateTo]);

  // Debounced search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setCurrentOffset(0);
      setImages([]);
      loadImages(true);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  // Images are already filtered by the API, so we don't need client-side filtering
  const filteredImages = images;

  const handleImageClick = (image: ImageData, index: number) => {
    if (isSelectMode) {
      toggleImageSelection(image.path);
    } else {
      setLightboxIndex(index);
      setLightboxOpen(true);
    }
  };

  const handleBulkAddToQueue = async () => {
    await Promise.all(Array.from(selectedImages).map(path => addToQueue(path)));
    clearSelection();
    setSelectMode(false);
  };

  const handleBulkMarkStatus = async (status: string) => {
    const promises = Array.from(selectedImages).map(path =>
      imageApi.markStatus(path, status)
    );

    try {
      await Promise.all(promises);
      // Refresh the images to show updated status
      loadImages(true);
    } catch (error) {
      console.error('Failed to mark images:', error);
    }
  };

  const handleBulkAdjustScore = async (adjustment: number) => {
    const promises = Array.from(selectedImages).map(path => {
      // Find current score
      const image = images.find(img => img.path === path);
      const currentScore = image?.score || 0;
      const newScore = currentScore + adjustment;

      return imageApi.adjustScore(path, newScore);
    });

    try {
      await Promise.all(promises);
      // Refresh the images to show updated scores
      loadImages(true);
    } catch (error) {
      console.error('Failed to adjust scores:', error);
    }
  };

  const handleSelectAll = () => {
    images.forEach(image => {
      if (!selectedImages.has(image.path)) {
        toggleImageSelection(image.path);
      }
    });
  };

  const handleDeselectAll = () => {
    clearSelection();
  };

  const handleTrashImage = async (imagePath: string) => {
    try {
      await imageApi.markStatus(imagePath, 'trash');
      // Remove the image from the current list without reloading
      setImages(prev => prev.filter(img => img.path !== imagePath));
      setTotalCount(prev => prev - 1);
    } catch (error) {
      console.error('Failed to trash image:', error);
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

  const handleOpenContainingFolder = (imagePath: string) => {
    // Extract directory from image path
    const directory = imagePath.substring(0, imagePath.lastIndexOf('/'));

    // Check if this directory exists in our directories list
    const dirExists = directories.find(d => d.path === directory);

    if (dirExists) {
      setSelectedDir(directory);
    } else {
      // If not in list, add it and select it
      setDirectories(prev => [...prev, { name: directory.split('/').pop() || directory, path: directory }]);
      setSelectedDir(directory);
    }

    // Clear search to show all images in the folder
    setSearchQuery('');
  };

  const currentDirName = selectedDir
    ? directories.find(d => d.path === selectedDir)?.name || 'Unknown'
    : 'All Images';

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      {/* Header */}
      <div className="bg-dark-surface rounded-lg p-4 mb-4">
        <div className="flex items-center gap-4 mb-4">
          {/* Directory Selector */}
          <div className="relative flex-1">
            <button
              className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 hover:border-gray-500 flex justify-between items-center"
              onClick={() => setShowDirDropdown(!showDirDropdown)}
            >
              <span className="flex items-center gap-2">
                <Folder className="w-4 h-4" />
                {currentDirName}
              </span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showDirDropdown ? 'rotate-180' : ''}`} />
            </button>

            {showDirDropdown && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-dark-bg border border-gray-600 rounded-lg max-h-64 overflow-y-auto z-10">
                {directories.map((dir, idx) => (
                  <button
                    key={idx}
                    className={`w-full px-3 py-2 text-left hover:bg-gray-700 ${
                      (selectedDir || settings.sourcePath) === dir.path ? 'bg-gray-700' : ''
                    }`}
                    onClick={() => {
                      setSelectedDir(dir.path === settings.sourcePath ? null : dir.path);
                      setShowDirDropdown(false);
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <Folder className="w-4 h-4" />
                      {dir.name}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Search */}
          <input
            type="text"
            className="px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
            placeholder="Search images..."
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

          {/* Advanced Filters Toggle */}
          <button
            className="px-3 py-2 bg-purple-600 hover:bg-purple-700 rounded text-sm"
            onClick={() => setShowFilters(!showFilters)}
          >
            {showFilters ? 'Hide Filters' : 'More Filters'}
          </button>
        </div>

        {/* Advanced Filters */}
        {showFilters && (
          <div className="bg-dark-surface p-4 rounded-lg space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Status Filter */}
              <div>
                <label className="block text-sm font-medium mb-1">Status</label>
                <select
                  className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="wow">Wow</option>
                  <option value="face-fix">Face Fix</option>
                  <option value="deformed">Deformed</option>
                  <option value="artifact">Has Artifacts</option>
                  <option value="almost">Almost Perfect</option>
                  <option value="bad">Bad</option>
                  <option value="none">No Status</option>
                </select>
              </div>

              {/* Date From */}
              <div>
                <label className="block text-sm font-medium mb-1">From Date</label>
                <input
                  type="date"
                  className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </div>

              {/* Date To */}
              <div>
                <label className="block text-sm font-medium mb-1">To Date</label>
                <input
                  type="date"
                  className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-sm"
                onClick={() => {
                  setStatusFilter('');
                  setDateFrom('');
                  setDateTo('');
                }}
              >
                Clear Filters
              </button>
            </div>
          </div>
        )}

        {/* Bulk actions when in select mode */}
        {isSelectMode && (
          <div className="bg-dark-surface p-4 rounded-lg">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-400">{selectedImages.size} selected</span>
                <button
                  className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
                  onClick={handleSelectAll}
                >
                  Select All
                </button>
                <button
                  className="px-2 py-1 bg-gray-600 hover:bg-gray-700 rounded text-xs"
                  onClick={handleDeselectAll}
                >
                  Deselect All
                </button>
              </div>
            </div>

            {selectedImages.size > 0 && (
              <div className="flex flex-wrap gap-2">
                {/* Status marking */}
                <button
                  className="px-2 py-1 bg-red-600 hover:bg-red-700 rounded text-xs"
                  onClick={() => handleBulkMarkStatus('bad')}
                >
                  Mark Bad
                </button>
                <button
                  className="px-2 py-1 bg-orange-600 hover:bg-orange-700 rounded text-xs"
                  onClick={() => handleBulkMarkStatus('face-fix')}
                >
                  Face Fix
                </button>
                <button
                  className="px-2 py-1 bg-red-500 hover:bg-red-600 rounded text-xs"
                  onClick={() => handleBulkMarkStatus('deformed')}
                >
                  Deformed
                </button>
                <button
                  className="px-2 py-1 bg-pink-600 hover:bg-pink-700 rounded text-xs"
                  onClick={() => handleBulkMarkStatus('artifact')}
                >
                  Artifacts
                </button>
                <button
                  className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
                  onClick={() => handleBulkMarkStatus('almost')}
                >
                  Almost Perfect
                </button>

                {/* Score adjustments */}
                <button
                  className="px-2 py-1 bg-green-600 hover:bg-green-700 rounded text-xs"
                  onClick={() => handleBulkAdjustScore(1)}
                >
                  Score +1
                </button>
                <button
                  className="px-2 py-1 bg-green-700 hover:bg-green-800 rounded text-xs"
                  onClick={() => handleBulkAdjustScore(5)}
                >
                  Score +5
                </button>
                <button
                  className="px-2 py-1 bg-red-500 hover:bg-red-600 rounded text-xs"
                  onClick={() => handleBulkAdjustScore(-1)}
                >
                  Score -1
                </button>
                <button
                  className="px-2 py-1 bg-yellow-600 hover:bg-yellow-700 rounded text-xs"
                  onClick={() => handleBulkAdjustScore(100)}
                >
                  Wow (+100)
                </button>

                {/* Queue operations */}
                <button
                  className="px-2 py-1 bg-purple-600 hover:bg-purple-700 rounded text-xs"
                  onClick={handleBulkAddToQueue}
                >
                  Add to Queue
                </button>
              </div>
            )}
          </div>
        )}

        <div className="text-sm text-gray-400">
          {filteredImages.length.toLocaleString()} of {totalCount.toLocaleString()} images loaded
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
              <p className="text-xl mb-2">No images found</p>
              <p className="text-gray-400">Try adjusting your search or directory selection</p>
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
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />

                      {/* Selection indicator */}
                      {isSelected && (
                        <div className="absolute top-2 left-2 w-6 h-6 bg-green-500 rounded-full flex items-center justify-center">
                          <span className="text-white text-xs">✓</span>
                        </div>
                      )}

                      {/* Copy path and open folder buttons */}
                      <div className="absolute top-2 left-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          className="w-6 h-6 bg-black bg-opacity-70 hover:bg-opacity-90 rounded flex items-center justify-center"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyPath(image.path);
                          }}
                          title="Copy image path"
                        >
                          <Copy className="w-3 h-3 text-white" />
                        </button>
                        <button
                          className="w-6 h-6 bg-black bg-opacity-70 hover:bg-opacity-90 rounded flex items-center justify-center"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenContainingFolder(image.path);
                          }}
                          title="Open containing folder"
                        >
                          <FolderOpen className="w-3 h-3 text-white" />
                        </button>
                      </div>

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
                            className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await addToQueue(image.path);
                            }}
                          >
                            Queue
                          </button>
                          <button
                            className="px-2 py-1 bg-gray-800 hover:bg-gray-900 rounded text-xs border border-gray-600"
                            onClick={async (e) => {
                              e.stopPropagation();
                              handleTrashImage(image.path);
                            }}
                          >
                            🗑️
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col">
                {filteredImages.map((image, index) => {
                  const isSelected = selectedImages.has(image.path);
                  return (
                    <div
                      key={image.path}
                      className={`
                        relative h-screen bg-dark-surface overflow-hidden cursor-pointer group
                        ${isSelected ? 'ring-4 ring-green-500' : ''}
                      `}
                      onClick={() => handleImageClick(image, index)}
                    >
                      <img
                        src={`/images/${encodeURIComponent(image.path)}`}
                        alt="Full screen image"
                        className="w-full h-full object-contain"
                        loading="lazy"
                      />

                      {/* Copy path and open folder buttons */}
                      <div className="absolute top-4 left-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          className="w-8 h-8 bg-black bg-opacity-70 hover:bg-opacity-90 rounded flex items-center justify-center"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyPath(image.path);
                          }}
                          title="Copy image path"
                        >
                          <Copy className="w-4 h-4 text-white" />
                        </button>
                        <button
                          className="w-8 h-8 bg-black bg-opacity-70 hover:bg-opacity-90 rounded flex items-center justify-center"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenContainingFolder(image.path);
                          }}
                          title="Open containing folder"
                        >
                          <FolderOpen className="w-4 h-4 text-white" />
                        </button>
                      </div>

                      {/* Selection indicator */}
                      {isSelected && (
                        <div className="absolute top-4 left-16 w-8 h-8 bg-green-500 rounded-full flex items-center justify-center">
                          <span className="text-white text-sm">✓</span>
                        </div>
                      )}

                      {/* Score/Status overlay */}
                      {(image.score !== undefined || image.status) && (
                        <div className="absolute top-4 right-4 bg-black bg-opacity-70 text-white px-3 py-2 rounded">
                          {image.score !== undefined && <div>Score: {image.score}</div>}
                          {image.status && <div className="capitalize">{image.status}</div>}
                        </div>
                      )}

                      {/* Action buttons */}
                      {!isSelectMode && (
                        <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
                          <button
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded"
                            onClick={async (e) => {
                              e.stopPropagation();
                              addToQueue(image.path);
                            }}
                          >
                            Queue
                          </button>
                          <button
                            className="px-4 py-2 bg-gray-800 hover:bg-gray-900 rounded border border-gray-600"
                            onClick={async (e) => {
                              e.stopPropagation();
                              handleTrashImage(image.path);
                            }}
                          >
                            🗑️
                          </button>
                        </div>
                      )}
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