import React, { useCallback, useRef, memo } from 'react';
import { FixedSizeGrid as Grid } from 'react-window';
import AutoSizer from 'react-virtualized-auto-sizer';
import { useInView } from 'react-intersection-observer';
import { Check } from 'lucide-react';
import type { ImageData } from '@/types';

interface VirtualImageGridProps {
  images: ImageData[];
  onImageClick?: (image: ImageData, event: React.MouseEvent) => void;
  onImageDoubleClick?: (image: ImageData) => void;
  selectedImages?: Set<string>;
  isSelectMode?: boolean;
  onToggleSelection?: (path: string) => void;
  gap?: number;
  renderActions?: (image: ImageData) => React.ReactNode;
  onImageAction?: (action: string, imagePath: string) => void;
  onLoadMore?: () => void;
  hasMore?: boolean;
  loading?: boolean;
}

export const VirtualImageGrid: React.FC<VirtualImageGridProps> = ({
  images,
  onImageClick,
  onImageDoubleClick,
  selectedImages = new Set(),
  isSelectMode = false,
  onToggleSelection,
  gap = 16,
  renderActions,
  onLoadMore,
  hasMore = false,
  loading = false,
}) => {
  const gridRef = useRef<Grid>(null);
  
  // Responsive column calculation
  const getColumnCount = (width: number) => {
    if (width < 640) return 2; // Mobile
    if (width < 768) return 3; // Small tablet
    if (width < 1024) return 4; // Tablet
    if (width < 1280) return 5; // Small desktop
    if (width < 1536) return 6; // Desktop
    return 8; // Large desktop
  };
  
  const Cell = useCallback(({ columnIndex, rowIndex, style }: any) => {
    const totalWidth = style.width * Math.floor((window.innerWidth - gap) / style.width);
    const columnCount = Math.floor((totalWidth - gap) / style.width);
    const index = rowIndex * columnCount + columnIndex;
    
    if (index >= images.length) return null;
    
    const image = images[index];
    const isSelected = selectedImages.has(image.path);
    
    return (
      <div
        style={{
          ...style,
          left: style.left + gap / 2,
          top: style.top + gap / 2,
          width: style.width - gap,
          height: style.height - gap,
        }}
      >
        <ImageCard
          image={image}
          isSelected={isSelected}
          isSelectMode={isSelectMode}
          onClick={(e) => onImageClick?.(image, e)}
          onDoubleClick={() => onImageDoubleClick?.(image)}
          onToggleSelection={() => onToggleSelection?.(image.path)}
          renderActions={renderActions}
        />
      </div>
    );
  }, [images, selectedImages, isSelectMode, onImageClick, onImageDoubleClick, onToggleSelection, gap, renderActions]);
  
  // Load more trigger
  const { ref: loadMoreRef, inView } = useInView({
    threshold: 0.1,
  });

  // Trigger load more when scrolled near bottom
  useEffect(() => {
    if (inView && hasMore && !loading && onLoadMore) {
      onLoadMore();
    }
  }, [inView, hasMore, loading, onLoadMore]);

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1">
        <AutoSizer>
          {({ height, width }) => {
            const columnCount = getColumnCount(width);
            const itemSize = Math.floor((width - gap) / columnCount);
            const rowCount = Math.ceil(images.length / columnCount);

            return (
              <Grid
                ref={gridRef}
                columnCount={columnCount}
                columnWidth={itemSize}
                height={height}
                rowCount={rowCount}
                rowHeight={itemSize}
                width={width}
              >
                {Cell}
              </Grid>
            );
          }}
        </AutoSizer>
      </div>

      {/* Load more trigger and loading indicator */}
      {hasMore && (
        <div ref={loadMoreRef} className="p-4 text-center">
          {loading ? (
            <div className="text-gray-400">Loading more images...</div>
          ) : (
            <div className="text-gray-500">Scroll for more</div>
          )}
        </div>
      )}
    </div>
  );
};

interface ImageCardProps {
  image: ImageData;
  isSelected: boolean;
  isSelectMode: boolean;
  onClick: (e: React.MouseEvent) => void;
  onDoubleClick: () => void;
  onToggleSelection: () => void;
  renderActions?: (image: ImageData) => React.ReactNode;
}

const ImageCard: React.FC<ImageCardProps> = memo(({
  image,
  isSelected,
  isSelectMode,
  onClick,
  onDoubleClick,
  onToggleSelection,
  renderActions,
}) => {
  const { ref, inView } = useInView({
    triggerOnce: true,
    rootMargin: '100px',
  });
  
  const handleClick = (e: React.MouseEvent) => {
    if (isSelectMode) {
      e.preventDefault();
      onToggleSelection();
    } else {
      onClick(e);
    }
  };
  
  return (
    <div
      ref={ref}
      className={`
        relative bg-dark-surface rounded-lg overflow-hidden cursor-pointer h-full group
        transition-all duration-200 hover:ring-2 hover:ring-gray-600
        ${isSelected ? 'ring-2 ring-green-500' : ''}
      `}
      onClick={handleClick}
      onDoubleClick={onDoubleClick}
    >
      {isSelectMode && isSelected && (
        <div className="absolute top-2 left-2 z-10 w-6 h-6 bg-green-500 bg-opacity-80 rounded-full flex items-center justify-center">
          <Check className="w-4 h-4 text-white" />
        </div>
      )}
      
      {inView ? (
        <img
          src={`/images/${encodeURIComponent(image.path)}`}
          alt={image.name}
          loading="lazy"
          className="w-full h-full object-cover"
          onError={(e) => {
            e.currentTarget.src = '/placeholder.jpg';
          }}
        />
      ) : (
        <div className="w-full h-full bg-gray-800 animate-pulse" />
      )}
      
      {/* Actions and info overlay */}
      {renderActions && renderActions(image)}
      
      {/* Selected overlay */}
      {isSelected && (
        <div className="absolute inset-0 bg-green-500 bg-opacity-20 pointer-events-none" />
      )}
    </div>
  );
});

ImageCard.displayName = 'ImageCard';