import React, { useState, useEffect, useRef } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { imageApi, generationApi } from '@/services/api';
import { useStore } from '@/store/useStore';
import { Maximize2, X, FileImage, Pin } from 'lucide-react';
import type { ImageData } from '@/types';

interface LightboxProps {
  images: ImageData[];
  initialIndex: number;
  onClose: () => void;
}

export const Lightbox: React.FC<LightboxProps> = ({ images, initialIndex, onClose }) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [metadata, setMetadata] = useState<any>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentScore, setCurrentScore] = useState(0);
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastTapRef = useRef<number>(0);
  const dragStartRef = useRef({ x: 0, y: 0, imgX: 0, imgY: 0 });
  const touchStartRef = useRef({ x: 0, y: 0, time: 0 });
  const voteIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voteTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swipeThreshold = 50; // minimum distance for swipe
  const swipeTimeout = 300; // max time for swipe gesture
  
  const { addToQueue, setReferenceImage } = useStore();
  
  const currentImage = images[currentIndex];
  
  // Load metadata and score
  useEffect(() => {
    if (currentImage) {
      generationApi.getImageMetadata(currentImage.path)
        .then(setMetadata)
        .catch(console.error);
      
      // Track lightbox view interaction
      imageApi.trackInteraction(currentImage.path, 'viewsInLightbox')
        .catch(console.error);
        
      // Set current score
      setCurrentScore(currentImage.score || 0);
    }
  }, [currentImage]);
  
  // Navigation
  const navigate = (delta: number) => {
    const newIndex = currentIndex + delta;
    if (newIndex >= 0 && newIndex < images.length) {
      setCurrentIndex(newIndex);
      resetZoom();
    }
  };
  
  const resetZoom = () => {
    setZoom(1);
    setPosition({ x: 0, y: 0 });
  };
  
  // Vote handlers
  const handleVote = async (adjustment: number) => {
    if (!currentImage) return;
    
    try {
      await imageApi.adjustScore(currentImage.path, adjustment);
      setCurrentScore(prev => prev + adjustment);
      // Update the image data in the parent component's state would be ideal here
    } catch (error) {
      console.error('Failed to adjust score:', error);
    }
  };
  
  // Cleanup vote intervals on unmount or image change
  useEffect(() => {
    return () => {
      if (voteIntervalRef.current) {
        clearInterval(voteIntervalRef.current);
        voteIntervalRef.current = null;
      }
      if (voteTimeoutRef.current) {
        clearTimeout(voteTimeoutRef.current);
        voteTimeoutRef.current = null;
      }
    };
  }, [currentImage]);
  
  // Touch/Mouse handlers
  const handleDoubleTap = (e: React.MouseEvent | React.TouchEvent) => {
    const now = Date.now();
    const timeSince = now - lastTapRef.current;
    
    if (timeSince < 300 && timeSince > 0) {
      // Double tap detected - toggle zoom
      e.preventDefault();
      if (zoom === 1) {
        setZoom(2); // Zoom in to 2x
      } else {
        resetZoom(); // Reset to 1x
      }
    }
    
    lastTapRef.current = now;
  };
  
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    const newZoom = Math.max(1, Math.min(5, zoom * delta));
    
    if (newZoom === 1) {
      resetZoom();
    } else {
      setZoom(newZoom);
    }
  };
  
  const handleDragStart = (e: React.MouseEvent | React.TouchEvent) => {
    const clientX = 'clientX' in e ? e.clientX : e.touches[0].clientX;
    const clientY = 'clientY' in e ? e.clientY : e.touches[0].clientY;
    
    if (zoom > 1) {
      setIsDragging(true);
      dragStartRef.current = {
        x: clientX,
        y: clientY,
        imgX: position.x,
        imgY: position.y,
      };
    }
    
    // Track touch start for swipe detection
    if ('touches' in e) {
      touchStartRef.current = {
        x: clientX,
        y: clientY,
        time: Date.now(),
      };
    }
  };
  
  const handleDragMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDragging || zoom <= 1) return;
    
    const clientX = 'clientX' in e ? e.clientX : e.touches[0].clientX;
    const clientY = 'clientY' in e ? e.clientY : e.touches[0].clientY;
    
    const deltaX = clientX - dragStartRef.current.x;
    const deltaY = clientY - dragStartRef.current.y;
    
    setPosition({
      x: dragStartRef.current.imgX + deltaX,
      y: dragStartRef.current.imgY + deltaY,
    });
  };
  
  const handleDragEnd = (e?: React.MouseEvent | React.TouchEvent) => {
    setIsDragging(false);
    
    // Check for swipe gesture on touch devices
    if (e && 'changedTouches' in e && zoom === 1) {
      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - touchStartRef.current.x;
      const deltaTime = Date.now() - touchStartRef.current.time;
      
      // Swipe detected if moved > 50px in < 300ms
      if (Math.abs(deltaX) > swipeThreshold && deltaTime < swipeTimeout) {
        if (deltaX > 0) {
          navigate(-1); // Swipe right = previous image
        } else {
          navigate(1); // Swipe left = next image
        }
      }
    }
  };
  
  // Pinch zoom for touch devices
  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      
      const distance = Math.hypot(
        touch2.clientX - touch1.clientX,
        touch2.clientY - touch1.clientY
      );
      
      // Compare with previous distance to determine zoom direction
      // This is simplified - a production app would track the initial distance
      const newZoom = Math.max(1, Math.min(5, zoom * (distance / 200)));
      setZoom(newZoom);
    } else if (e.touches.length === 1 && isDragging) {
      handleDragMove(e);
    }
  };
  
  // Keyboard shortcuts
  useHotkeys('escape', onClose);
  useHotkeys('left', () => navigate(-1));
  useHotkeys('right', () => navigate(1));
  useHotkeys('q', () => currentImage && addToQueue(currentImage.path));
  useHotkeys('f', () => currentImage && setReferenceImage(currentImage.path));
  
  // Fullscreen functionality
  const toggleFullscreen = () => {
    if (!isFullscreen) {
      if (containerRef.current?.requestFullscreen) {
        containerRef.current.requestFullscreen();
      } else if ((containerRef.current as any)?.webkitRequestFullscreen) {
        (containerRef.current as any).webkitRequestFullscreen();
      }
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if ((document as any).webkitExitFullscreen) {
        (document as any).webkitExitFullscreen();
      }
      setIsFullscreen(false);
    }
  };
  
  // Listen for fullscreen changes
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);
  
  return (
    <div
      ref={containerRef}
      className="fixed inset-0 bg-black z-50 flex flex-col"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {/* Header - only show if not fullscreen */}
      {!isFullscreen && (
        <div className="absolute top-0 left-0 right-0 bg-gradient-to-b from-black via-black/50 to-transparent p-4 z-10">
          <div className="flex justify-between items-center">
            <div className="text-white">
              <p className="text-lg font-medium">
                {currentIndex + 1} / {images.length}
              </p>
            </div>
            
            {/* Exit button (top right) */}
            <button
              className="text-white text-2xl hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {/* Image Container */}
      <div
        className="flex-1 flex items-center justify-center overflow-hidden cursor-move"
        onWheel={handleWheel}
        onMouseDown={handleDragStart}
        onMouseMove={handleDragMove}
        onMouseUp={handleDragEnd}
        onMouseLeave={handleDragEnd}
        onTouchStart={handleDragStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleDragEnd}
        onClick={handleDoubleTap}
      >
        <img
          ref={imageRef}
          src={`/images/${encodeURIComponent(currentImage.path)}`}
          alt="Lightbox"
          className="max-w-full max-h-full select-none"
          style={{
            transform: `scale(${zoom}) translate(${position.x / zoom}px, ${position.y / zoom}px)`,
            transition: isDragging ? 'none' : 'transform 0.2s',
            cursor: zoom > 1 ? 'grab' : 'zoom-in',
          }}
          draggable={false}
        />
      </div>
      
      {/* Navigation Arrows - hide in fullscreen */}
      {!isFullscreen && currentIndex > 0 && (
        <button
          className="absolute left-4 top-1/2 -translate-y-1/2 text-white text-4xl hover:bg-white/20 rounded-full w-12 h-12 flex items-center justify-center"
          onClick={() => navigate(-1)}
        >
          ‹
        </button>
      )}
      {!isFullscreen && currentIndex < images.length - 1 && (
        <button
          className="absolute right-4 top-1/2 -translate-y-1/2 text-white text-4xl hover:bg-white/20 rounded-full w-12 h-12 flex items-center justify-center"
          onClick={() => navigate(1)}
        >
          ›
        </button>
      )}
      
      {/* Actions Bar - hide in fullscreen except exit button */}
      {!isFullscreen ? (
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black via-black/50 to-transparent p-4">
          <div className="flex justify-center items-center gap-4">
            {/* Vote buttons and score */}
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center text-2xl"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                // Vote immediately
                handleVote(-1);
                // Start continuous voting after a short delay
                let count = 0;
                const startInterval = () => {
                  voteIntervalRef.current = setInterval(() => {
                    handleVote(-1);
                    count++;
                    // Speed up after holding for a bit
                    if (count === 10 && voteIntervalRef.current) {
                      clearInterval(voteIntervalRef.current);
                      voteIntervalRef.current = setInterval(() => {
                        handleVote(-1);
                      }, 50);
                    }
                  }, 200);
                };
                // Start voting after a short delay
                voteTimeoutRef.current = setTimeout(startInterval, 300);
              }}
              onMouseUp={() => {
                if (voteIntervalRef.current) {
                  clearInterval(voteIntervalRef.current);
                  voteIntervalRef.current = null;
                }
                if (voteTimeoutRef.current) {
                  clearTimeout(voteTimeoutRef.current);
                  voteTimeoutRef.current = null;
                }
              }}
              onMouseLeave={() => {
                if (voteIntervalRef.current) {
                  clearInterval(voteIntervalRef.current);
                  voteIntervalRef.current = null;
                }
                if (voteTimeoutRef.current) {
                  clearTimeout(voteTimeoutRef.current);
                  voteTimeoutRef.current = null;
                }
              }}
              title="Vote down (hold to repeat)"
            >
              ▼
            </button>
            <span className="text-white text-xl font-bold min-w-[60px] text-center">
              {currentScore}
            </span>
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center text-2xl"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                // Vote immediately
                handleVote(1);
                // Start continuous voting after a short delay
                let count = 0;
                const startInterval = () => {
                  voteIntervalRef.current = setInterval(() => {
                    handleVote(1);
                    count++;
                    // Speed up after holding for a bit
                    if (count === 10 && voteIntervalRef.current) {
                      clearInterval(voteIntervalRef.current);
                      voteIntervalRef.current = setInterval(() => {
                        handleVote(1);
                      }, 50);
                    }
                  }, 200);
                };
                // Start voting after a short delay
                voteTimeoutRef.current = setTimeout(startInterval, 300);
              }}
              onMouseUp={() => {
                if (voteIntervalRef.current) {
                  clearInterval(voteIntervalRef.current);
                  voteIntervalRef.current = null;
                }
                if (voteTimeoutRef.current) {
                  clearTimeout(voteTimeoutRef.current);
                  voteTimeoutRef.current = null;
                }
              }}
              onMouseLeave={() => {
                if (voteIntervalRef.current) {
                  clearInterval(voteIntervalRef.current);
                  voteIntervalRef.current = null;
                }
                if (voteTimeoutRef.current) {
                  clearTimeout(voteTimeoutRef.current);
                  voteTimeoutRef.current = null;
                }
              }}
              title="Vote up (hold to repeat)"
            >
              ▲
            </button>
            
            <div className="w-px h-8 bg-gray-600 mx-2" />
            
            {/* Action buttons - icon only */}
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center"
              onClick={() => {
                addToQueue(currentImage.path);
              }}
              title="Add to Queue (Q)"
            >
              <FileImage className="w-5 h-5" />
            </button>
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center"
              onClick={() => {
                setReferenceImage(currentImage.path);
              }}
              title="Use as Reference (F)"
            >
              <Pin className="w-5 h-5" />
            </button>
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center"
              onClick={toggleFullscreen}
              title="Fullscreen"
            >
              <Maximize2 className="w-5 h-5" />
            </button>
          </div>
          
          {/* Metadata Preview */}
          {metadata && (
            <div className="mt-4 text-xs text-gray-300 max-w-2xl mx-auto">
              <p className="truncate">
                {metadata.prompt && `Prompt: ${metadata.prompt.substring(0, 100)}...`}
              </p>
              <p className="opacity-75">
                {metadata.steps && `Steps: ${metadata.steps}`}
                {metadata.cfg_scale && ` • CFG: ${metadata.cfg_scale}`}
                {metadata.sampler_name && ` • Sampler: ${metadata.sampler_name}`}
                {metadata.seed && ` • Seed: ${metadata.seed}`}
              </p>
            </div>
          )}
          
          {/* Instructions */}
          <div className="mt-2 text-center text-xs text-gray-500">
            Double tap to zoom • Drag to pan • Mouse wheel to zoom • ESC to close
          </div>
        </div>
      ) : (
        // Fullscreen mode - only show exit button
        <button
          className="absolute bottom-4 left-4 text-white bg-black/50 hover:bg-black/70 rounded-full w-12 h-12 flex items-center justify-center"
          onClick={() => {
            setIsFullscreen(false);
            if (document.exitFullscreen) {
              document.exitFullscreen();
            } else if ((document as any).webkitExitFullscreen) {
              (document as any).webkitExitFullscreen();
            }
          }}
        >
          <X className="w-6 h-6" />
        </button>
      )}
    </div>
  );
};