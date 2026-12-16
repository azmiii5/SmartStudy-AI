import { env } from './env.js';

export type AiFeatureKey =
  | 'tutor'
  | 'summary'
  | 'quiz'
  | 'explain'
  | 'flashcards'
  | 'analyzeProgress'
  | 'learningPath';

export interface AiFeatureConfig {
  temperature: number;
  maxTokens: number;
  models: string[];
}

function uniqueModels(list: string[]): string[] {
  return Array.from(new Set(list.map((m) => m.trim()).filter(Boolean)));
}

/**
 * Centralized AI model configuration.
 * Primary model is driven by OPENROUTER_MODEL env var, with optional OPENROUTER_FALLBACK_MODELS.
 * Changing models requires zero code changes in business logic.
 */
export function getAiConfig(feature: AiFeatureKey): AiFeatureConfig {
  const models = uniqueModels([
    env.openRouterModel,
    ...env.openRouterFallbackModels,
    'openrouter/free',
  ]);

  const settings: Record<AiFeatureKey, Omit<AiFeatureConfig, 'models'>> = {
    tutor: { temperature: 0.6, maxTokens: 1600 },
    summary: { temperature: 0.3, maxTokens: 2000 },
    quiz: { temperature: 0.4, maxTokens: 2800 },
    explain: { temperature: 0.4, maxTokens: 1400 },
    flashcards: { temperature: 0.4, maxTokens: 2000 },
    analyzeProgress: { temperature: 0.35, maxTokens: 1800 },
    learningPath: { temperature: 0.4, maxTokens: 2200 },
  };

  return {
    ...settings[feature],
    models,
  };
}

export const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
