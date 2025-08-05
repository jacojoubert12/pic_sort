import React, { useState } from 'react';
import { DirectoryTree } from './DirectoryTree';
import { ChevronDown, ChevronUp, Search, SortAsc } from 'lucide-react';

interface ExplorerFiltersProps {
  sortOrder: 'newest' | 'oldest' | 'name' | 'size';
  onSortChange: (order: 'newest' | 'oldest' | 'name' | 'size') => void;
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  selectedDir: string | null;
  onDirChange: (dir: string | null) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

export const ExplorerFilters: React.FC<ExplorerFiltersProps> = ({
  sortOrder,
  onSortChange,
  viewMode,
  onViewModeChange,
  selectedDir,
  onDirChange,
  searchQuery,
  onSearchChange,
}) => {
  const [showDirTree, setShowDirTree] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  
  return (
    <div className="bg-dark-surface rounded-lg">
      {/* Always visible section */}
      <div className="p-4 space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            className="w-full pl-10 pr-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
            placeholder="Search images..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        
        {/* View Mode */}
        <div className="flex items-center justify-between">
          <div className="flex gap-1">
            <button
              className={`px-3 py-2 rounded ${
                viewMode === 'grid' ? 'bg-blue-600' : 'bg-gray-600 hover:bg-gray-700'
              }`}
              onClick={() => onViewModeChange('grid')}
            >
              Grid
            </button>
            <button
              className={`px-3 py-2 rounded ${
                viewMode === 'list' ? 'bg-blue-600' : 'bg-gray-600 hover:bg-gray-700'
              }`}
              onClick={() => onViewModeChange('list')}
            >
              List
            </button>
          </div>
          
          {/* Filters Toggle */}
          <button
            className="flex items-center gap-2 px-3 py-2 bg-gray-600 hover:bg-gray-700 rounded"
            onClick={() => setShowFilters(!showFilters)}
          >
            <SortAsc className="w-4 h-4" />
            Filters
            {showFilters ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>
      
      {/* Collapsible Filters Section */}
      {showFilters && (
        <div className="border-t border-gray-700 p-4 space-y-4">
          {/* Sort Order */}
          <div>
            <label className="block text-sm font-medium mb-2">Sort By</label>
            <select
              className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 focus:border-blue-500"
              value={sortOrder}
              onChange={(e) => onSortChange(e.target.value as any)}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Name</option>
              <option value="size">Size</option>
            </select>
          </div>
          
          {/* Directory Filter */}
          <div>
            <label className="block text-sm font-medium mb-2">Directory</label>
            <div className="relative">
              <button
                className="w-full px-3 py-2 bg-dark-bg rounded border border-gray-600 hover:border-gray-500 text-left flex justify-between items-center"
                onClick={() => setShowDirTree(!showDirTree)}
              >
                <span className="truncate">
                  {selectedDir || 'All Directories'}
                </span>
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${showDirTree ? 'rotate-180' : ''}`} />
              </button>
              
              {showDirTree && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-dark-bg border border-gray-600 rounded shadow-lg z-20 max-h-96 overflow-y-auto">
                  <div className="p-2">
                    <button
                      className="w-full px-3 py-2 text-left hover:bg-gray-700 rounded"
                      onClick={() => {
                        onDirChange(null);
                        setShowDirTree(false);
                      }}
                    >
                      All Directories
                    </button>
                  </div>
                  <div className="border-t border-gray-700">
                    <DirectoryTree
                      selectedDir={selectedDir}
                      onSelectDir={(dir) => {
                        onDirChange(dir);
                        setShowDirTree(false);
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};