import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/schools", "/compare", "/methodology", "/about"],
        disallow: [
          "/api/",
          "/admin",
          "/dashboard",
          "/applications",
          "/essays",
          "/documents",
          "/settings",
          "/profile",
          "/saved",
          "/deadlines",
          "/costs",
          "/advisor",
          "/recommenders",
        ],
      },
    ],
  };
}
