import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CivicFix: civic complaints that get fixed",
    short_name: "CivicFix",
    description: "Snap a civic problem. An AI agent finds the right office, drafts the complaint and follows up until it's fixed.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f8f5",
    theme_color: "#0b8a5b",
    orientation: "portrait",
    categories: ["utilities", "government"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
