import type { MetadataRoute } from "next";

/**
 * Name and icons for "Add to home screen" on Android; iPhones use
 * apple-icon.png. It opens as an ordinary browser tab, not a standalone app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OneRaise",
    short_name: "OneRaise",
    start_url: "/",
    display: "browser",
    background_color: "#F7F5EF",
    theme_color: "#F7F5EF",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
