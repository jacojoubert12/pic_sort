// Smart Image Ranking System
// Tracks multiple user interactions to bubble best images to the top

export interface RankingWeights {
  comparisonWin: number;
  statusWow: number;
  statusAlmost: number;
  statusFaceFix: number;
  statusDeformed: number;
  statusArtifact: number;
  statusBad: number;
  addedToQueue: number;
  usedAsReference: number;
  viewedInLightbox: number;
  exported: number;
  regenerated: number;
}

export const DEFAULT_WEIGHTS: RankingWeights = {
  comparisonWin: 5,        // Won a comparison
  statusWow: 50,           // Marked as "Wow"
  statusAlmost: 20,        // Almost perfect
  statusFaceFix: -5,       // Needs face fix
  statusDeformed: -20,     // Deformed
  statusArtifact: -15,     // Has artifacts
  statusBad: -50,          // Bad image
  addedToQueue: 15,        // Added to generation queue
  usedAsReference: 25,     // Used as reference image
  viewedInLightbox: 2,     // Viewed in full screen
  exported: 30,            // Exported to collection
  regenerated: 10,         // Used for regeneration
};

export interface ImageInteractions {
  comparisonsWon: number;
  comparisonsLost: number;
  timesQueued: number;
  timesUsedAsReference: number;
  viewsInLightbox: number;
  timesExported: number;
  timesRegenerated: number;
  lastInteraction: number; // timestamp
  totalInteractions: number;
}

export interface ImageRankingData {
  score: number;
  status?: string;
  interactions: ImageInteractions;
  tags?: string[];
}

export class RankingSystem {
  private weights: RankingWeights;

  constructor(weights: RankingWeights = DEFAULT_WEIGHTS) {
    this.weights = weights;
  }

  // Calculate total score based on all interactions
  calculateScore(data: ImageRankingData): number {
    let score = 0;
    const interactions = data.interactions;

    // Comparison scores
    score += interactions.comparisonsWon * this.weights.comparisonWin;
    score -= interactions.comparisonsLost * 2; // Losing is less impactful

    // Status scores
    if (data.status) {
      switch (data.status) {
        case 'wow':
          score += this.weights.statusWow;
          break;
        case 'almost':
          score += this.weights.statusAlmost;
          break;
        case 'face-fix':
          score += this.weights.statusFaceFix;
          break;
        case 'deformed':
          score += this.weights.statusDeformed;
          break;
        case 'artifact':
          score += this.weights.statusArtifact;
          break;
        case 'bad':
          score += this.weights.statusBad;
          break;
      }
    }

    // Interaction scores
    score += interactions.timesQueued * this.weights.addedToQueue;
    score += interactions.timesUsedAsReference * this.weights.usedAsReference;
    score += interactions.viewsInLightbox * this.weights.viewedInLightbox;
    score += interactions.timesExported * this.weights.exported;
    score += interactions.timesRegenerated * this.weights.regenerated;

    // Recency bonus (images interacted with recently get a small boost)
    const daysSinceInteraction = (Date.now() - interactions.lastInteraction) / (1000 * 60 * 60 * 24);
    if (daysSinceInteraction < 7) {
      score += Math.max(0, 5 - daysSinceInteraction);
    }

    // Engagement multiplier (more total interactions = higher confidence in score)
    const engagementMultiplier = Math.min(1.5, 1 + (interactions.totalInteractions / 50));
    score *= engagementMultiplier;

    return Math.round(score);
  }

  // Track a new interaction
  trackInteraction(
    data: ImageRankingData, 
    interactionType: keyof ImageInteractions
  ): ImageRankingData {
    const updatedData = { ...data };
    
    if (typeof updatedData.interactions[interactionType] === 'number') {
      updatedData.interactions[interactionType]++;
    }
    
    updatedData.interactions.lastInteraction = Date.now();
    updatedData.interactions.totalInteractions++;
    
    // Recalculate score
    updatedData.score = this.calculateScore(updatedData);
    
    return updatedData;
  }

  // Initialize ranking data for a new image
  initializeRankingData(): ImageRankingData {
    return {
      score: 0,
      interactions: {
        comparisonsWon: 0,
        comparisonsLost: 0,
        timesQueued: 0,
        timesUsedAsReference: 0,
        viewsInLightbox: 0,
        timesExported: 0,
        timesRegenerated: 0,
        lastInteraction: Date.now(),
        totalInteractions: 0,
      },
    };
  }

  // Get ranking tier based on score
  getRankingTier(score: number): 'S' | 'A' | 'B' | 'C' | 'D' | 'F' {
    if (score >= 200) return 'S';
    if (score >= 100) return 'A';
    if (score >= 50) return 'B';
    if (score >= 0) return 'C';
    if (score >= -50) return 'D';
    return 'F';
  }

  // Sort images by ranking
  sortByRanking(images: Array<{ rankingData: ImageRankingData, [key: string]: any }>): typeof images {
    return [...images].sort((a, b) => {
      const scoreA = a.rankingData?.score || 0;
      const scoreB = b.rankingData?.score || 0;
      
      // Primary sort by score
      if (scoreA !== scoreB) {
        return scoreB - scoreA;
      }
      
      // Secondary sort by total interactions
      const interactionsA = a.rankingData?.interactions?.totalInteractions || 0;
      const interactionsB = b.rankingData?.interactions?.totalInteractions || 0;
      
      if (interactionsA !== interactionsB) {
        return interactionsB - interactionsA;
      }
      
      // Tertiary sort by recency
      const lastA = a.rankingData?.interactions?.lastInteraction || 0;
      const lastB = b.rankingData?.interactions?.lastInteraction || 0;
      
      return lastB - lastA;
    });
  }
}

export const rankingSystem = new RankingSystem();