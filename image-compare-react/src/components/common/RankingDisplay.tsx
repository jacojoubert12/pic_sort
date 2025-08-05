import React from 'react';
import { rankingSystem } from '@/utils/rankingSystem';

interface RankingDisplayProps {
  score: number;
  showDetails?: boolean;
  size?: 'small' | 'medium' | 'large';
}

export const RankingDisplay: React.FC<RankingDisplayProps> = ({ 
  score, 
  showDetails = false,
  size = 'medium' 
}) => {
  const tier = rankingSystem.getRankingTier(score);
  
  const tierColors: Record<string, string> = {
    'S': 'text-yellow-400 bg-yellow-900/50',
    'A': 'text-green-400 bg-green-900/50',
    'B': 'text-blue-400 bg-blue-900/50',
    'C': 'text-gray-300 bg-gray-900/50',
    'D': 'text-orange-400 bg-orange-900/50',
    'F': 'text-red-400 bg-red-900/50',
  };
  
  const sizeClasses = {
    small: 'text-xs px-1.5 py-0.5',
    medium: 'text-sm px-2 py-1',
    large: 'text-base px-3 py-1.5',
  };
  
  return (
    <div className="inline-flex items-center gap-2">
      <span 
        className={`
          ${tierColors[tier]} 
          ${sizeClasses[size]}
          rounded font-bold
        `}
      >
        {tier}
      </span>
      {showDetails && (
        <span className={`${size === 'small' ? 'text-xs' : 'text-sm'} text-gray-400`}>
          Score: {score}
        </span>
      )}
    </div>
  );
};