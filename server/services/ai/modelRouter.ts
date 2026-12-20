import { ConfiguredModelInfo, ProviderKey } from '../../../src/types/rahbar.ts';
import { getSystemCapabilities } from '../../config/env.ts';

export class ConfigurationRequiredError extends Error {
  statusCode = 422;
  provider: ProviderKey;

  constructor(provider: ProviderKey, message?: string) {
    super(
      message ||
        `Configuration Required: ${provider} provider credentials are not configured in server secrets.`
    );
    this.provider = provider;
  }
}

export function getConfiguredModels(): ConfiguredModelInfo[] {
  return getSystemCapabilities().configuredModels;
}

export function resolveConfiguredModel(requestedModelId?: string): ConfiguredModelInfo {
  const models = getConfiguredModels();
  if (models.length === 0) {
    throw new ConfigurationRequiredError(
      'gemini',
      'Configuration Required: GEMINI_API_KEY is not configured on the server.'
    );
  }

  // Strictly Gemini-only: map legacy or non-Gemini IDs to fast Gemini default
  if (requestedModelId) {
    const exact = models.find((m) => m.id === requestedModelId);
    if (exact) return exact;
  }

  return models[0];
}
