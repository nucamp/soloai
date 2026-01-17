import { strapi as createStrapiClient } from '@strapi/client';
import { STRAPI_URL, STRAPI_JWT } from '$env/static/private';
import { tenant } from '$lib/tenant';
import { dev } from '$app/environment';
import { RedisCache } from './redis';
import type { BaseQueryParams, DocumentResponse, DocumentResponseCollection, FAQContent, HeroContent, PageContent, PricingPlan, StrapiDocument, TestimonialContent } from './strapi-types';

// Create Strapi client only if configured (allows non-Strapi projects to use other features)
function initStrapiClient() {
  if (!STRAPI_URL || !STRAPI_JWT) {
    console.warn('[Strapi] STRAPI_URL or STRAPI_JWT not configured - Strapi features disabled');
    return null;
  }
  try {
    return createStrapiClient({
      baseURL: STRAPI_URL,
      auth: STRAPI_JWT
    });
  } catch (error) {
    console.error('[Strapi] Failed to initialize client:', error);
    return null;
  }
}

export const strapiClient = initStrapiClient();

// Import types from the safe client-side types file
export type {
  StrapiDocument,
  StrapiPagination,
  StrapiResponseMeta,
  DocumentResponse,
  DocumentResponseCollection,
  BaseQueryParams,
  PageContent,
  HeroContent,
  TestimonialContent,
  FAQContent,
  PricingPlan,
  HomepageAlert,
  FeaturedSection,
  FeaturedContentComponent,
  FAQSection,
  FAQContentComponent
} from './strapi-types';

// Initialize Redis cache with Strapi-specific configuration
const redisCache = new RedisCache({
  prefix: 'strapi:',
  ttlSeconds: dev ? 30 : 300, // 30 seconds in dev, 5 minutes in production
});

// console.log('Using Redis URL:', REDIS_URL);
// console.log('In prod of dev:', dev ? 'development' : 'production');

// Main content fetcher class using Strapi Client SDK v5
export class StrapiContent {
  private cache = redisCache;
  
  // Get current tenant
  private getCurrentTenant(): string {
    return tenant.id;
  }
  
  // Build cache key
  public getCacheKey(contentType: string, locale: string, params?: any): string {
    const tenantName = this.getCurrentTenant();
    const paramString = params ? JSON.stringify(params) : '';
    return `${tenantName}:${contentType}:${locale}:${paramString}`;
  }
  
  // Generic fetcher for any content type using Strapi Client SDK v5
  async fetchContent<T extends StrapiDocument>(
    contentType: string,
    locale: string = 'en',
    options: {
      filters?: any;
      populate?: string | string[] | any;
      sort?: string | string[];
      pagination?: {
        page?: number;
        pageSize?: number;
        withCount?: boolean;
      };
      fields?: string[];
      cache?: boolean;
      cacheTTL?: number;
    } = {}
  ): Promise<DocumentResponseCollection<T>> {
    const { 
      filters = {}, 
      populate = '*', 
      sort, 
      pagination, 
      fields,
      cache = true, 
      cacheTTL 
    } = options;
    
    // Add tenant filter
    const tenantName = this.getCurrentTenant();
    const finalFilters = {
      ...filters,
      tenant: { $eq: tenantName }
    };
    
    // Build query parameters for Strapi Client SDK v5
    const queryParams: BaseQueryParams = {
      locale,
      filters: finalFilters,
      populate
    };
    
    if (sort) {
      queryParams.sort = Array.isArray(sort) ? sort : [sort];
    }
    
    if (pagination) {
      queryParams.pagination = pagination;
    }
    
    if (fields) {
      queryParams.fields = fields;
    }
    
    // Check cache
    const cacheKey = this.getCacheKey(contentType, locale, queryParams);
    if (cache) {
      const cached = await this.cache.get<DocumentResponseCollection<T>>(cacheKey);
      if (cached) {
        return cached;
      }
    }
    
    try {
      // Use Strapi Client SDK v5 to fetch data
      if (!strapiClient) {
        throw new Error('Strapi client not configured');
      }
      const collection = strapiClient.collection(contentType);
      const response = await collection.find(queryParams) as DocumentResponseCollection<T>;

      // Cache the result
      if (cache) {
        // Convert TTL from milliseconds to seconds if provided
        const ttlSeconds = cacheTTL ? Math.floor(cacheTTL / 1000) : undefined;
        await this.cache.set(cacheKey, response, ttlSeconds);
      }
      
      return response;
    } catch (error) {
      console.error(`Error fetching ${contentType} for ${tenantName}:`, error);
      
      // Return empty response on error
      return {
        data: [],
        meta: {
          pagination: {
            page: 1,
            pageSize: 0,
            pageCount: 0,
            total: 0
          }
        }
      };
    }
  }
  
  // Fetch single content item using Strapi Client SDK v5
  async fetchSingle<T extends StrapiDocument>(
    contentType: string,
    id: string,
    locale: string = 'en',
    options: {
      populate?: string | string[] | any;
      fields?: string[];
      cache?: boolean;
      cacheTTL?: number;
    } = {}
  ): Promise<DocumentResponse<T> | null> {
    const { populate = '*', fields, cache = true, cacheTTL } = options;
    
    // Build cache key
    const cacheKey = `${this.getCurrentTenant()}:${contentType}:${id}:${locale}`;
    
    // Check cache
    if (cache) {
      const cached = await this.cache.get<DocumentResponse<T>>(cacheKey);
      if (cached) {
        return cached;
      }
    }
    
    try {
      // Use Strapi Client SDK v5 to fetch single item
      if (!strapiClient) {
        throw new Error('Strapi client not configured');
      }
      const collection = strapiClient.collection(contentType);
      
      const queryParams: BaseQueryParams = {
        locale,
        populate
      };
      
      if (fields) {
        queryParams.fields = fields;
      }
      
      // For single item, we use findOne with the document ID
      const response = await collection.findOne(id, queryParams) as DocumentResponse<T>;
      
      // Verify tenant
      const tenantName = this.getCurrentTenant();
      if (response.data.tenant && response.data.tenant !== tenantName) {
        console.warn(`Content tenant mismatch: expected ${tenantName}, got ${response.data.tenant}`);
        return null;
      }
      
      // Cache the result
      if (cache) {
        // Convert TTL from milliseconds to seconds if provided
        const ttlSeconds = cacheTTL ? Math.floor(cacheTTL / 1000) : undefined;
        await this.cache.set(cacheKey, response, ttlSeconds);
      }
      
      return response;
    } catch (error) {
      console.error(`Error fetching single ${contentType}:`, error);
      return null;
    }
  }
  
  // Fetch single type content (e.g., homepage, global settings)
  async fetchSingleType<T extends StrapiDocument>(
    singleType: string,
    locale: string = 'en',
    options: {
      populate?: string | string[] | any;
      cache?: boolean;
      cacheTTL?: number;
    } = {}
  ): Promise<T | null> {
    const { populate = '*', cache = true, cacheTTL } = options;
    
    // Build cache key
    const cacheKey = `${this.getCurrentTenant()}:single:${singleType}:${locale}`;
    
    // Check cache
    if (cache) {
      const cached = await this.cache.get<T>(cacheKey);
      if (cached) {
        return cached;
      }
    }
    
    try {
      // Use Strapi Client SDK v5 single type method
      if (!strapiClient) {
        throw new Error('Strapi client not configured');
      }
      const single = strapiClient.single(singleType);
      const response = await single.find({
        locale,
        populate
      }) as DocumentResponse<T>;
      
      // Check tenant if the field exists
      const tenantName = this.getCurrentTenant();
      if (response.data?.tenant && response.data.tenant !== tenantName) {
        console.warn(`Single type tenant mismatch: expected ${tenantName}, got ${response.data.tenant}`);
        return null;
      }
      
      const result = response.data || null;
      
      // Cache the result
      if (cache && result) {
        // Convert TTL from milliseconds to seconds if provided
        const ttlSeconds = cacheTTL ? Math.floor(cacheTTL / 1000) : undefined;
        await this.cache.set(cacheKey, result, ttlSeconds);
      }
      
      return result;
    } catch (error) {
      console.error(`Error fetching single type ${singleType}:`, error);
      return null;
    }
  }
  
  // Content-specific helper methods
  async getPageBySlug(slug: string, locale: string = 'en'): Promise<PageContent | null> {
    const response = await this.fetchContent<PageContent>('pages', locale, {
      filters: {
        slug: { $eq: slug }
      },
      populate: {
        seo: {
          populate: ['metaImage']
        }
      }
    });
    
    return response.data.length > 0 ? response.data[0] : null;
  }
  
  
  // Upload file using Strapi Client SDK v5
  async uploadFile(file: File, fileInfo?: {
    alternativeText?: string;
    caption?: string;
    name?: string;
  }): Promise<any> {
    if (!strapiClient) {
      throw new Error('Strapi client not configured');
    }
    try {
      const result = await strapiClient.files.upload(file, {
        fileInfo
      });
      return result;
    } catch (error) {
      console.error('Error uploading file:', error);
      throw error;
    }
  }

  // Get files using Strapi Client SDK v5
  async getFiles(filters?: any): Promise<any[]> {
    if (!strapiClient) {
      console.warn('Strapi client not configured - cannot fetch files');
      return [];
    }
    try {
      const files = await strapiClient.files.find({
        filters
      });
      return files || [];
    } catch (error) {
      console.error('Error fetching files:', error);
      return [];
    }
  }
  
  // Clear cache methods
  async clearCache(): Promise<void> {
    await this.cache.clear();
  }
  
  async clearContentTypeCache(contentType: string): Promise<void> {
    const tenantName = this.getCurrentTenant();
    await this.cache.clearCache(`${tenantName}:${contentType}:`, true);
  }
}

// Export singleton instance
export const strapiContent = new StrapiContent();

// Helper function for server-side loading
export async function loadStrapiContent<T extends StrapiDocument>(
  contentType: string,
  locale: string,
  options?: Parameters<StrapiContent['fetchContent']>[2]
): Promise<T[]> {
  const response = await strapiContent.fetchContent<T>(contentType, locale, options);
  return response.data;
}

// Helper function for handling locale fallback
export async function loadContentWithFallback<T extends StrapiDocument>(
  contentType: string,
  locale: string,
  fallbackLocale: string = 'en',
  options?: Parameters<StrapiContent['fetchContent']>[2]
): Promise<T[]> {
  // Try primary locale first
  let response = await strapiContent.fetchContent<T>(contentType, locale, options);
  
  // If no content found, try fallback locale
  if (response.data.length === 0 && locale !== fallbackLocale) {
    console.log(`No ${contentType} found for locale ${locale}, falling back to ${fallbackLocale}`);
    response = await strapiContent.fetchContent<T>(contentType, fallbackLocale, options);
  }
  
  return response.data;
}

// Helper function for loading single type content
export async function loadSingleType<T extends StrapiDocument>(
  singleType: string,
  locale: string,
  options?: Parameters<StrapiContent['fetchSingleType']>[2]
): Promise<T | null> {
  return await strapiContent.fetchSingleType<T>(singleType, locale, options);
}