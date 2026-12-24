// Phone photos are often larger than an upload may be. This redraws a picture
// as a JPEG of at most 1600 px, which also drops where it was taken. It rejects
// a file the browser cannot read as a picture.
export async function shrinkImage(file: File, longest = 1600): Promise<File> {
  const picture = await createImageBitmap(file);
  try {
    const scale = Math.min(
      1,
      longest / Math.max(picture.width, picture.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas");
    // JPEG has no transparency.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.8),
    );
    if (!blob) throw new Error("No picture");
    return new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } finally {
    picture.close();
  }
}
