import type { LoraReplacement } from '@/types';

export function processLoraReplacements(text: string, replacements: LoraReplacement[]): string {
  let processed = text;
  
  for (const { search, replace } of replacements) {
    processed = processed.replace(search, replace);
  }
  
  return processed;
}

// Default LoRA replacements for cs ↔ csn swapping
export const defaultLoraReplacements: LoraReplacement[] = [
  // CS3 negative ↔ more_details
  { 
    search: /<lora:more_details:0\.3>/g, 
    replace: '<lora:CS3_negkk:0.8>' 
  },
  { 
    search: /<lora:CS3_negkk:0\.8>/g, 
    replace: '<lora:more_details:0.3>' 
  },
  
  // You can add more default replacements here
  // For example:
  // { search: /<lora:old_style:[\d.]+>/g, replace: '<lora:new_style:0.5>' },
];

// Helper to extract LoRA tags from prompt
export function extractLoraTags(prompt: string): string[] {
  const loraRegex = /<lora:[^:>]+:[\d.]+>/g;
  const matches = prompt.match(loraRegex);
  return matches || [];
}

// Helper to update LoRA weight
export function updateLoraWeight(loraTag: string, newWeight: number): string {
  return loraTag.replace(/:[\d.]+>/, `:${newWeight}>`);
}

// Helper to toggle between cs and csn versions
export function toggleLoraVersion(prompt: string): string {
  const csToCSN = [
    { from: 'more_details', to: 'CS3_negkk', weight: 0.8 },
    { from: 'detail_tweaker', to: 'CS3_detail', weight: 0.6 },
    // Add more mappings as needed
  ];
  
  let toggled = prompt;
  
  // Check each mapping
  for (const { from, to, weight } of csToCSN) {
    const fromRegex = new RegExp(`<lora:${from}:[\\d.]+>`, 'g');
    const toRegex = new RegExp(`<lora:${to}:[\\d.]+>`, 'g');
    
    if (fromRegex.test(prompt)) {
      toggled = toggled.replace(fromRegex, `<lora:${to}:${weight}>`);
    } else if (toRegex.test(prompt)) {
      toggled = toggled.replace(toRegex, `<lora:${from}:0.3>`);
    }
  }
  
  return toggled;
}

// Helper to deduplicate LoRA tags
export function deduplicateLoraTags(prompt: string): string {
  const parts = prompt.split(',').map(p => p.trim());
  const seen = new Set<string>();
  const deduplicated: string[] = [];
  
  for (const part of parts) {
    // Extract LoRA name if it's a LoRA tag
    const loraMatch = part.match(/<lora:([^:>]+):/);
    if (loraMatch) {
      const loraName = loraMatch[1];
      if (!seen.has(loraName)) {
        seen.add(loraName);
        deduplicated.push(part);
      }
    } else {
      // Not a LoRA tag, keep it
      deduplicated.push(part);
    }
  }
  
  return deduplicated.join(', ');
}