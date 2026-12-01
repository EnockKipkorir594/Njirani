
export interface ProviderDiscoveryProfile {
    id: string;
    userId: string;
    categoryId: string;
    bio: string | null;
    serviceRadiusKm: number;
    availability: unknown | null;
    ratingCached: number;
    reviewCount: number;
    createdAt: string;
    updatedAt: string;
  
    user: {
      id: string;
      name: string;
    };
  
    category: {
      id: string;
      name: string;
      slug: string;
    };
  
    distanceKm?: number;
  }
  
  export interface ProviderDiscoveryMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }
  
  export interface ProviderDiscoveryResponse {
    success: boolean;
    data?: ProviderDiscoveryProfile[];
    message: string;
    meta?: ProviderDiscoveryMeta;
    error?: {
      code: string;
      message: string;
      details?: unknown;
    };
  }

  export interface ProviderServiceCategory {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
  }
  
  export interface ProviderCategoriesResponse {
    success: boolean;
    data?: ProviderServiceCategory[];
    message: string;
    error?: {
      code: string;
      message: string;
      details?: unknown;
    };
  }
  