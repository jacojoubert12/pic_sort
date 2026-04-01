import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useStore } from '@/store/useStore';
import { imageApi } from '@/services/api';
import { useHotkeys } from 'react-hotkeys-hook';

export const CompareTab: React.FC = () => {
  const { comparisonPair, setComparisonPair, addToQueue, setReferenceImage } = useStore();
  const [loading, setLoading] = useState(false);
  const [imageData, setImageData] = useState<Record<string, any>>({});
  const nextPairRef = useRef<{ images: string[], imageData: Record<string, any> } | null>(null);
  
  // Load new pair on mount or when needed
  useEffect(() => {
    if (!comparisonPair) {
      loadNewPair();
    }
  }, []);
  
  // Preload next pair
  const preloadNextPair = async () => {
    try {
      const data = await imageApi.getComparisonImages();
      nextPairRef.current = data;
    } catch (error) {
      console.error('Failed to preload next pair:', error);
    }
  };

  const loadNewPair = async () => {
    // Use preloaded pair if available
    if (nextPairRef.current && nextPairRef.current.images.length >= 2) {
      setComparisonPair({
        imageA: nextPairRef.current.images[0],
        imageB: nextPairRef.current.images[1],
      });
      setImageData(nextPairRef.current.imageData);
      nextPairRef.current = null;
      // Preload next pair immediately
      preloadNextPair();
    } else {
      setLoading(true);
      try {
        const data = await imageApi.getComparisonImages();
        if (data.images.length >= 2) {
          setComparisonPair({
            imageA: data.images[0],
            imageB: data.images[1],
          });
          setImageData(data.imageData);
          // Preload next pair
          preloadNextPair();
        } else {
          console.error('Not enough images for comparison');
        }
      } catch (error) {
        console.error('Failed to load images:', error);
      } finally {
        setLoading(false);
      }
    }
  };
  
  const selectImage = async (selected: string) => {
    if (!comparisonPair) return;
    
    try {
      // The server increments score for selected image
      await imageApi.selectImage(selected);
      
      // Load next pair
      await loadNewPair();
    } catch (error: any) {
      console.error('Failed to select image:', error);
      alert(`Failed to select image: ${error.message || error}`);
    }
  };
  
  const skipBoth = async () => {
    if (!comparisonPair) return;
    
    try {
      await imageApi.skipImages([comparisonPair.imageA, comparisonPair.imageB]);
      await loadNewPair();
    } catch (error) {
      console.error('Failed to skip images:', error);
    }
  };
  
  const chooseBoth = async () => {
    if (!comparisonPair) return;

    try {
      // Select both images without loading new pairs
      await imageApi.selectImage(comparisonPair.imageA);
      await imageApi.selectImage(comparisonPair.imageB);
      // Load new pair only once
      await loadNewPair();
    } catch (error) {
      console.error('Failed to choose both:', error);
    }
  };
  
  const markAs = async (imagePath: string, status: string) => {
    try {
      await imageApi.markStatus(imagePath, status);
      
      if (status === 'wow') {
        // Just mark as wow, server handles score increase
        // Don't reload images
      } else if (comparisonPair) {
        // For other statuses, just reload that specific image
        await imageApi.getImageData(imagePath);
        const newImageData = { ...imageData, [imagePath]: await imageApi.getImageData(imagePath) };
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
  // Arrow key voting - vote both images
  useHotkeys('up', async () => {
    if (comparisonPair) {
      await imageApi.adjustScore(comparisonPair.imageA, 1);
      await imageApi.adjustScore(comparisonPair.imageB, 1);
    }
  });
  useHotkeys('down', async () => {
    if (comparisonPair) {
      await imageApi.adjustScore(comparisonPair.imageA, -1);
      await imageApi.adjustScore(comparisonPair.imageB, -1);
    }
  });
  useHotkeys('left', async () => {
    if (comparisonPair) {
      await imageApi.adjustScore(comparisonPair.imageA, 1);
    }
  });
  useHotkeys('right', async () => {
    if (comparisonPair) {
      await imageApi.adjustScore(comparisonPair.imageB, 1);
    }
  });
  
  // Define vote callbacks outside of conditional rendering
  const handleVoteA = useCallback(async (adjustment: number) => {
    if (comparisonPair) {
      await imageApi.adjustScore(comparisonPair.imageA, adjustment);
    }
  }, [comparisonPair?.imageA]);
  
  const handleVoteB = useCallback(async (adjustment: number) => {
    if (comparisonPair) {
      await imageApi.adjustScore(comparisonPair.imageB, adjustment);
    }
  }, [comparisonPair?.imageB]);
  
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
          onVote={handleVoteA}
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
          onVote={handleVoteB}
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
  onVote: (adjustment: number) => void;
}

const ComparisonImage = React.memo<ComparisonImageProps>(({
  imagePath,
  label,
  score,
  status,
  onSelect,
  onMark,
  onAddToQueue,
  onSetReference,
  onVote,
}) => {
  const [showMarkMenu, setShowMarkMenu] = useState(false);
  const [localScore, setLocalScore] = useState(score || 0);
  const voteIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  
  useEffect(() => {
    setLocalScore(score || 0);
  }, [score]);
  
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
        
        
        {/* Score/Status Overlay */}
        {(score !== undefined || status) && (
          <div className="absolute top-4 right-4 bg-black bg-opacity-70 text-white px-3 py-1 rounded">
            {score !== undefined && <div>Score: {score}</div>}
            {status && <div className="capitalize">{status}</div>}
          </div>
        )}
        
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
            onClick={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              // Reload just this image
              const { imageApi } = await import('@/services/api');
              await imageApi.getImageData(imagePath);
              const comparisonPair = useStore.getState().comparisonPair;
              if (comparisonPair) {
                // Force re-render by updating the comparison pair
                const newPair = { ...comparisonPair };
                useStore.setState({ comparisonPair: newPair });
              }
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
          
          {/* Queue and Reference buttons */}
          <a
            href="#"
            className="text-blue-400 underline hover:text-blue-300"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onAddToQueue();
            }}
          >
            Queue
          </a>
          <a
            href="#"
            className="text-purple-400 underline hover:text-purple-300"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onSetReference();
            }}
          >
            Ref
          </a>
          
          {/* Vote Buttons */}
          <div className="flex items-center gap-1 ml-2">
            <button
              className="text-red-400 hover:text-red-300 px-1"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                // Vote immediately
                onVote(-1);
                setLocalScore(prev => prev - 1);
                // Start continuous voting after a short delay
                let count = 0;
                const startInterval = () => {
                  voteIntervalRef.current = setInterval(() => {
                    onVote(-1);
                    setLocalScore(prev => prev - 1);
                    count++;
                    // Speed up after holding for a bit
                    if (count === 10 && voteIntervalRef.current) {
                      clearInterval(voteIntervalRef.current);
                      voteIntervalRef.current = setInterval(() => {
                        onVote(-1);
                        setLocalScore(prev => prev - 1);
                      }, 50);
                    }
                  }, 200);
                };
                // Start voting after a short delay
                setTimeout(startInterval, 300);
              }}
              onMouseUp={() => {
                if (voteIntervalRef.current) {
                  clearInterval(voteIntervalRef.current);
                  voteIntervalRef.current = null;
                }
              }}
              onMouseLeave={() => {
                if (voteIntervalRef.current) {
                  clearInterval(voteIntervalRef.current);
                  voteIntervalRef.current = null;
                }
              }}
              title="Vote down (hold to repeat)"
            >
              ▼
            </button>
            <span className="text-xs min-w-[30px] text-center">{localScore}</span>
            <button
              className="text-green-400 hover:text-green-300 px-1"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                // Vote immediately
                onVote(1);
                setLocalScore(prev => prev + 1);
                // Start continuous voting after a short delay
                let count = 0;
                const startInterval = () => {
                  voteIntervalRef.current = setInterval(() => {
                    onVote(1);
                    setLocalScore(prev => prev + 1);
                    count++;
                    // Speed up after holding for a bit
                    if (count === 10 && voteIntervalRef.current) {
                      clearInterval(voteIntervalRef.current);
                      voteIntervalRef.current = setInterval(() => {
                        onVote(1);
                        setLocalScore(prev => prev + 1);
                      }, 50);
                    }
                  }, 200);
                };
                // Start voting after a short delay
                setTimeout(startInterval, 300);
              }}
              onMouseUp={() => {
                if (voteIntervalRef.current) {
                  clearInterval(voteIntervalRef.current);
                  voteIntervalRef.current = null;
                }
              }}
              onMouseLeave={() => {
                if (voteIntervalRef.current) {
                  clearInterval(voteIntervalRef.current);
                  voteIntervalRef.current = null;
                }
              }}
              title="Vote up (hold to repeat)"
            >
              ▲
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});