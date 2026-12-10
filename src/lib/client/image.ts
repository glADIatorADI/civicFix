"use client";
// Browser-side photo handling. The original photo never leaves the phone:
// we read its GPS tag, then redraw it on a canvas, which drops all metadata
// (location, device model, owner), and send only that clean, resized JPEG.

export async function readGps(file: File): Promise<{ lat: number; lon: number } | null> {
  try {
    const exifr = (await import("exifr")).default;
    const gps = await exifr.gps(file);
    if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude) && !(gps.latitude === 0 && gps.longitude === 0)) {
      return { lat: +gps.latitude.toFixed(6), lon: +gps.longitude.toFixed(6) };
    }
  } catch {
    /* no EXIF */
  }
  return null;
}

async function draw(file: File, maxSide: number, quality: number): Promise<string> {
  // createImageBitmap respects EXIF orientation in modern browsers.
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL("image/jpeg", quality);
}

/** Clean JPEG for Claude (max 1568 px) + a small thumbnail kept in the phone's storage. */
export async function preparePhoto(file: File): Promise<{ base64: string; thumb: string; preview: string }> {
  const full = await draw(file, 1568, 0.85);
  const thumb = await draw(file, 480, 0.7);
  return { base64: full.split(",")[1], thumb, preview: full };
}
