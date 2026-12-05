import { db } from '../../db/connection.js';
import { config } from '../../config/index.js';
import { encryptSecret, decryptSecret, maskSecret } from '../cryptoVault.js';

export interface ResolvedOAuthConfig {
  provider: string;
  clientId: string;
  clientSecret: string;
  apiVersion: string;
  redirectUri: string;
  source: 'database' | 'env' | 'none';
}

export interface SaveOAuthConfigInput {
  provider: string;
  clientId: string;
  clientSecret?: string;
  apiVersion?: string;
  redirectUri?: string;
  updatedBy?: string;
}

const normalizeProviderKey = (provider: string): string => {
  const key = (provider || '').toLowerCase().trim();
  if (key === 'facebook' || key === 'instagram' || key === 'meta') {
    return 'meta';
  }
  if (key === 'google-drive' || key === 'google-sheets' || key === 'youtube' || key === 'google') {
    return 'google';
  }
  return key;
};

class PlatformOAuthConfigService {
  private tableEnsured = false;
  private cache = new Map<string, { value: ResolvedOAuthConfig; expiresAt: number }>();
  private readonly CACHE_TTL_MS = 30_000;

  private async ensureTable(): Promise<void> {
    if (this.tableEnsured) return;
    const exists = await db.schema.hasTable('platform_oauth_configs');
    if (!exists) {
      await db.schema.createTable('platform_oauth_configs', (table) => {
        table.string('provider', 64).primary();
        table.string('client_id', 255).notNullable().defaultTo('');
        table.text('encrypted_client_secret').nullable();
        table.string('api_version', 32).notNullable().defaultTo('v20.0');
        table.string('redirect_uri', 512).nullable();
        table.string('updated_by', 255).nullable();
        table.timestamp('created_at').defaultTo(db.fn.now());
        table.timestamp('updated_at').defaultTo(db.fn.now());
      });
    }
    this.tableEnsured = true;
  }

  private getEnvFallback(normalizedProvider: string): ResolvedOAuthConfig {
    if (normalizedProvider === 'meta') {
      const clientId = (process.env.META_APP_ID || config.meta.appId || '').trim();
      const clientSecret = (process.env.META_APP_SECRET || config.meta.appSecret || '').trim();
      return {
        provider: 'meta',
        clientId,
        clientSecret,
        apiVersion: (process.env.META_GRAPH_API_VERSION || config.meta.graphApiVersion || 'v20.0').trim(),
        redirectUri: (process.env.META_OAUTH_REDIRECT_URI || config.meta.oauthRedirectUri || '').trim(),
        source: clientId ? 'env' : 'none',
      };
    }

    if (normalizedProvider === 'linkedin') {
      const clientId = (process.env.LINKEDIN_CLIENT_ID || '').trim();
      const clientSecret = (process.env.LINKEDIN_CLIENT_SECRET || '').trim();
      return {
        provider: 'linkedin',
        clientId,
        clientSecret,
        apiVersion: 'v2',
        redirectUri: (process.env.LINKEDIN_REDIRECT_URI || '').trim(),
        source: clientId ? 'env' : 'none',
      };
    }

    if (normalizedProvider === 'google') {
      const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
      const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
      return {
        provider: 'google',
        clientId,
        clientSecret,
        apiVersion: 'v3',
        redirectUri: (process.env.GOOGLE_REDIRECT_URI || '').trim(),
        source: clientId ? 'env' : 'none',
      };
    }

    if (normalizedProvider === 'tiktok') {
      const clientId = (process.env.TIKTOK_CLIENT_KEY || process.env.TIKTOK_CLIENT_ID || '').trim();
      const clientSecret = (process.env.TIKTOK_CLIENT_SECRET || '').trim();
      return {
        provider: 'tiktok',
        clientId,
        clientSecret,
        apiVersion: 'v2',
        redirectUri: (process.env.TIKTOK_REDIRECT_URI || '').trim(),
        source: clientId ? 'env' : 'none',
      };
    }

    return {
      provider: normalizedProvider,
      clientId: '',
      clientSecret: '',
      apiVersion: '',
      redirectUri: '',
      source: 'none',
    };
  }

  private syncInMemoryConfig(resolved: ResolvedOAuthConfig): void {
    if (resolved.provider === 'meta' && resolved.clientId) {
      config.meta.appId = resolved.clientId;
      if (resolved.clientSecret) {
        config.meta.appSecret = resolved.clientSecret;
      }
      if (resolved.apiVersion) {
        config.meta.graphApiVersion = resolved.apiVersion;
      }
      if (resolved.redirectUri) {
        config.meta.oauthRedirectUri = resolved.redirectUri;
      }
      if (resolved.clientSecret && process.env.META_TEST_MODE !== 'true' && process.env.NODE_ENV !== 'test') {
        config.meta.testMode = false;
      }
    }
  }

  public async getConfig(provider: string): Promise<ResolvedOAuthConfig> {
    const normalized = normalizeProviderKey(provider);
    const cached = this.cache.get(normalized);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const envFallback = this.getEnvFallback(normalized);

    try {
      await this.ensureTable();
      const row = await db('platform_oauth_configs').where({ provider: normalized }).first();
      if (row && row.client_id && String(row.client_id).trim()) {
        let decryptedSecret = envFallback.clientSecret;
        if (row.encrypted_client_secret) {
          try {
            decryptedSecret = decryptSecret(row.encrypted_client_secret);
          } catch {
            // Keep env fallback if encryption key rotated
          }
        }

        const resolved: ResolvedOAuthConfig = {
          provider: normalized,
          clientId: String(row.client_id).trim(),
          clientSecret: decryptedSecret,
          apiVersion: row.api_version || envFallback.apiVersion || 'v20.0',
          redirectUri: row.redirect_uri || envFallback.redirectUri || '',
          source: 'database',
        };
        this.syncInMemoryConfig(resolved);
        this.cache.set(normalized, { value: resolved, expiresAt: Date.now() + this.CACHE_TTL_MS });
        return resolved;
      }
    } catch (err) {
      console.warn('[PlatformOAuthConfigService] Falling back to env config:', (err as any)?.message);
    }

    this.cache.set(normalized, { value: envFallback, expiresAt: Date.now() + this.CACHE_TTL_MS });
    return envFallback;
  }

  public async getMetaCredentials(): Promise<{
    appId: string;
    appSecret: string;
    graphApiVersion: string;
    oauthRedirectUri: string;
    source: 'database' | 'env' | 'none';
  }> {
    const resolved = await this.getConfig('meta');
    return {
      appId: resolved.clientId,
      appSecret: resolved.clientSecret,
      graphApiVersion: resolved.apiVersion || 'v20.0',
      oauthRedirectUri: resolved.redirectUri || config.meta.oauthRedirectUri,
      source: resolved.source,
    };
  }

  public async saveConfig(input: SaveOAuthConfigInput): Promise<{
    provider: string;
    clientId: string;
    hasClientSecret: boolean;
    maskedClientSecret: string | null;
    apiVersion: string;
    redirectUri: string;
    configured: boolean;
  }> {
    const normalized = normalizeProviderKey(input.provider);
    const clientId = (input.clientId || '').trim();
    if (!clientId) {
      throw new Error('App ID / Client ID is required.');
    }
    if (normalized === 'meta' && !/^\d{8,24}$/.test(clientId)) {
      throw new Error(
        'Invalid Meta App ID. A Facebook/Meta App ID must be a numeric ID (e.g. 1785874552561096), not an email address.'
      );
    }

    await this.ensureTable();
    const existing = await db('platform_oauth_configs').where({ provider: normalized }).first();

    let encryptedSecret: string | null = existing?.encrypted_client_secret || null;
    let plainSecret = '';

    if (input.clientSecret && input.clientSecret.trim()) {
      plainSecret = input.clientSecret.trim();
      encryptedSecret = encryptSecret(plainSecret);
    } else if (existing?.encrypted_client_secret) {
      try {
        plainSecret = decryptSecret(existing.encrypted_client_secret);
      } catch {
        plainSecret = '';
      }
    }

    const apiVersion = (input.apiVersion || existing?.api_version || (normalized === 'meta' ? 'v20.0' : 'v2')).trim();
    const redirectUri = (input.redirectUri !== undefined ? input.redirectUri : existing?.redirect_uri || '').trim();

    if (existing) {
      await db('platform_oauth_configs')
        .where({ provider: normalized })
        .update({
          client_id: clientId,
          encrypted_client_secret: encryptedSecret,
          api_version: apiVersion,
          redirect_uri: redirectUri || null,
          updated_by: input.updatedBy || null,
          updated_at: new Date(),
        });
    } else {
      await db('platform_oauth_configs').insert({
        provider: normalized,
        client_id: clientId,
        encrypted_client_secret: encryptedSecret,
        api_version: apiVersion,
        redirect_uri: redirectUri || null,
        updated_by: input.updatedBy || null,
        created_at: new Date(),
        updated_at: new Date(),
      });
    }

    this.cache.delete(normalized);
    const refreshed = await this.getConfig(normalized);
    this.syncInMemoryConfig(refreshed);

    return {
      provider: normalized,
      clientId: refreshed.clientId,
      hasClientSecret: Boolean(refreshed.clientSecret),
      maskedClientSecret: refreshed.clientSecret ? maskSecret(refreshed.clientSecret) : null,
      apiVersion: refreshed.apiVersion,
      redirectUri: refreshed.redirectUri,
      configured: Boolean(refreshed.clientId && refreshed.clientSecret),
    };
  }

  public async listConfigsForAdmin() {
    const providers = ['meta', 'linkedin', 'google', 'tiktok'];
    const results = [];
    for (const p of providers) {
      const cfg = await this.getConfig(p);
      results.push({
        provider: cfg.provider,
        clientId: cfg.clientId,
        hasClientSecret: Boolean(cfg.clientSecret),
        maskedClientSecret: cfg.clientSecret ? maskSecret(cfg.clientSecret) : null,
        apiVersion: cfg.apiVersion,
        redirectUri: cfg.redirectUri,
        configured: Boolean(cfg.clientId && cfg.clientSecret),
        source: cfg.source,
      });
    }
    return results;
  }

  public async getProviderStatus(provider: string) {
    const cfg = await this.getConfig(provider);
    return {
      provider: cfg.provider,
      configured: Boolean(cfg.clientId),
      hasSecret: Boolean(cfg.clientSecret),
      apiVersion: cfg.apiVersion,
    };
  }

  public async hydrateOnStartup(): Promise<void> {
    try {
      await this.getConfig('meta');
    } catch {
      // Non-fatal on startup
    }
  }
}

export const platformOAuthConfigService = new PlatformOAuthConfigService();
