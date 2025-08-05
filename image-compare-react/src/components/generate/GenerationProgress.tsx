import React from 'react';

interface GenerationProgressProps {
  currentImage: string;
  progress: number;
  queuePosition: number;
  totalItems: number;
}

export const GenerationProgress: React.FC<GenerationProgressProps> = ({
  currentImage,
  progress,
  queuePosition,
  totalItems,
}) => {
  return (
    <div className="space-y-3">
      {/* Current Image Info */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-400">Generating</p>
          <p className="font-medium truncate max-w-xs">
            {currentImage.split('/').pop()}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-gray-400">Queue Position</p>
          <p className="font-medium">{queuePosition} / {totalItems}</p>
        </div>
      </div>
      
      {/* Progress Bar */}
      <div className="relative">
        <div className="bg-gray-700 rounded-full h-4 overflow-hidden">
          <div
            className="bg-blue-600 h-full transition-all duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="absolute inset-0 flex items-center justify-center text-xs font-medium">
          {progress.toFixed(0)}%
        </span>
      </div>
      
      {/* ETA */}
      {progress > 0 && progress < 100 && (
        <p className="text-xs text-gray-500 text-center">
          Estimated time remaining: {estimateTimeRemaining(progress)}
        </p>
      )}
    </div>
  );
};

function estimateTimeRemaining(progress: number): string {
  if (progress === 0) return 'Calculating...';
  
  // Assume ~30 seconds per image generation
  const totalTime = 30;
  const elapsedTime = (progress / 100) * totalTime;
  const remainingTime = totalTime - elapsedTime;
  
  if (remainingTime < 60) {
    return `${Math.round(remainingTime)}s`;
  } else {
    return `${Math.round(remainingTime / 60)}m ${Math.round(remainingTime % 60)}s`;
  }
}