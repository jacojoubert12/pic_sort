// Smart Parameter Inheritance and LoRA Processing System

export interface LoRAEntry {
  name: string;
  weight: number;
  triggers: string[];
  category: 'character' | 'style' | 'concept' | 'technical';
}

export interface GenerationParameters {
  prompt: string;
  negative_prompt: string;
  steps: number;
  sampler_name: string;
  cfg_scale: number;
  width: number;
  height: number;
  seed: number;
  batch_size: number;
  n_iter: number;
  denoising_strength?: number;
  custom_lora_text: string;
  loras?: LoRAEntry[];

  // ControlNet parameters
  controlnet_enabled?: boolean;
  controlnet_model?: string;
  controlnet_weight?: number;
  controlnet_guidance_start?: number;
  controlnet_guidance_end?: number;

  // ADetailer parameters
  adetailer_enable?: boolean;
  adetailer_prompt?: string;
  adetailer_negative_prompt?: string;
  adetailer_model?: string;
  adetailer_strength?: number;
  adetailer_x_offset?: number;
  adetailer_y_offset?: number;
  adetailer_mask_blur?: number;
  adetailer_mask_dilation?: number;
  adetailer_inpaint_width?: number;
  adetailer_inpaint_height?: number;
  adetailer_use_inpaint_width_height?: boolean;
  adetailer_steps?: number;
  adetailer_cfg_scale?: number;
  adetailer_checkpoint?: string;
  adetailer_vae?: string;
  adetailer_sampler?: string;
  adetailer_scheduler?: string;
  adetailer_clip_skip?: number;

  // Advanced parameters
  restore_faces?: boolean;
  tiling?: boolean;
  do_not_save_samples?: boolean;
  do_not_save_grid?: boolean;
  eta?: number;
  s_churn?: number;
  s_tmax?: number;
  s_tmin?: number;
  s_noise?: number;
  override_settings?: any;
  override_settings_restore_afterwards?: boolean;
  script_args?: any[];
  sampler_index?: string;
  script_name?: string;
  send_images?: boolean;
  save_images?: boolean;
  alwayson_scripts?: any;
}

export interface LoRAPattern {
  pattern: RegExp;
  replacement: string;
  triggers: string[];
  weight: number;
  category: 'character' | 'style' | 'concept' | 'technical';
}

export interface ProcessedLoRA {
  text: string;
  loras: LoRAEntry[];
  triggers: string[];
}

// Common LoRA patterns for automatic recognition and processing
export const LORA_PATTERNS: LoRAPattern[] = [
  {
    pattern: /<cs:([^>]+)>/g,
    replacement: '<lora:cs-$1:0.8>',
    triggers: ['cs woman'],
    weight: 0.8,
    category: 'character'
  },
  {
    pattern: /<csn:([^>]+)>/g,
    replacement: '<lora:csn-$1:0.8>',
    triggers: ['csn nude'],
    weight: 0.8,
    category: 'character'
  },
  {
    pattern: /<style:([^>]+)>/g,
    replacement: '<lora:style-$1:0.6>',
    triggers: [],
    weight: 0.6,
    category: 'style'
  },
  {
    pattern: /<concept:([^>]+)>/g,
    replacement: '<lora:concept-$1:0.7>',
    triggers: [],
    weight: 0.7,
    category: 'concept'
  },
  {
    pattern: /<tech:([^>]+)>/g,
    replacement: '<lora:tech-$1:0.5>',
    triggers: [],
    weight: 0.5,
    category: 'technical'
  }
];

// Default generation parameters
export const DEFAULT_GENERATION_PARAMS: GenerationParameters = {
  prompt: '',
  negative_prompt: 'blurry, bad quality, distorted, deformed, ugly, worst quality, low quality',
  steps: 20,
  sampler_name: 'Euler a',
  cfg_scale: 7.0,
  width: 512,
  height: 512,
  seed: -1,
  batch_size: 1,
  n_iter: 1,
  custom_lora_text: '',
  loras: [],
  adetailer_enable: false,
  adetailer_prompt: '',
  adetailer_negative_prompt: ''
};

/**
 * Process LoRA patterns in text and extract LoRA information
 */
export function processLoRAPatterns(text: string): ProcessedLoRA {
  let processedText = text;
  const detectedLoras: LoRAEntry[] = [];
  const addedTriggers: string[] = [];

  LORA_PATTERNS.forEach(pattern => {
    const matches = [...text.matchAll(pattern.pattern)];

    matches.forEach(match => {
      const [fullMatch, identifier] = match;

      // Replace pattern with full LoRA syntax
      processedText = processedText.replace(
        fullMatch,
        pattern.replacement.replace('$1', identifier)
      );

      // Extract weight from replacement pattern
      const weightMatch = pattern.replacement.match(/:([0-9.]+)>/);
      const weight = weightMatch ? parseFloat(weightMatch[1]) : pattern.weight;

      // Track detected LoRA
      detectedLoras.push({
        name: `${pattern.replacement.split('-')[0].replace('<lora:', '')}-${identifier}`,
        weight,
        triggers: pattern.triggers,
        category: pattern.category
      });

      // Add triggers to text if not already present
      pattern.triggers.forEach(trigger => {
        if (!processedText.toLowerCase().includes(trigger.toLowerCase())) {
          addedTriggers.push(trigger);
        }
      });
    });
  });

  // Add triggers to beginning of prompt
  if (addedTriggers.length > 0) {
    processedText = `${addedTriggers.join(', ')}, ${processedText}`;
  }

  return {
    text: processedText.trim(),
    loras: detectedLoras,
    triggers: addedTriggers
  };
}

/**
 * Deduplicate LoRAs in text to avoid conflicts
 */
export function deduplicateLoRAs(existingPrompt: string, newLoRAs: LoRAEntry[]): string {
  let cleanedPrompt = existingPrompt;

  newLoRAs.forEach(lora => {
    // Remove existing instances of this LoRA (case insensitive)
    const loraRegex = new RegExp(`<lora:${escapeRegex(lora.name)}:[^>]*>`, 'gi');
    cleanedPrompt = cleanedPrompt.replace(loraRegex, '');

    // Remove associated trigger words to avoid duplication
    lora.triggers.forEach(trigger => {
      const triggerRegex = new RegExp(`\\b${escapeRegex(trigger)}\\b`, 'gi');
      cleanedPrompt = cleanedPrompt.replace(triggerRegex, '');
    });
  });

  // Clean up extra commas and spaces
  cleanedPrompt = cleanedPrompt
    .replace(/,\s*,/g, ',')
    .replace(/,\s*$/, '')
    .replace(/^\s*,/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleanedPrompt;
}

/**
 * Escape regex special characters
 */
function escapeRegex(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Merge parameters with priority: userEdits > sourceMetadata > referenceParams > defaults
 */
export function mergeParameters(
  sourceMetadata: Partial<GenerationParameters> = {},
  referenceParams: Partial<GenerationParameters> = {},
  userEdits: Partial<GenerationParameters> = {},
  defaults: GenerationParameters = DEFAULT_GENERATION_PARAMS
): GenerationParameters {
  // Start with defaults
  let merged = { ...defaults };

  // Apply reference image parameters
  if (referenceParams && Object.keys(referenceParams).length > 0) {
    merged = { ...merged, ...referenceParams };
  }

  // Apply source image metadata
  if (sourceMetadata && Object.keys(sourceMetadata).length > 0) {
    merged = { ...merged, ...sourceMetadata };
  }

  // Apply user edits (highest priority)
  if (userEdits && Object.keys(userEdits).length > 0) {
    merged = { ...merged, ...userEdits };
  }

  // Special handling for prompts (smart merging)
  merged.prompt = buildFinalPrompt(
    sourceMetadata.prompt || '',
    referenceParams.prompt || '',
    userEdits.prompt || '',
    merged.custom_lora_text || ''
  );

  // Process LoRA patterns in the final prompt
  const processedPrompt = processLoRAPatterns(merged.prompt);
  merged.prompt = processedPrompt.text;
  merged.loras = processedPrompt.loras;

  // Process ADetailer with same LoRA logic if enabled
  if (merged.adetailer_enable && merged.adetailer_prompt) {
    const processedADetailer = processLoRAPatterns(merged.adetailer_prompt);
    merged.adetailer_prompt = processedADetailer.text;
  }

  return merged;
}

/**
 * Build final prompt by intelligently merging different sources
 */
export function buildFinalPrompt(
  sourcePrompt: string = '',
  referencePrompt: string = '',
  userPrompt: string = '',
  customLoRAText: string = ''
): string {
  // If user provided a complete prompt, use it as the base
  if (userPrompt.trim()) {
    return addCustomLoRAText(userPrompt.trim(), customLoRAText);
  }

  // If no user prompt, combine source and reference intelligently
  let basePrompt = '';

  // Prefer source prompt if available
  if (sourcePrompt.trim()) {
    basePrompt = sourcePrompt.trim();
  } else if (referencePrompt.trim()) {
    basePrompt = referencePrompt.trim();
  }

  return addCustomLoRAText(basePrompt, customLoRAText);
}

/**
 * Add custom LoRA text to prompt
 */
function addCustomLoRAText(prompt: string, customLoRAText: string): string {
  if (!customLoRAText.trim()) {
    return prompt;
  }

  // Process custom LoRA text for patterns
  const processedCustom = processLoRAPatterns(customLoRAText.trim());

  // If prompt is empty, just return the processed custom text
  if (!prompt.trim()) {
    return processedCustom.text;
  }

  // Combine prompt with custom LoRA text
  return `${prompt}, ${processedCustom.text}`;
}

/**
 * Extract and clean parameters from SD WebUI metadata format
 */
export function parseSDWebUIMetadata(metadataText: string): Partial<GenerationParameters> {
  const params: Partial<GenerationParameters> = {};

  try {
    const lines = metadataText.split('\n');
    let prompt = '';
    let negativePrompt = '';
    let paramLine = '';

    // Find sections
    const negIndex = lines.findIndex(line => line.startsWith('Negative prompt:'));
    const paramStartIndex = lines.findIndex(line =>
      line.includes(': ') && line.includes(', ') &&
      (line.includes('Steps:') || line.includes('Sampler:'))
    );

    if (negIndex > -1) {
      // Prompt is everything before negative prompt
      prompt = lines.slice(0, negIndex).join('\n').trim();

      // Find where parameters start
      let actualParamStart = paramStartIndex > negIndex ? paramStartIndex : negIndex + 1;
      while (actualParamStart < lines.length && !lines[actualParamStart].includes(': ')) {
        actualParamStart++;
      }

      // Negative prompt is between "Negative prompt:" and parameters
      negativePrompt = lines.slice(negIndex, actualParamStart)
        .join('\n')
        .replace('Negative prompt:', '')
        .trim();

      // Parameters are the remaining lines
      if (actualParamStart < lines.length) {
        paramLine = lines.slice(actualParamStart).join(' ');
      }
    } else if (paramStartIndex > -1) {
      // No negative prompt, everything before parameters is the prompt
      prompt = lines.slice(0, paramStartIndex).join('\n').trim();
      paramLine = lines.slice(paramStartIndex).join(' ');
    } else {
      // No clear structure, treat everything as prompt
      prompt = metadataText.trim();
    }

    params.prompt = prompt;
    if (negativePrompt) {
      params.negative_prompt = negativePrompt;
    }

    // Parse parameter line
    if (paramLine) {
      const paramPairs = paramLine.split(', ');

      paramPairs.forEach(pair => {
        const [key, value] = pair.split(': ', 2);
        if (key && value) {
          const cleanKey = key.trim();
          const cleanValue = value.trim();

          switch (cleanKey) {
            case 'Steps':
              params.steps = parseInt(cleanValue);
              break;
            case 'Sampler':
              params.sampler_name = cleanValue;
              break;
            case 'CFG scale':
              params.cfg_scale = parseFloat(cleanValue);
              break;
            case 'Seed':
              params.seed = parseInt(cleanValue);
              break;
            case 'Size':
              const [width, height] = cleanValue.split('x').map(v => parseInt(v.trim()));
              if (width && height) {
                params.width = width;
                params.height = height;
              }
              break;
            case 'Model':
              // Store model info but don't use in generation (handled by SD API)
              break;
            case 'Denoising strength':
              params.denoising_strength = parseFloat(cleanValue);
              break;
            case 'Batch size':
              params.batch_size = parseInt(cleanValue);
              break;
            case 'Batch count':
            case 'n_iter':
              params.n_iter = parseInt(cleanValue);
              break;
          }
        }
      });
    }
  } catch (error) {
    console.error('Error parsing SD WebUI metadata:', error);
  }

  return params;
}

/**
 * Detect if ADetailer was used in the original generation
 */
export function detectADetailerUsage(metadata: any): boolean {
  if (!metadata || typeof metadata !== 'object') return false;

  // Check for common ADetailer indicators
  const text = JSON.stringify(metadata).toLowerCase();
  return text.includes('adetailer') ||
         text.includes('face_yolov8') ||
         text.includes('mediapipe_face');
}

/**
 * Extract ADetailer prompt from metadata
 */
export function extractADetailerPrompt(metadata: any): string {
  if (!metadata || typeof metadata !== 'object') return '';

  // Try to find ADetailer-specific prompts in the metadata
  if (metadata.adetailer_prompt) {
    return metadata.adetailer_prompt;
  }

  // Check for other ADetailer fields
  const jsonStr = JSON.stringify(metadata);
  const adetailerMatch = jsonStr.match(/"adetailer[^"]*prompt[^"]*":\s*"([^"]+)"/i);

  return adetailerMatch ? adetailerMatch[1] : '';
}

/**
 * Categorize LoRA based on its identifier
 */
export function categorizeLoRA(identifier: string): 'character' | 'style' | 'concept' | 'technical' {
  const lower = identifier.toLowerCase();

  if (lower.includes('char') || lower.includes('person') || lower.includes('face')) {
    return 'character';
  }
  if (lower.includes('style') || lower.includes('art') || lower.includes('aesthetic')) {
    return 'style';
  }
  if (lower.includes('concept') || lower.includes('theme') || lower.includes('mood')) {
    return 'concept';
  }

  return 'technical';
}

/**
 * Validate generation parameters
 */
export function validateParameters(params: Partial<GenerationParameters>): {
  isValid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Required fields
  if (!params.prompt || params.prompt.trim().length === 0) {
    errors.push('Prompt is required');
  }

  // Numeric validations
  if (params.steps !== undefined && (params.steps < 1 || params.steps > 150)) {
    errors.push('Steps must be between 1 and 150');
  }

  if (params.cfg_scale !== undefined && (params.cfg_scale < 1 || params.cfg_scale > 30)) {
    errors.push('CFG Scale must be between 1 and 30');
  }

  if (params.width !== undefined && (params.width < 64 || params.width > 2048 || params.width % 64 !== 0)) {
    errors.push('Width must be between 64 and 2048 and divisible by 64');
  }

  if (params.height !== undefined && (params.height < 64 || params.height > 2048 || params.height % 64 !== 0)) {
    errors.push('Height must be between 64 and 2048 and divisible by 64');
  }

  if (params.denoising_strength !== undefined && (params.denoising_strength < 0 || params.denoising_strength > 1)) {
    errors.push('Denoising strength must be between 0 and 1');
  }

  // Warnings for potentially problematic values
  if (params.steps !== undefined && params.steps > 50) {
    warnings.push('High step count may result in slow generation');
  }

  if (params.cfg_scale !== undefined && params.cfg_scale > 15) {
    warnings.push('High CFG scale may result in over-saturated images');
  }

  if (params.width && params.height && params.width * params.height > 1024 * 1024) {
    warnings.push('Large resolution may require significant VRAM and generation time');
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}