import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { ProviderDiscoveryProfile } from "@/types/providers";

interface ProviderCardProps {
  provider: ProviderDiscoveryProfile;
}

export default function ProviderCard({
  provider,
}: ProviderCardProps) {
  const hasRating =
    Number.isFinite(provider.ratingCached) &&
    provider.reviewCount > 0;

  return (
    <Card variant="default" hoverable>
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="break-words font-heading text-lg font-bold text-foreground">
              {provider.user.name}
            </h3>

            <p className="mt-1 text-sm text-surface-muted-text">
              {provider.category.name}
            </p>
          </div>

          <Badge variant="info">
            {provider.category.name}
          </Badge>
        </div>

        <p className="text-sm leading-6 text-surface-muted-text">
          {provider.bio?.trim()
            ? provider.bio
            : "This provider has not added a description yet."}
        </p>

        <div className="mt-auto border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-surface-muted-text">
              Service radius
            </span>

            <span className="font-semibold text-foreground">
              {provider.serviceRadiusKm} km
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-surface-muted-text">
              Customer rating
            </span>

            <span className="font-semibold text-foreground">
              {hasRating
                ? `${provider.ratingCached.toFixed(1)} / 5 (${provider.reviewCount} reviews)`
                : "No reviews yet"}
            </span>
          </div>

          {typeof provider.distanceKm === "number" && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-surface-muted-text">
                Distance
              </span>

              <span className="font-semibold text-foreground">
                {provider.distanceKm.toFixed(1)} km
              </span>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}