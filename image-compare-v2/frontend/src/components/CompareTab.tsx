import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '@/store';
import { imageApi } from '@/services/api';

export const CompareTab: React.FC = () => {
  const { comparisonPair, setComparisonPair, addToQueue, setReferenceImage } = useStore();
  const [loading, setLoading] = useState(false);
  const [imageData, setImageData] = useState<Record<string, any>>({});
  const voteIntervals = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map());
  const voteTimeouts = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // Load new pair on mount or when needed
  useEffect(() => {
    if (!comparisonPair) {
      loadNewPair();
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle when not in input fields
      if ((e.target as HTMLElement).tagName === 'INPUT' ||
          (e.target as HTMLElement).tagName === 'TEXTAREA') {
        return;
      }

      if (!comparisonPair) return;

      switch (e.key.toLowerCase()) {
        case 'a':
          selectImage(comparisonPair.imageA);
          break;
        case 'b':
          selectImage(comparisonPair.imageB);
          break;
        case 's':
          skipBoth();
          break;
        case 'd':
          chooseBoth();
          break;
        case 'r':
          loadNewPair();
          break;
        case 'arrowup':
          e.preventDefault();
          adjustBothScores(1);
          break;
        case 'arrowdown':
          e.preventDefault();
          adjustBothScores(-1);
          break;
        case 'arrowleft':
          e.preventDefault();
          adjustScore(comparisonPair.imageA, 1);
          break;
        case 'arrowright':
          e.preventDefault();
          adjustScore(comparisonPair.imageB, 1);
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [comparisonPair]);

  const loadNewPair = async () => {
    setLoading(true);
    try {
      const data = await imageApi.getComparisonImages();
      if (data.images.length >= 2) {
        setComparisonPair({
          imageA: data.images[0],
          imageB: data.images[1],
        });
        setImageData(data.imageData || {});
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
      await imageApi.selectImage(selected);
      await loadNewPair();
    } catch (error) {
      console.error('Failed to select image:', error);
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
      // Select both images without loading new pairs in between
      await imageApi.selectImage(comparisonPair.imageA);
      await imageApi.selectImage(comparisonPair.imageB);
      // Load new pair only once
      await loadNewPair();
    } catch (error) {
      console.error('Failed to choose both:', error);
    }
  };

  const adjustScore = async (imagePath: string, adjustment: number) => {
    try {
      console.log(`[COMPARE] Calling adjustScore for: ${imagePath}, adjustment: ${adjustment}`);
      const newScore = await imageApi.adjustScore(imagePath, adjustment);
      console.log(`[COMPARE] Score adjustment successful. New score: ${newScore}`);
      // Update local state with the actual new score from server
      setImageData(prev => ({
        ...prev,
        [imagePath]: {
          ...prev[imagePath],
          score: newScore
        }
      }));
    } catch (error) {
      console.error('[COMPARE] Failed to adjust score:', error);
      console.error('[COMPARE] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        path: imagePath,
        adjustment
      });
    }
  };

  const adjustBothScores = (adjustment: number) => {
    if (comparisonPair) {
      adjustScore(comparisonPair.imageA, adjustment);
      adjustScore(comparisonPair.imageB, adjustment);
    }
  };

  const markStatus = async (imagePath: string, status: string) => {
    try {
      await imageApi.markStatus(imagePath, status);
      // Update local state
      setImageData(prev => ({
        ...prev,
        [imagePath]: {
          ...prev[imagePath],
          status
        }
      }));

      if (status === 'wow') {
        // For wow, just update the score and don't reload
        await imageApi.adjustScore(imagePath, 10);
        setImageData(prev => ({
          ...prev,
          [imagePath]: {
            ...prev[imagePath],
            score: (prev[imagePath]?.score || 0) + 10
          }
        }));
      } else if (status === 'bad') {
        // For bad, replace just this one image
        const newImages = await imageApi.getComparisonImages();
        if (newImages.images.length > 0) {
          const replacement = newImages.images[0];
          if (imagePath === comparisonPair?.imageA && comparisonPair) {
            setComparisonPair({ ...comparisonPair, imageA: replacement });
          } else if (comparisonPair) {
            setComparisonPair({ ...comparisonPair, imageB: replacement });
          }
          // Update image data with the new image
          setImageData(prev => ({ ...prev, [replacement]: newImages.imageData?.[replacement] || {} }));
        }
      } else if (status === 'trash') {
        // For trash, replace just this one image
        const newImages = await imageApi.getComparisonImages();
        if (newImages.images.length > 0) {
          const replacement = newImages.images[0];
          if (imagePath === comparisonPair?.imageA && comparisonPair) {
            setComparisonPair({ ...comparisonPair, imageA: replacement });
          } else if (comparisonPair) {
            setComparisonPair({ ...comparisonPair, imageB: replacement });
          }
          // Update image data with the new image
          setImageData(prev => ({ ...prev, [replacement]: newImages.imageData?.[replacement] || {} }));
        }
      }
    } catch (error) {
      console.error('Failed to mark image:', error);
    }
  };

  // Hold to vote handlers
  const startVoting = (imagePath: string, adjustment: number) => {
    // Clear any existing timers for this image
    const existingTimeout = voteTimeouts.current.get(imagePath);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }
    const existingInterval = voteIntervals.current.get(imagePath);
    if (existingInterval) {
      clearInterval(existingInterval);
    }

    // Vote immediately on button down
    adjustScore(imagePath, adjustment);

    // Start interval voting after delay
    const timeoutId = setTimeout(() => {
      const intervalId = setInterval(() => {
        adjustScore(imagePath, adjustment);
      }, 100); // Vote every 100ms while held

      voteIntervals.current.set(imagePath, intervalId);
    }, 300); // Start after 300ms

    // Store timeout for cleanup
    voteTimeouts.current.set(imagePath, timeoutId);
  };

  const stopVoting = (imagePath: string) => {
    // Clear timeout
    const timeout = voteTimeouts.current.get(imagePath);
    if (timeout) {
      clearTimeout(timeout);
      voteTimeouts.current.delete(imagePath);
    }

    // Clear interval
    const interval = voteIntervals.current.get(imagePath);
    if (interval) {
      clearInterval(interval);
      voteIntervals.current.delete(imagePath);
    }
  };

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
      {/* Images */}
      <div className="flex-1 flex flex-col lg:flex-row gap-2 overflow-hidden">
        {[comparisonPair.imageA, comparisonPair.imageB].map((imagePath, index) => {
          const label = index === 0 ? 'A' : 'B';
          const imageScore = imageData[imagePath]?.score || 0;
          const imageStatus = imageData[imagePath]?.status;

          return (
            <div
              key={imagePath}
              className="flex-1 bg-dark-surface rounded-lg overflow-hidden flex flex-col min-h-0"
            >
              {/* Image */}
              <div
                className="flex-1 relative group cursor-pointer min-h-0 overflow-hidden"
                onClick={() => selectImage(imagePath)}
              >
                <img
                  src={`/images/${encodeURIComponent(imagePath)}`}
                  alt={`Image ${label}`}
                  className="w-full h-full object-contain hover:opacity-90 transition-opacity"
                />

                {/* Score/Status Overlay */}
                <div className="absolute top-4 right-4 bg-black bg-opacity-70 text-white px-3 py-1 rounded">
                  <div>Score: {imageScore}</div>
                  {imageStatus && <div className="capitalize">{imageStatus}</div>}
                </div>

              </div>

              {/* Actions */}
              <div className="p-2 lg:p-3 space-y-2">
                {/* Status and action buttons - more compact */}
                <div className="flex flex-wrap gap-1 text-xs lg:justify-between">
                  <div className="flex gap-1">
                    <button
                      className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded"
                      onClick={(e) => {
                        e.stopPropagation();
                        addToQueue(imagePath);
                      }}
                    >
                      Queue
                    </button>
                    <button
                      className="px-2 py-1 bg-purple-600 hover:bg-purple-700 rounded"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReferenceImage(imagePath);
                      }}
                    >
                      Ref
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    <button
                      className="px-2 py-1 bg-yellow-600 hover:bg-yellow-700 rounded text-xs"
                      onClick={() => markStatus(imagePath, 'wow')}
                    >
                      Wow
                    </button>
                    <button
                      className="px-2 py-1 bg-orange-600 hover:bg-orange-700 rounded text-xs"
                      onClick={() => markStatus(imagePath, 'face-fix')}
                    >
                      Fix
                    </button>
                    <button
                      className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
                      onClick={() => markStatus(imagePath, 'almost')}
                    >
                      Almost
                    </button>
                    <button
                      className="px-2 py-1 bg-red-500 hover:bg-red-600 rounded text-xs"
                      onClick={() => markStatus(imagePath, 'deformed')}
                    >
                      Deformed
                    </button>
                    <button
                      className="px-2 py-1 bg-pink-600 hover:bg-pink-700 rounded text-xs"
                      onClick={() => markStatus(imagePath, 'artifact')}
                    >
                      Artifacts
                    </button>
                    <button
                      className="px-2 py-1 bg-red-600 hover:bg-red-700 rounded text-xs"
                      onClick={() => markStatus(imagePath, 'bad')}
                    >
                      Bad
                    </button>
                    <button
                      className="px-2 py-1 bg-gray-800 hover:bg-gray-900 rounded border border-gray-600 text-xs"
                      onClick={() => markStatus(imagePath, 'trash')}
                    >
                      🗑️
                    </button>
                  </div>
                </div>

                {/* Vote buttons - more compact */}
                <div className="flex items-center justify-center gap-1">
                  <button
                    className="px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-xs"
                    onMouseDown={() => startVoting(imagePath, -1)}
                    onMouseUp={() => stopVoting(imagePath)}
                    onMouseLeave={() => stopVoting(imagePath)}
                  >
                    ▼
                  </button>
                  <span className="min-w-[50px] text-center font-bold text-base">{imageScore}</span>
                  <button
                    className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-xs"
                    onMouseDown={() => startVoting(imagePath, 1)}
                    onMouseUp={() => stopVoting(imagePath)}
                    onMouseLeave={() => stopVoting(imagePath)}
                  >
                    ▲
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Action Bar */}
      <div className="bg-dark-surface p-2 rounded-lg mt-1 flex-shrink-0">
        <div className="flex justify-center gap-2">
          <button
            className="px-3 py-1 bg-gray-600 hover:bg-gray-700 rounded text-xs"
            onClick={skipBoth}
          >
            Skip Both (S)
          </button>
          <button
            className="px-3 py-1 bg-green-600 hover:bg-green-700 rounded text-xs"
            onClick={chooseBoth}
          >
            Choose Both (D)
          </button>
          <button
            className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
            onClick={loadNewPair}
          >
            Refresh (R)
          </button>
        </div>
      </div>
    </div>
  );
};