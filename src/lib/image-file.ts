export interface JpegLimits {
  maxSide: number;
  maxBytes: number;
  /** Keep only the middle square. */
  square?: boolean;
}

/**
 * Redraws a picture someone picked as a JPEG small enough to send with a form.
 * Redrawing also leaves behind what the camera wrote into the file, such as
 * where the photo was taken. Browser only.
 */
export async function toJpeg(file: File, { maxSide, maxBytes, square = false }: JpegLimits): Promise<Blob> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG, or WebP image.");
  }
  if (file.size > 12 * 1024 * 1024) throw new Error("Choose an image smaller than 12 MB.");

  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const [width, height] = square ? [side, side] : [bitmap.width, bitmap.height];
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("This image could not be prepared. Try another image.");
  }
  // JPEG has no transparency; without this, see-through parts turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, (bitmap.width - width) / 2, (bitmap.height - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error("This image could not be prepared. Try another image.")),
      "image/jpeg",
      0.82,
    );
  });
  if (blob.size > maxBytes) throw new Error("This image is still too large after resizing. Choose a smaller image.");
  return blob;
}

/** The same, as a data URL for a hidden form field. */
export async function toJpegDataUrl(file: File, limits: JpegLimits): Promise<string> {
  const blob = await toJpeg(file, limits);
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("This image could not be read."));
    reader.onerror = () => reject(new Error("This image could not be read."));
    reader.readAsDataURL(blob);
  });
}
