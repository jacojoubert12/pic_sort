import React, { useState, useEffect } from 'react';
import { useStore } from '@/store/useStore';
import { imageApi } from '@/services/api';
import { useHotkeys } from 'react-hotkeys-hook';

export const CompareTab: React.FC = () => {
  const { comparisonPair, setComparisonPair, addToQueue, setReferenceImage } = useStore();
  const [loading, setLoading] = useState(false);
  const [imageData, setImageData] = useState<Record<string, any>>({});
  
  // Load new pair on mount or when needed
  useEffect(() => {
    if (!comparisonPair) {
      loadNewPair();
    }
  }, []);
  
  const loadNewPair = async () => {
    setLoading(true);
    try {
      const data = await imageApi.getComparisonImages();
      if (data.images.length >= 2) {
        setComparisonPair({
          imageA: data.images[0],
          imageB: data.images[1],
        });
        setImageData(data.imageData);
      } else {
        console.error('Not enough images for comparison');
      }
    } catch (error) {
      console.error('Failed to load images:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const selectImage = async (selected: string) => {
    if (!comparisonPair) return;
    
    try {
      // The server already increments score for selected image
      await imageApi.selectImage(selected);
      
      // Adjust scores: +5 for winner, -2 for loser
      const loser = selected === comparisonPair.imageA ? comparisonPair.imageB : comparisonPair.imageA;
      await imageApi.adjustScore(selected, 5);
      await imageApi.adjustScore(loser, -2);
      
      loadNewPair(); // Load next pair
    } catch (error) {
      console.error('Failed to select image:', error);
    }
  };
  
  const skipBoth = async () => {
    if (!comparisonPair) return;
    
    try {
      await imageApi.skipImages([comparisonPair.imageA, comparisonPair.imageB]);
      loadNewPair();
    } catch (error) {
      console.error('Failed to skip images:', error);
    }
  };
  
  const chooseBoth = async () => {
    if (!comparisonPair) return;
    
    try {
      await selectImage(comparisonPair.imageA);
      await selectImage(comparisonPair.imageB);
      loadNewPair();
    } catch (error) {
      console.error('Failed to choose both:', error);
    }
  };
  
  const markAs = async (imagePath: string, status: string) => {
    try {
      await imageApi.markStatus(imagePath, status);
      
      if (status === 'wow') {
        // Only "wow" loads next pair
        await loadNewPair();
      } else if (comparisonPair) {
        // For other statuses, just update the marked image in the pair
        const updatedData = await imageApi.getImageData(imagePath);
        const newImageData = { ...imageData, [imagePath]: updatedData };
        setImageData(newImageData);
        
        // If marked as "bad", replace just that image
        if (status === 'bad') {
          const newImages = await imageApi.getComparisonImages();
          if (newImages.images.length > 0) {
            const replacement = newImages.images[0];
            if (imagePath === comparisonPair.imageA) {
              setComparisonPair({ ...comparisonPair, imageA: replacement });
            } else {
              setComparisonPair({ ...comparisonPair, imageB: replacement });
            }
          }
        }
      }
    } catch (error) {
      console.error('Failed to mark image:', error);
    }
  };
  
  // Keyboard shortcuts
  useHotkeys('a', () => comparisonPair && selectImage(comparisonPair.imageA));
  useHotkeys('b', () => comparisonPair && selectImage(comparisonPair.imageB));
  useHotkeys('s', skipBoth);
  useHotkeys('d', chooseBoth);
  useHotkeys('r', loadNewPair);
  
  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-120px)]">
        <div className="text-2xl">Loading images...</div>
      </div>
    );
  }
  
  if (!comparisonPair) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-120px)]">
        <div className="text-center">
          <p className="text-xl mb-4">No images available for comparison</p>
          <button
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded"
            onClick={loadNewPair}
          >
            Load Images
          </button>
        </div>
      </div>
    );
  }
  
  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      {/* Stats Bar */}
      <div className="bg-dark-surface p-4 rounded-lg mb-4 flex justify-between items-center">
        <span>Images remaining: {imageData.total || '?'}</span>
        <div className="flex gap-2">
          <button
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 rounded"
            onClick={skipBoth}
          >
            Skip Both (S)
          </button>
          <button
            className="px-4 py-2 bg-green-600 hover:bg-green-700 rounded"
            onClick={chooseBoth}
          >
            Choose Both (D)
          </button>
          <button
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded"
            onClick={loadNewPair}
          >
            Refresh (R)
          </button>
        </div>
      </div>
      
      {/* Images */}
      <div className="flex-1 grid grid-cols-2 gap-4">
        <ComparisonImage
          imagePath={comparisonPair.imageA}
          label="A"
          score={imageData[comparisonPair.imageA]?.score}
          status={imageData[comparisonPair.imageA]?.status}
          onSelect={() => selectImage(comparisonPair.imageA)}
          onMark={(status) => markAs(comparisonPair.imageA, status)}
          onAddToQueue={() => addToQueue(comparisonPair.imageA)}
          onSetReference={() => setReferenceImage(comparisonPair.imageA)}
        />
        <ComparisonImage
          imagePath={comparisonPair.imageB}
          label="B"
          score={imageData[comparisonPair.imageB]?.score}
          status={imageData[comparisonPair.imageB]?.status}
          onSelect={() => selectImage(comparisonPair.imageB)}
          onMark={(status) => markAs(comparisonPair.imageB, status)}
          onAddToQueue={() => addToQueue(comparisonPair.imageB)}
          onSetReference={() => setReferenceImage(comparisonPair.imageB)}
        />
      </div>
      
      {/* Keyboard Shortcuts Help */}
      <div className="mt-4 text-center text-sm text-gray-500">
        Press A or B to select • S to skip both • D to choose both • R to refresh
      </div>
    </div>
  );
};

interface ComparisonImageProps {
  imagePath: string;
  label: string;
  score?: number;
  status?: string;
  onSelect: () => void;
  onMark: (status: string) => void;
  onAddToQueue: () => void;
  onSetReference: () => void;
}

const ComparisonImage: React.FC<ComparisonImageProps> = ({
  imagePath,
  label,
  score,
  status,
  onSelect,
  onMark,
  onAddToQueue,
  onSetReference,
}) => {
  const [showMarkMenu, setShowMarkMenu] = useState(false);
  
  const markOptions = [
    { value: 'wow', label: 'Wow', color: 'text-yellow-400' },
    { value: 'face-fix', label: 'Face Fix', color: 'text-orange-400' },
    { value: 'deformed', label: 'Deformed', color: 'text-red-400' },
    { value: 'artifact', label: 'Has Artifacts', color: 'text-red-500' },
    { value: 'almost', label: 'Almost Perfect', color: 'text-blue-400' },
    { value: 'bad', label: 'Bad Image', color: 'text-gray-400' },
  ];
  
  return (
    <div className="bg-dark-surface rounded-lg overflow-hidden flex flex-col h-full">
      {/* Image */}
      <div className="flex-1 relative group cursor-pointer" onClick={onSelect}>
        <img
          src={`/images/${encodeURIComponent(imagePath)}`}
          alt={`Image ${label}`}
          className="w-full h-full object-contain hover:opacity-90 transition-opacity"
        />
        
        {/* Label Overlay */}
        <div className="absolute top-4 left-4 bg-black bg-opacity-70 text-white text-2xl font-bold px-3 py-1 rounded">
          {label}
        </div>
        
        {/* Score/Status Overlay */}
        {(score !== undefined || status) && (
          <div className="absolute top-4 right-4 bg-black bg-opacity-70 text-white px-3 py-1 rounded">
            {score !== undefined && <div>Score: {score}</div>}
            {status && <div className="capitalize">{status}</div>}
          </div>
        )}
        
        {/* Click to Select Overlay */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black bg-opacity-50">
          <div className="text-white text-xl">Click to Select</div>
        </div>
      </div>
      
      {/* Actions */}
      <div className="p-2 flex justify-center">
        {/* Action Links */}
        <div className="flex gap-2 text-xs">
          <a
            href="#"
            className="text-green-400 underline hover:text-green-300"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onMark('wow');
            }}
          >
            Wow
          </a>
          <a
            href="#"
            className="text-gray-400 underline hover:text-gray-300"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // Reload just this image - not implemented yet
              console.log('Reload image:', imagePath);
            }}
          >
            ↻
          </a>
          <div className="relative">
            <a
              href="#"
              className="text-gray-400 underline hover:text-gray-300"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setShowMarkMenu(!showMarkMenu);
              }}
            >
              Mark ▼
            </a>
            {showMarkMenu && (
              <div className="absolute bottom-full right-0 mb-1 bg-dark-bg border border-gray-600 rounded shadow-lg z-10">
                {markOptions.slice(1).map(option => (
                  <button
                    key={option.value}
                    className={`block w-full text-left px-4 py-2 hover:bg-gray-700 text-sm ${option.color}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMark(option.value);
                      setShowMarkMenu(false);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};