import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "./firebase";

const maximumImageBytes = 2 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function uploadProfileImage(user, image) {
  if (!storage) {
    throw new Error("Profile image storage is not configured.");
  }
  if (!image || !allowedImageTypes.has(image.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP profile image.");
  }

  const imageData = image.uri
    ? await (await fetch(image.uri)).blob()
    : image;
  if (imageData.size > maximumImageBytes) {
    throw new Error("Profile images must be 2 MB or smaller.");
  }

  const imageRef = ref(storage, `profile-images/${user.uid}/avatar`);
  await uploadBytes(imageRef, imageData, { contentType: image.type });
  return getDownloadURL(imageRef);
}
