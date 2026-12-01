
import { NextResponse } from "next/server";

const ALLOWED_SORT_OPTIONS = ["newest", "rating", "distance"] as const;

type SortOption = (typeof ALLOWED_SORT_OPTIONS)[number];

function isValidNumber(value: string): boolean {
  return value.trim() !== "" && Number.isFinite(Number(value));
}

function isValidPositiveInteger(value: string): boolean {
  return (
    /^[1-9]\d*$/.test(value) &&
    Number.isSafeInteger(Number(value))
  );
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const params = requestUrl.searchParams;

  const pageParam = params.get("page") ?? "1";
  const limitParam = params.get("limit") ?? "20";
  const sortBy = params.get("sortBy") ?? "newest";

  const categoryId = params.get("categoryId");
  const categorySlug = params.get("categorySlug");
  const search = params.get("search");
  const latParam = params.get("lat");
  const lngParam = params.get("lng");
  const radiusKmParam = params.get("radiusKm");

  if (
    !isValidPositiveInteger(pageParam) ||
    !isValidPositiveInteger(limitParam) ||
    Number(limitParam) > 50
  )  {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid pagination parameters.",
      },
      { status: 400 },
    );
  }

  if (
    !ALLOWED_SORT_OPTIONS.includes(sortBy as SortOption)
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid sorting option.",
      },
      { status: 400 },
    );
  }

  if (categoryId && !isValidUuid(categoryId)) {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid category ID.",
      },
      { status: 400 },
    );
  }

  if (categorySlug && categorySlug.trim().length === 0) {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid category slug.",
      },
      { status: 400 },
    );
  }

  if (search && search.length > 100) {
    return NextResponse.json(
      {
        success: false,
        message: "Search query is too long.",
      },
      { status: 400 },
    );
  }

  if (
    (latParam !== null && lngParam === null) ||
    (latParam === null && lngParam !== null)
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Latitude and longitude must be provided together.",
      },
      { status: 400 },
    );
  }

  if (latParam !== null && lngParam !== null) {
    if (
      !isValidNumber(latParam) ||
      !isValidNumber(lngParam) ||
      Number(latParam) < -90 ||
      Number(latParam) > 90 ||
      Number(lngParam) < -180 ||
      Number(lngParam) > 180
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid geographical coordinates.",
        },
        { status: 400 },
      );
    }
  }

  if (sortBy === "distance" && (latParam === null || lngParam === null)) {
    return NextResponse.json(
      {
        success: false,
        message: "Distance sorting requires geographical coordinates.",
      },
      { status: 400 },
    );
  }

  if (radiusKmParam !== null) {
    if (
      !isValidNumber(radiusKmParam) ||
      Number(radiusKmParam) < 1 ||
      Number(radiusKmParam) > 25
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Radius must be between 1 and 25 kilometers.",
        },
        { status: 400 },
      );
    }
  }

  const backendUrl =
    process.env.BACKEND_URL ?? "http://localhost:3000";

  const backendQuery = new URLSearchParams({
    page: pageParam,
    limit: limitParam,
    sortBy,
  });

  if (categoryId) {
    backendQuery.set("categoryId", categoryId);
  }

  if (categorySlug) {
    backendQuery.set("categorySlug", categorySlug);
  }

  if (search) {
    backendQuery.set("search", search);
  }

  if (latParam !== null && lngParam !== null) {
    backendQuery.set("lat", latParam);
    backendQuery.set("lng", lngParam);
  }

  if (radiusKmParam !== null) {
    backendQuery.set("radiusKm", radiusKmParam);
  }

  try {
    const response = await fetch(
      `${backendUrl}/api/providers/list?${backendQuery.toString()}`,
      { cache: "no-store" },
    );

    const responseText = await response.text();

    let responseBody: unknown;

    try {
      responseBody = JSON.parse(responseText);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "The server returned an unexpected response.",
        },
        { status: 502 },
      );
    }

    return NextResponse.json(responseBody, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Unable to load providers. Please try again.",
      },
      { status: 502 },
    );
  }
}
