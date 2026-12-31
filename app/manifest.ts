import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ready2Drive PEI",
    short_name: "Ready2Drive",
    description:
      "Professional driving lessons and structured online driving courses in Prince Edward Island.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f9fd",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/favicon-96x96.png",
        sizes: "96x96",
        type: "image/png",
      },
    ],
  };
}
