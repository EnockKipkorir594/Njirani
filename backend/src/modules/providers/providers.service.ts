import { ProviderInput, UpdateProviderInput} from "./providers.schema.js";
import { Prisma } from "../../generated/prisma/index.js";
import prisma from "../../config/database.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../utils/errors.js";
import {
    findProvidersWithinRadius,
    type NearbyProvider,
} from "../geospatial/geospatial.service.js";

import {
    getCachedProviderSearch,
    setCachedProviderSearch,
    invalidateProviderSearchCache,
    type ProviderSearchCacheFilters,
} from './providers.cache.js';

export async function createProviderProfile(
    userId : string, 
    providerData : ProviderInput
){
    //check if user actually exists using userId
    const user = await prisma.user.findUnique({
        where : {
            id:userId,
        }
    })

    //if user does not exist throw not found error 
    if(!user) {
        throw new NotFoundError('User not found')
    }

    //verify user role if they are a 'PROVIDER'
    if (user.role !== 'PROVIDER'){
        throw new ForbiddenError('Only proiders can create provider profiles')
    }


    //check if the service category exists 
    const category = await prisma.serviceCategory.findUnique({
        where: {
            id : providerData.categoryId
            }
    })
    
    //If category does not exist throw a not found error
    if (!category) {
        throw new NotFoundError('service category not found ')
    }

    //check if provider  profile already exists 
    const existingProfile = await prisma.providerProfile.findUnique({
        where : {
            userId,
        },
    })

    if (existingProfile){
        throw new ConflictError('Provider profile alread exists')
    }



    const createdProfile = await prisma.providerProfile.create({
        data : {
            userId,
            categoryId : providerData.categoryId, 
            bio : providerData.bio,
            serviceRadiusKm: providerData.serviceRadiusKm,
            availability : providerData.availability

        }, 
        include : {
            user : {
                select:{
                    id: true,
                    name: true,
                    role: true
                }
            },
            category: {
                select:{
                    id: true,
                    name: true,
                    slug: true
                },
            },
        },
    });


    await invalidateProviderSearchCache();

    return createdProfile;

}

//Get provider profile by user id using userId
export async function getProviderProfileByUserId(userId: string) {
    const user = await prisma.user.findUnique({
        where: {
            id: userId,
        },
        select: {
            id: true,
            role: true,
        },
    });

    if (!user) {
        throw new NotFoundError('User not found');
    }

    if (user.role !== 'PROVIDER') {
        throw new ForbiddenError(
            'Only providers can access provider profiles',
        );
    }

    return prisma.providerProfile.findUnique({
        where: {
            userId,
        },
        include: {
            user: {
                select: {
                    id: true,
                    name: true,
                    role: true,
                },
            },
            category: {
                select: {
                    id: true,
                    name: true,
                    slug: true,
                },
            },
        },
    });
}


//Update provider profile by user id using userId and provider id
export async function updateProviderProfile(
    userId: string,
    providerId: string,
    providerData: UpdateProviderInput,
) {
    // 1. Verify the authenticated user exists
    const user = await prisma.user.findUnique({
        where: {
            id: userId,
        },
    });

    if (!user) {
        throw new NotFoundError('User not found');
    }

    // 2. Only PROVIDER users can update provider profiles
    if (user.role !== 'PROVIDER') {
        throw new ForbiddenError(
            'Only providers can update provider profiles',
        );
    }

    // 3. Find the provider profile being updated
    const providerProfile = await prisma.providerProfile.findUnique({
        where: {
            id: providerId,
        },
    });

    if (!providerProfile) {
        throw new NotFoundError('Provider profile not found');
    }

    // 4. Verify ownership
    if (providerProfile.userId !== userId) {
        throw new ForbiddenError(
            'You are not allowed to update this provider profile',
        );
    }

    // 5. If categoryId is being changed, verify the category exists
    if (
        providerData.categoryId !== undefined &&
        providerData.categoryId !== providerProfile.categoryId
    ) {
        const category = await prisma.serviceCategory.findUnique({
            where: {
                id: providerData.categoryId,
            },
        });

        if (!category) {
            throw new NotFoundError('Service category not found');
        }
    }

    // 6. Update only the fields supplied by the client
    const updatedProfile = await prisma.providerProfile.update({
        where: {
            id: providerId,
        },
        data: {
            ...(providerData.categoryId !== undefined && {
                categoryId: providerData.categoryId,
            }),
            ...(providerData.bio !== undefined && {
                bio: providerData.bio,
            }),
            ...(providerData.serviceRadiusKm !== undefined && {
                serviceRadiusKm: providerData.serviceRadiusKm,
            }),
            ...(providerData.availability !== undefined && {
                availability: providerData.availability,
            }),
        },
        include: {
            user: {
                select: {
                    id: true,
                    name: true,
                    role: true,
                },
            },
            category: {
                select: {
                    id: true,
                    name: true,
                    slug: true,
                },
            },
        },
    });

    await invalidateProviderSearchCache();

    return updatedProfile;
}


type ProviderSearchFilters = {
    categoryId?: string;
    categorySlug?: string;
    search?: string;
    page?: number;
    limit?: number;
    sortBy?: 'rating' | 'newest' | 'distance';
    lat?: number;
    lng?: number;
    radiusKm?: number;
};

async function queryProviderProfiles(
    filters: ProviderSearchFilters,
) {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(50, Math.max(1, filters.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.ProviderProfileWhereInput = {};

    let nearbyProviders: NearbyProvider[] | undefined;

    // ---------------------------------------------------------
    // 1. GEO FILTERING
    // ---------------------------------------------------------
    if (filters.lat !== undefined && filters.lng !== undefined) {
        nearbyProviders = await findProvidersWithinRadius(
            filters.lat,
            filters.lng,
            filters.radiusKm ?? 5,
        );

        const nearbyProviderIds = nearbyProviders.map(
            (provider) => provider.id,
        );

        where.id = {
            in: nearbyProviderIds,
        };
    }

    // ---------------------------------------------------------
    // 2. CATEGORY FILTERING
    // ---------------------------------------------------------
    if (filters.categoryId) {
        where.categoryId = filters.categoryId;
    }

    if (filters.categorySlug) {
        where.category = {
            slug: filters.categorySlug,
        };
    }

    // ---------------------------------------------------------
    // 3. SEARCH FILTERING
    // ---------------------------------------------------------
    if (filters.search) {
        where.OR = [
            {
                bio: {
                    contains: filters.search,
                    mode: 'insensitive',
                },
            },
            {
                user: {
                    name: {
                        contains: filters.search,
                        mode: 'insensitive',
                    },
                },
            },
        ];
    }

    // ---------------------------------------------------------
    // 4. PROVIDER INCLUDE
    // ---------------------------------------------------------
    const include = {
        user: {
            select: {
                id: true,
                name: true,
            },
        },
        category: {
            select: {
                id: true,
                name: true,
                slug: true,
            },
        },
    };

    // ---------------------------------------------------------
    // 5. DISTANCE SORTING
    // ---------------------------------------------------------
    if (filters.sortBy === 'distance') {
        /*
         * The distance does not exist as a Prisma column.
         * It comes from PostGIS through nearbyProviders.
         *
         * Therefore we cannot use Prisma's orderBy here.
         * Instead:
         *
         * 1. Fetch the matching provider profiles.
         * 2. Build a map by provider ID.
         * 3. Walk through nearbyProviders in its distance order.
         * 4. Attach distanceKm.
         * 5. Apply pagination after sorting.
         */

        const [profiles, total] = await Promise.all([
            prisma.providerProfile.findMany({
                where,
                include,
            }),
            prisma.providerProfile.count({
                where,
            }),
        ]);

        const profilesById = new Map(
            profiles.map((profile) => [profile.id, profile]),
        );

        const orderedProfiles =
            nearbyProviders?.flatMap((nearbyProvider) => {
                const profile = profilesById.get(nearbyProvider.id);

                if (!profile) {
                    return [];
                }

                return [
                    {
                        ...profile,
                        distanceKm: nearbyProvider.distanceKm,
                    },
                ];
            }) ?? [];

        const paginatedProfiles = orderedProfiles.slice(
            skip,
            skip + limit,
        );

        return {
            profiles: paginatedProfiles,
            meta: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    // ---------------------------------------------------------
    // 6. NORMAL SORTING
    // ---------------------------------------------------------

    const orderBy: Prisma.ProviderProfileOrderByWithRelationInput[] =
        filters.sortBy === 'rating'
            ? [
                  { ratingCached: 'desc' },
                  { id: 'asc' },
              ]
            : [
                  { createdAt: 'desc' },
                  { id: 'asc' },
              ];


    const [profiles, total] = await Promise.all([
        prisma.providerProfile.findMany({
            where,
            skip,
            take: limit,
            orderBy,
            include,
        }),
        prisma.providerProfile.count({
            where,
        }),
    ]);

    // ---------------------------------------------------------
    // 7. ATTACH DISTANCE WHEN GEO SEARCH IS USED
    // ---------------------------------------------------------
    const distanceMap = new Map(
        (nearbyProviders ?? []).map((provider) => [
            provider.id,
            provider.distanceKm,
        ]),
    );

    const profilesWithDistance =
        nearbyProviders !== undefined
            ? profiles.map((profile) => ({
                  ...profile,
                  distanceKm: distanceMap.get(profile.id) ?? null,
              }))
            : profiles;

    return {
        profiles: profilesWithDistance,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
}

type ProviderSearchResult = Awaited<
    ReturnType<typeof queryProviderProfiles>
>;

function restoreCachedProfileDates(
    result: ProviderSearchResult,
): ProviderSearchResult {
    return {
        ...result,
        profiles: result.profiles.map((profile) => {
            const serialized = profile as unknown as Record<
                string,
                unknown
            >;

            const reviveDate = (value: unknown): Date | undefined => {
                if (value instanceof Date) {
                    return value;
                }

                if (typeof value === 'string' || typeof value === 'number') {
                    const date = new Date(value);

                    if (!Number.isNaN(date.getTime())) {
                        return date;
                    }
                }

                return undefined;
            };

            const createdAt = reviveDate(serialized.createdAt);
            const updatedAt = reviveDate(serialized.updatedAt);

            return {
                ...profile,
                ...(createdAt ? { createdAt } : {}),
                ...(updatedAt ? { updatedAt } : {}),
            };
        }),
    };
}

export async function listProviderProfiles(
    filters: ProviderSearchFilters,
) {
    const normalizedFilters: ProviderSearchCacheFilters = {
        categoryId: filters.categoryId ?? null,
        categorySlug: filters.categorySlug ?? null,
        search: filters.search ?? null,
        page: Math.max(1, filters.page ?? 1),
        limit: Math.min(50, Math.max(1, filters.limit ?? 20)),
        sortBy: filters.sortBy ?? 'newest',
        lat: filters.lat ?? null,
        lng: filters.lng ?? null,
        radiusKm:
            filters.lat !== undefined && filters.lng !== undefined
                ? filters.radiusKm ?? 5
                : null,
    };

    const cached = await getCachedProviderSearch<ProviderSearchResult>(
        normalizedFilters,
    );

    if (cached.hit && cached.value !== undefined) {
        return restoreCachedProfileDates(cached.value);
    }

  
    const queryFilters: ProviderSearchFilters = {
        ...filters,
        page: normalizedFilters.page,
        limit: normalizedFilters.limit,
        sortBy: normalizedFilters.sortBy,
        radiusKm:
        normalizedFilters.lat !== null &&
        normalizedFilters.lng !== null
            ? normalizedFilters.radiusKm ?? 5
            : undefined,
    };
  
    const result = await queryProviderProfiles(queryFilters);

    await setCachedProviderSearch(
    normalizedFilters,
    cached.generation,
    result,
    );

    return result;
  
}


export async function listServiceCategories() {
    return prisma.serviceCategory.findMany({
        select: {
            id: true,
            name: true,
            slug: true,
            icon: true,
        },
        orderBy: {
            name: 'asc',
        },
    });
}
