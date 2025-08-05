import React from 'react';

interface BulkActionsProps {
  selectedCount: number;
  onAddToQueue: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onMarkStatus?: (status: string) => void;
  onAdjustScore?: (adjustment: number) => void;
  totalCount: number;
}

export const BulkActions: React.FC<BulkActionsProps> = ({
  selectedCount,
  onAddToQueue,
  onSelectAll,
  onDeselectAll,
  onMarkStatus,
  onAdjustScore,
  totalCount,
}) => {
  return (
    <div className="bg-dark-surface p-3 rounded-lg">
      <div className="flex flex-wrap items-center gap-3">
        {/* Selection controls */}
        <button
          className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-sm"
          onClick={onSelectAll}
          disabled={selectedCount === totalCount}
        >
          Select All
        </button>
        <button
          className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-sm"
          onClick={onDeselectAll}
          disabled={selectedCount === 0}
        >
          Deselect All
        </button>
        
        <span className="text-sm text-gray-400">
          {selectedCount} selected
        </span>
        
        {/* Bulk actions - only show when items selected */}
        {selectedCount > 0 && (
          <>
            <div className="h-4 w-px bg-gray-600" />
            
            {/* Mark status actions */}
            {onMarkStatus && (
              <>
                <button
                  className="px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-sm"
                  onClick={() => onMarkStatus('bad')}
                >
                  Mark Bad
                </button>
                <button
                  className="px-3 py-1 bg-orange-600 hover:bg-orange-700 rounded text-sm"
                  onClick={() => onMarkStatus('face-fix')}
                >
                  Face Fix
                </button>
                <button
                  className="px-3 py-1 bg-yellow-600 hover:bg-yellow-700 rounded text-sm"
                  onClick={() => onMarkStatus('deformed')}
                >
                  Deformed
                </button>
                <button
                  className="px-3 py-1 bg-purple-600 hover:bg-purple-700 rounded text-sm"
                  onClick={() => onMarkStatus('artifact')}
                >
                  Artifacts
                </button>
                <button
                  className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-sm"
                  onClick={() => onMarkStatus('almost')}
                >
                  Almost Perfect
                </button>
              </>
            )}
            
            {/* Score adjustment actions */}
            {onAdjustScore && (
              <>
                <div className="h-4 w-px bg-gray-600" />
                <button
                  className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-sm"
                  onClick={() => onAdjustScore(1)}
                >
                  Score +1
                </button>
                <button
                  className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-sm"
                  onClick={() => onAdjustScore(5)}
                >
                  Score +5
                </button>
                <button
                  className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-sm"
                  onClick={() => onAdjustScore(-1)}
                >
                  Score -1
                </button>
                <button
                  className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-sm"
                  onClick={() => onAdjustScore(100)}
                >
                  Wow (+100)
                </button>
              </>
            )}
            
            <div className="h-4 w-px bg-gray-600" />
            
            {/* Queue action */}
            <button
              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-sm"
              onClick={onAddToQueue}
            >
              Add to Queue
            </button>
          </>
        )}
      </div>
    </div>
  );
};