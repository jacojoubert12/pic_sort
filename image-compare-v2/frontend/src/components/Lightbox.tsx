import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '@/store';
import { imageApi } from '@/services/api';
import { X, Maximize2, FileImage, Pin, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ImageData } from '@/types';

interface LightboxProps {
  images: ImageData[];
  initialIndex: number;
  onClose: (scoreChanged?: boolean) => void;
}

export const Lightbox: React.FC<LightboxProps> = ({ images, initialIndex, onClose }) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentScore, setCurrentScore] = useState(0);
  const [scoreChanged, setScoreChanged] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef({ x: 0, y: 0, imgX: 0, imgY: 0 });
  const voteIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const voteTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { addToQueue, setReferenceImage } = useStore();

  const currentImage = images[currentIndex];

  // Load current score from API (ensures we have latest from database)
  useEffect(() => {
    const loadScore = async () => {
      if (currentImage) {
        try {
          const scoreData = await imageApi.getImageScore(currentImage.path);
          console.log(`[LIGHTBOX] Loaded score for ${currentImage.path}: ${scoreData.score}`);
          setCurrentScore(scoreData.score);
        } catch (error) {
          console.error('[LIGHTBOX] Failed to load score:', error);
          // Fall back to prop score if API fails
          setCurrentScore(currentImage.score || 0);
        }
      }
    };
    loadScore();
  }, [currentImage]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          onClose(scoreChanged);
          break;
        case 'ArrowLeft':
          navigate(-1);
          break;
        case 'ArrowRight':
          navigate(1);
          break;
        case 'q':
        case 'Q':
          if (currentImage) addToQueue(currentImage.path);
          break;
        case 'f':
        case 'F':
          if (currentImage) setReferenceImage(currentImage.path);
          break;
        case '+':
        case '=':
          setZoom(prev => Math.min(5, prev * 1.2));
          break;
        case '-':
        case '_':
          setZoom(prev => Math.max(1, prev / 1.2));
          break;
        case '0':
          resetZoom();
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [currentImage, onClose]);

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
      console.log(`[LIGHTBOX] Calling adjustScore for: ${currentImage.path}, adjustment: ${adjustment}`);
      const newScore = await imageApi.adjustScore(currentImage.path, adjustment);
      console.log(`[LIGHTBOX] Score adjustment successful. New score: ${newScore}`);
      setCurrentScore(newScore);
      setScoreChanged(true);
    } catch (error) {
      console.error('[LIGHTBOX] Failed to adjust score:', error);
      console.error('[LIGHTBOX] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        path: currentImage.path,
        adjustment
      });
    }
  };

  // Hold to vote
  const startVoting = (adjustment: number) => {
    // Clear any existing timers first
    if (voteTimeoutRef.current) {
      clearTimeout(voteTimeoutRef.current);
    }
    if (voteIntervalRef.current) {
      clearInterval(voteIntervalRef.current);
    }

    // Vote immediately on button down
    handleVote(adjustment);

    // Start interval voting after delay
    voteTimeoutRef.current = setTimeout(() => {
      voteIntervalRef.current = setInterval(() => {
        handleVote(adjustment);
      }, 100);
    }, 300);
  };

  const stopVoting = () => {
    // Clear both timeout and interval
    if (voteTimeoutRef.current) {
      clearTimeout(voteTimeoutRef.current);
      voteTimeoutRef.current = null;
    }
    if (voteIntervalRef.current) {
      clearInterval(voteIntervalRef.current);
      voteIntervalRef.current = null;
    }
  };

  // Mouse/touch handlers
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

  const handleDragStart = (e: React.MouseEvent) => {
    if (zoom > 1) {
      setIsDragging(true);
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        imgX: position.x,
        imgY: position.y,
      };
    }
  };

  const handleDragMove = (e: React.MouseEvent) => {
    if (!isDragging || zoom <= 1) return;

    const deltaX = e.clientX - dragStartRef.current.x;
    const deltaY = e.clientY - dragStartRef.current.y;

    setPosition({
      x: dragStartRef.current.imgX + deltaX,
      y: dragStartRef.current.imgY + deltaY,
    });
  };

  const handleDragEnd = () => {
    setIsDragging(false);
  };

  const toggleFullscreen = () => {
    if (!isFullscreen) {
      if (containerRef.current?.requestFullscreen) {
        containerRef.current.requestFullscreen();
      }
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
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
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 bg-black z-50 flex flex-col"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {/* Header */}
      {!isFullscreen && (
        <div className="absolute top-0 left-0 right-0 bg-gradient-to-b from-black via-black/50 to-transparent p-4 z-10">
          <div className="flex justify-between items-center">
            <div className="text-white">
              <p className="text-lg font-medium">
                {currentIndex + 1} / {images.length}
              </p>
              <p className="text-sm text-gray-300">{currentImage?.name}</p>
            </div>

            <button
              className="text-white text-2xl hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center"
              onClick={() => onClose(scoreChanged)}
            >
              <X className="w-6 h-6" />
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
      >
        <img
          src={`/images/${encodeURIComponent(currentImage.path)}`}
          alt="Lightbox"
          className="max-w-full max-h-full select-none"
          style={{
            transform: `scale(${zoom}) translate(${position.x / zoom}px, ${position.y / zoom}px)`,
            transition: isDragging ? 'none' : 'transform 0.2s',
            cursor: zoom > 1 ? 'grab' : 'zoom-in',
          }}
          draggable={false}
          onDoubleClick={() => {
            if (zoom === 1) {
              setZoom(2);
            } else {
              resetZoom();
            }
          }}
        />
      </div>

      {/* Navigation Arrows */}
      {!isFullscreen && currentIndex > 0 && (
        <button
          className="absolute left-4 top-1/2 -translate-y-1/2 text-white text-4xl hover:bg-white/20 rounded-full w-12 h-12 flex items-center justify-center"
          onClick={() => navigate(-1)}
        >
          <ChevronLeft className="w-8 h-8" />
        </button>
      )}
      {!isFullscreen && currentIndex < images.length - 1 && (
        <button
          className="absolute right-4 top-1/2 -translate-y-1/2 text-white text-4xl hover:bg-white/20 rounded-full w-12 h-12 flex items-center justify-center"
          onClick={() => navigate(1)}
        >
          <ChevronRight className="w-8 h-8" />
        </button>
      )}

      {/* Actions Bar */}
      {!isFullscreen ? (
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black via-black/50 to-transparent p-4">
          <div className="flex justify-center items-center gap-4">
            {/* Vote buttons and score */}
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center text-2xl"
              onMouseDown={() => startVoting(-1)}
              onMouseUp={stopVoting}
              onMouseLeave={stopVoting}
              title="Vote down (hold to repeat)"
            >
              ▼
            </button>
            <span className="text-white text-xl font-bold min-w-[60px] text-center">
              {currentScore}
            </span>
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center text-2xl"
              onMouseDown={() => startVoting(1)}
              onMouseUp={stopVoting}
              onMouseLeave={stopVoting}
              title="Vote up (hold to repeat)"
            >
              ▲
            </button>

            <div className="w-px h-8 bg-gray-600 mx-2" />

            {/* Action buttons */}
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center"
              onClick={async () => await addToQueue(currentImage.path)}
              title="Add to Queue (Q)"
            >
              <FileImage className="w-5 h-5" />
            </button>
            <button
              className="text-white hover:bg-white/20 rounded-full w-10 h-10 flex items-center justify-center"
              onClick={() => setReferenceImage(currentImage.path)}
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

          {/* Instructions */}
          <div className="mt-2 text-center text-xs text-gray-500">
            Double click to zoom • Drag to pan • Mouse wheel to zoom • Arrow keys to navigate • ESC to close
          </div>
        </div>
      ) : (
        // Fullscreen mode - only exit button
        <button
          className="absolute top-4 right-4 text-white bg-black/50 hover:bg-black/70 rounded-full w-12 h-12 flex items-center justify-center"
          onClick={() => {
            setIsFullscreen(false);
            if (document.exitFullscreen) {
              document.exitFullscreen();
            }
          }}
        >
          <X className="w-6 h-6" />
        </button>
      )}
    </div>
  );
};