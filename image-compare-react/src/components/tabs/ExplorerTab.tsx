import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { VirtualImageGrid } from '@/components/common/VirtualImageGrid';
import { DirectoryTree } from '@/components/explorer/DirectoryTree';
import { Lightbox } from '@/components/common/Lightbox';
import { useStore } from '@/store/useStore';
import { imageApi } from '@/services/api';
import { debounce } from '@/utils/debounce';
import { useHotkeys } from 'react-hotkeys-hook';
import { ChevronDown, Grid, List, Check } from 'lucide-react';
import type { ImageData } from '@/types';

export const ExplorerTab: React.FC = () => {
  const {
    selectedImages,
    isSelectMode,
    toggleImageSelection,
    clearSelection,
    setSelectMode,
    addToQueue,
    setReferenceImage,
    settings,
    explorerPath,
    setExplorerPath,
  } = useStore();
  
  const [loading, setLoading] = useState(false);
  const [images, setImages] = useState<ImageData[]>([]);
  const [allDirectories, setAllDirectories] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedDir, setSelectedDir] = useState<string | null>(explorerPath !== settings.sourcePath ? explorerPath : null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'name' | 'score-desc' | 'score-asc'>('date-desc');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [hideBad, setHideBad] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState<ImageData[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [showDirDropdown, setShowDirDropdown] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  
  // Load images and directories
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // Load directory tree
      const dirData = await imageApi.getDirectories();
      setAllDirectories(dirData.directories || []);
      
      // Load images from selected directory or source path
      const pathToLoad = selectedDir || settings.sourcePath;
      const data = await imageApi.getExplorerContents(pathToLoad);
      
      // Show all images from the selected directory and subdirectories
      let filteredImages = (data.images || []).filter((img: ImageData) => {
        return img.path.startsWith(pathToLoad);
      });
      
      // Sort by newest first (default)
      filteredImages.sort((a: ImageData, b: ImageData) => {
        const aTime = a.modified || a.mtime || a.created || 0;
        const bTime = b.modified || b.mtime || b.created || 0;
        return Number(bTime) - Number(aTime);
      });
      
      setImages(filteredImages);
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoading(false);
    }
  }, [selectedDir, settings.sourcePath]);
  
  // Debounced search
  const debouncedSearch = useMemo(
    () => debounce((query: string) => {
      setSearchQuery(query);
    }, 300),
    []
  );
  
  // Load data on mount and when directory changes
  useEffect(() => {
    loadData();
  }, [loadData]);
  
  // Keyboard shortcuts
  useHotkeys('q', () => {
    if (selectedImages.size > 0) {
      handleBulkAddToQueue();
    }
  }, { enabled: isSelectMode });
  
  // Filter and sort images
  const filteredImages = useMemo(() => {
    let filtered = [...images];
    
    // Search filter
    if (searchQuery) {
      const search = searchQuery.toLowerCase();
      filtered = filtered.filter(img => 
        img.name.toLowerCase().includes(search) ||
        img.path.toLowerCase().includes(search)
      );
    }
    
    // Status filter
    if (statusFilter) {
      if (statusFilter === 'none') {
        filtered = filtered.filter(img => !img.status);
      } else {
        filtered = filtered.filter(img => img.status === statusFilter);
      }
    }
    
    // Tag filter
    if (tagFilter) {
      filtered = filtered.filter(img => img.tags?.includes(tagFilter));
    }
    
    // Hide bad filter
    if (hideBad) {
      filtered = filtered.filter(img => img.status !== 'bad');
    }
    
    // Date range filter
    if (dateFrom || dateTo) {
      filtered = filtered.filter(img => {
        const imgDate = new Date(img.created || img.modified || img.mtime || 0);
        if (dateFrom && imgDate < new Date(dateFrom)) return false;
        if (dateTo && imgDate > new Date(dateTo + 'T23:59:59')) return false;
        return true;
      });
    }
    
    // Sort
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'date-desc':
          return Number(b.modified || b.mtime || b.created || 0) - Number(a.modified || a.mtime || a.created || 0);
        case 'date-asc':
          return Number(a.modified || a.mtime || a.created || 0) - Number(b.modified || b.mtime || b.created || 0);
        case 'name':
          return a.name.localeCompare(b.name);
        case 'score-desc':
          return (b.score || 0) - (a.score || 0);
        case 'score-asc':
          return (a.score || 0) - (b.score || 0);
        default:
          return 0;
      }
    });
    
    return filtered;
  }, [images, searchQuery, statusFilter, tagFilter, hideBad, dateFrom, dateTo, sortBy]);
  
  // Get unique tags from all images
  const allTags = useMemo(() => {
    const tags = new Set<string>();
    images.forEach(img => {
      img.tags?.forEach(tag => tags.add(tag));
    });
    return Array.from(tags).sort();
  }, [images]);
  
  // Handle image click
  const handleImageClick = useCallback((image: ImageData, event: React.MouseEvent) => {
    if (isSelectMode) {
      toggleImageSelection(image.path);
    } else if (!event.ctrlKey && !event.metaKey) {
      // Open in lightbox
      setLightboxImages(filteredImages);
      setLightboxIndex(filteredImages.findIndex(img => img.path === image.path));
      setLightboxOpen(true);
    }
  }, [isSelectMode, toggleImageSelection, filteredImages]);
  
  // Handle mark status
  const handleMarkStatus = useCallback(async (imagePath: string, status: string) => {
    try {
      await imageApi.markStatus(imagePath, status);
      // Reload to show updated status
      await loadData();
    } catch (error) {
      console.error('Failed to mark status:', error);
    }
  }, [loadData]);
  
  // Handle bulk operations
  const handleBulkAddToQueue = useCallback(() => {
    const selectedPaths = Array.from(selectedImages);
    selectedPaths.forEach(path => addToQueue(path));
    clearSelection();
    setSelectMode(false);
  }, [selectedImages, addToQueue, clearSelection, setSelectMode]);
  
  const handleBulkMarkStatus = useCallback(async (status: string) => {
    const selectedPaths = Array.from(selectedImages);
    for (const path of selectedPaths) {
      await imageApi.markStatus(path, status);
    }
    clearSelection();
    setSelectMode(false);
    await loadData();
  }, [selectedImages, clearSelection, setSelectMode, loadData]);
  
  const handleBulkAdjustScore = useCallback(async (adjustment: number) => {
    const selectedPaths = Array.from(selectedImages);
    for (const path of selectedPaths) {
      await imageApi.adjustScore(path, adjustment);
    }
    clearSelection();
    setSelectMode(false);
    await loadData();
  }, [selectedImages, clearSelection, setSelectMode, loadData]);
  
  // Select all visible images
  const selectAll = useCallback(() => {
    filteredImages.forEach(img => {
      if (!selectedImages.has(img.path)) {
        toggleImageSelection(img.path);
      }
    });
  }, [filteredImages, selectedImages, toggleImageSelection]);
  
  // Render image actions
  const renderImageActions = useCallback((image: ImageData) => (
    <div className="absolute bottom-2 left-2 right-2 flex justify-between items-end opacity-0 group-hover:opacity-100 transition-opacity">
      {/* Left side - status and score */}
      <div className="flex items-center gap-2">
        {image.status && (
          <span className={`text-xs px-2 py-1 rounded ${
            image.status === 'wow' ? 'bg-green-600' :
            image.status === 'bad' ? 'bg-red-600' :
            'bg-gray-600'
          }`}>
            {image.status}
          </span>
        )}
      </div>
      
      {/* Right side - action buttons */}
      <div className="flex gap-1">
        <button
          className="p-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
          onClick={(e) => {
            e.stopPropagation();
            addToQueue(image.path);
          }}
          title="Add to queue (Q)"
        >
          Queue
        </button>
      </div>
    </div>
  ), [addToQueue]);
  
  // Get current directory name
  const currentPath = selectedDir || settings.sourcePath;
  const currentDirName = !selectedDir || selectedDir === settings.sourcePath 
    ? 'All Images' 
    : selectedDir.split('/').pop() || selectedDir;
    
  return (
    <div className="h-[calc(100vh-48px)] flex flex-col">
      {/* Fixed Header */}
      <div className="border-b border-gray-700 pb-2 mb-2">
        {/* Compact header row */}
        <div className="flex items-center gap-2">
            {/* Directory dropdown */}
            <button
              className="flex-1 px-3 py-1.5 bg-dark-bg rounded border border-gray-600 hover:border-gray-500 flex justify-between items-center text-sm"
              onClick={() => setShowDirDropdown(!showDirDropdown)}
            >
              <span className="flex items-center gap-1">
                <ChevronDown className={`w-3 h-3 transition-transform ${showDirDropdown ? 'rotate-180' : ''}`} />
                <span className="font-medium">{currentDirName}</span>
              </span>
              <span className="text-xs text-gray-400">{filteredImages.length} images</span>
            </button>
            
            {/* Filters button */}
            <button
              className="flex items-center gap-1 px-3 py-1.5 bg-gray-600 hover:bg-gray-700 rounded text-sm"
              onClick={() => setShowFilters(!showFilters)}
            >
              <ChevronDown className={`w-3 h-3 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
              Filters
            </button>
            
            {/* Select mode checkbox */}
            <label className="flex items-center gap-2 px-3 py-1.5 bg-gray-600 hover:bg-gray-700 rounded text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isSelectMode}
                onChange={(e) => setSelectMode(e.target.checked)}
                className="w-4 h-4"
              />
              Select
            </label>
            
            {/* View mode toggle */}
            <button
              className="px-3 py-1.5 bg-gray-600 hover:bg-gray-700 rounded text-sm"
              onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              title="Toggle view mode"
            >
              {viewMode === 'grid' ? <Grid className="w-3 h-3" /> : <List className="w-3 h-3" />}
            </button>
          </div>
          
          {/* Bulk actions when in select mode */}
          {isSelectMode && selectedImages.size > 0 && (
            <div className="flex items-center gap-2 mt-2">
              <span className="text-sm text-gray-400 mr-2">{selectedImages.size} selected</span>
              <button
                className="px-2 py-1 bg-red-600 hover:bg-red-700 rounded text-xs"
                onClick={() => handleBulkMarkStatus('bad')}
              >
                Bad
              </button>
              <button
                className="px-2 py-1 bg-gray-600 hover:bg-gray-700 rounded text-xs"
                onClick={() => handleBulkAdjustScore(-10)}
              >
                -10
              </button>
              <button
                className="px-2 py-1 bg-gray-600 hover:bg-gray-700 rounded text-xs"
                onClick={() => handleBulkAdjustScore(-5)}
              >
                -5
              </button>
              <button
                className="px-2 py-1 bg-gray-600 hover:bg-gray-700 rounded text-xs"
                onClick={() => handleBulkAdjustScore(5)}
              >
                +5
              </button>
              <button
                className="px-2 py-1 bg-gray-600 hover:bg-gray-700 rounded text-xs"
                onClick={() => handleBulkAdjustScore(10)}
              >
                +10
              </button>
              <button
                className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
                onClick={handleBulkAddToQueue}
              >
                Queue
              </button>
            </div>
          )}
          
          {/* Directory dropdown */}
          {showDirDropdown && (
            <div className="mt-2 bg-dark-bg border border-gray-600 rounded-lg max-h-96 overflow-y-auto">
              <DirectoryTree
                selectedDir={currentPath}
                onSelectDir={(dir) => {
                  setSelectedDir(dir === settings.sourcePath ? null : dir);
                  setExplorerPath(dir);
                  setShowDirDropdown(false);
                }}
              />
            </div>
          )}
          
          {/* Collapsible filters */}
          {showFilters && (
            <div className="space-y-3 pt-3 border-t border-gray-700">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  className="px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                  placeholder="Search filenames..."
                  onChange={(e) => debouncedSearch(e.target.value)}
                />
                
                <select
                  className="px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                >
                  <option value="">All tags</option>
                  {allTags.map(tag => (
                    <option key={tag} value={tag}>{tag}</option>
                  ))}
                </select>
                
                <select
                  className="px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All statuses</option>
                  <option value="wow">Wow</option>
                  <option value="face-fix">Face Fix</option>
                  <option value="deformed">Deformed</option>
                  <option value="artifact">Has Artifacts</option>
                  <option value="almost">Almost Perfect</option>
                  <option value="bad">Bad</option>
                  <option value="none">No status</option>
                </select>
                
                <select
                  className="px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                >
                  <option value="date-desc">Sort by Date (Newest First)</option>
                  <option value="date-asc">Sort by Date (Oldest First)</option>
                  <option value="name">Sort by Name</option>
                  <option value="score-desc">Sort by Score (High to Low)</option>
                  <option value="score-asc">Sort by Score (Low to High)</option>
                </select>
              </div>
              
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={hideBad}
                    onChange={(e) => setHideBad(e.target.checked)}
                    className="rounded"
                  />
                  <span>Hide Bad</span>
                </label>
                
                <button
                  className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded"
                  onClick={() => setSelectMode(!isSelectMode)}
                >
                  {isSelectMode ? 'Cancel Selection' : 'Select Mode'}
                </button>
              </div>
              
              {/* Date range filter */}
              <div className="flex items-center gap-2">
                <label className="text-sm">Date Range:</label>
                <input
                  type="date"
                  className="px-2 py-1 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
                <span>to</span>
                <input
                  type="date"
                  className="px-2 py-1 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
                <button
                  className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-sm"
                  onClick={() => {
                    setDateFrom('');
                    setDateTo('');
                  }}
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
        
      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-2xl animate-pulse">Loading...</div>
          </div>
        ) : filteredImages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <p className="text-xl mb-2">No images found</p>
              <p className="text-gray-400">
                {searchQuery ? 'Try adjusting your search' : 'Select a directory or check your filters'}
              </p>
            </div>
          </div>
        ) : (
          <React.Fragment key={viewMode}>
            {viewMode === 'grid' ? (
              <VirtualImageGrid
                images={filteredImages}
                onImageClick={handleImageClick}
                selectedImages={selectedImages}
                isSelectMode={isSelectMode}
                onToggleSelection={toggleImageSelection}
                renderActions={!isSelectMode ? renderImageActions : undefined}
              />
            ) : (
              <div className="overflow-y-auto h-full px-4">
                <ImageList
                  images={filteredImages}
                  onImageClick={handleImageClick}
                  selectedImages={selectedImages}
                  isSelectMode={isSelectMode}
                  onToggleSelection={toggleImageSelection}
                  renderActions={!isSelectMode ? renderImageActions : undefined}
                />
              </div>
            )}
          </React.Fragment>
        )}
      </div>
      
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
interface ImageListProps {
  images: ImageData[];
  onImageClick: (image: ImageData, event: React.MouseEvent) => void;
  selectedImages: Set<string>;
  isSelectMode: boolean;
  onToggleSelection: (path: string) => void;
  renderActions?: (image: ImageData) => React.ReactNode;
}

const ImageList: React.FC<ImageListProps> = React.memo(({
  images,
  onImageClick,
  selectedImages,
  isSelectMode,
  onToggleSelection,
  renderActions,
}) => {
  return (
    <div className="space-y-6">
      {images.map((image) => {
        const isSelected = selectedImages.has(image.path);
        
        return (
          <div
            key={image.path}
            className={`
              bg-dark-surface rounded-lg overflow-hidden
              cursor-pointer hover:bg-gray-800 transition-colors
              ${isSelected ? 'ring-2 ring-green-500' : ''}
            `}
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
              
              {/* Selection checkmark overlay */}
              {isSelectMode && isSelected && (
                <div className="absolute top-2 left-2 w-6 h-6 bg-green-500 bg-opacity-80 rounded-full flex items-center justify-center">
                  <Check className="w-4 h-4 text-white" />
                </div>
              )}
            </div>
            
            {/* Image details below */}
            <div className="p-4">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <p className="font-medium">{image.name}</p>
                  <div className="flex items-center gap-4 mt-2 text-sm text-gray-400">
                    {image.status && (
                      <span className="text-blue-400 capitalize">{image.status}</span>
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
                
                {!isSelectMode && renderActions && (
                  <div className="ml-4">
                    {renderActions(image)}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
});