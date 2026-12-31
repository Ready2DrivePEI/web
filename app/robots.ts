import type { MetadataRoute } from "next";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://ready2drivepei.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/online-course-info",
          "/lms-course/preview/",
          "/favicon.ico",
          "/favicon-48x48.png",
          "/favicon-96x96.png",
          "/icon-192x192.png",
          "/icon-512x512.png",
          "/apple-touch-icon.png",
          "/icon.svg",
        ],
        disallow: ["/admin", "/api/", "/lms-course/module/", "/lms-course/assessment/"],
      },
    ],
    sitemap: `${SITE_URL.replace(/\/+$/, "")}/sitemap.xml`,
  };
}
