import { storage, auth, db } from "@/lib/firebase";
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
  listAll,
  getMetadata,
  type StorageReference,
  type UploadMetadata,
} from "firebase/storage";
import { doc, setDoc, getDoc } from "firebase/firestore";

export type FileCategory = "IMAGE" | "VIDEO" | "DOCUMENT" | "ALL";

export interface StorageUploadOptions {
  companyId?: string;
  userId?: string;
  categoryFolder?: "brand" | "facilities" | "contacts" | "offerings" | "documents" | "properties" | "general";
  subFolder?: string;
  customFileName?: string;
  fileRole?: string;
  metadata?: Record<string, string>;
  onProgress?: (progressPercent: number) => void;
}

export interface StorageUploadResult {
  url: string;
  storagePath: string;
  fileName: string;
  originalName: string;
  sizeBytes: number;
  contentType: string;
  uploadedAt: string;
  entityId?: string;
  category?: string;
}

export interface StorageListedFile {
  name: string;
  fullPath: string;
  url: string;
  size: number;
  contentType: string;
  timeCreated: string;
  updated: string;
}

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "image/jpg",
];

export const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-msvideo",
];

export const ALLOWED_DOCUMENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
];

/**
 * Validates a file before upload
 */
export function validateStorageFile(
  file: File,
  category: FileCategory = "ALL",
  maxSizeBytes?: number
): FileValidationResult {
  const fileType = file.type.toLowerCase();
  const fileName = file.name.toLowerCase();

  // Size limit check (if maxSizeBytes <= 1024, treat it as megabytes for convenience)
  const normalizedMaxBytes =
    maxSizeBytes !== undefined
      ? maxSizeBytes <= 1024
        ? maxSizeBytes * 1024 * 1024
        : maxSizeBytes
      : undefined;
  const maxLimit = normalizedMaxBytes || (category === "VIDEO" ? 100 * 1024 * 1024 : 25 * 1024 * 1024);
  if (file.size > maxLimit) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    const limitMb = (maxLimit / (1024 * 1024)).toFixed(0);
    return {
      valid: false,
      error: `File size (${sizeMb} MB) exceeds maximum allowed limit of ${limitMb} MB.`,
    };
  }

  // Type check
  if (category === "IMAGE") {
    const isImageExt = /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(fileName);
    if (!ALLOWED_IMAGE_TYPES.includes(fileType) && !isImageExt) {
      return {
        valid: false,
        error: "Unsupported image format. Allowed formats: JPG, PNG, WEBP, GIF, SVG.",
      };
    }
  } else if (category === "VIDEO") {
    const isVideoExt = /\.(mp4|webm|mov|avi)$/i.test(fileName);
    if (!ALLOWED_VIDEO_TYPES.includes(fileType) && !isVideoExt) {
      return {
        valid: false,
        error: "Unsupported video format. Allowed formats: MP4, WebM, MOV, AVI.",
      };
    }
  } else if (category === "DOCUMENT") {
    const isDocExt = /\.(pdf|doc|docx|xls|xlsx|csv|txt)$/i.test(fileName);
    if (!ALLOWED_DOCUMENT_TYPES.includes(fileType) && !isDocExt) {
      return {
        valid: false,
        error: "Unsupported document format. Allowed formats: PDF, DOC, DOCX, XLS, XLSX, CSV, TXT.",
      };
    }
  }

  return { valid: true };
}

/**
 * Builds a deterministic, tenant-isolated storage path
 */
export function buildStoragePath(options: StorageUploadOptions, originalFileName: string): string {
  const sanitizedName = originalFileName.replace(/[^a-zA-Z0-9.-]/g, "_");
  const uniquePrefix = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const finalFileName = options.customFileName || `${uniquePrefix}_${sanitizedName}`;

  if (options.companyId) {
    const folder = options.categoryFolder || "general";
    if (options.subFolder) {
      return `companies/${options.companyId}/${folder}/${options.subFolder}/${finalFileName}`;
    }
    return `companies/${options.companyId}/${folder}/${finalFileName}`;
  }

  if (options.userId) {
    const folder = options.categoryFolder || "profile";
    return `users/${options.userId}/${folder}/${finalFileName}`;
  }

  return `media/${options.categoryFolder || "general"}/${finalFileName}`;
}

/**
 * Creates a Firestore-safe Data URL for an image file (resizing on canvas if needed so it stays well under 1MB).
 * For non-image files (e.g. PDFs) that exceed 600KB when Storage CORS falls back, chunks the Data URL into Firestore.
 */
async function createFirestoreSafeDataUrl(file: File, maxDimension: number = 800): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });

  // For non-image files (like PDFs or Office documents)
  if (!file.type.startsWith("image/")) {
    if (rawDataUrl.length <= 600 * 1024) {
      return rawDataUrl;
    }
    // Store larger PDF/document in 600KB chunks inside Firestore mediaBlobs collection
    const blobId = `blob_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const chunkSize = 600 * 1024;
    const totalChunks = Math.ceil(rawDataUrl.length / chunkSize);

    for (let i = 0; i < totalChunks; i++) {
      const slice = rawDataUrl.slice(i * chunkSize, (i + 1) * chunkSize);
      await setDoc(doc(db, "mediaBlobs", blobId, "chunks", String(i)), {
        index: i,
        data: slice,
      });
    }

    await setDoc(doc(db, "mediaBlobs", blobId), {
      id: blobId,
      fileName: file.name,
      contentType: file.type || "application/pdf",
      sizeBytes: file.size,
      totalChunks,
      createdAt: new Date().toISOString(),
    });

    return `firestore-blob://${blobId}`;
  }

  // If SVG or already compact (< 140 KB), return directly
  if (
    typeof window === "undefined" ||
    file.type === "image/svg+xml" ||
    rawDataUrl.length < 140 * 1024
  ) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let width = img.width || maxDimension;
        let height = img.height || maxDimension;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/webp", 0.8);
        if (compressed && compressed.startsWith("data:image/") && compressed.length < rawDataUrl.length) {
          resolve(compressed);
        } else {
          const jpegUrl = canvas.toDataURL("image/jpeg", 0.8);
          resolve(jpegUrl.length < rawDataUrl.length ? jpegUrl : rawDataUrl);
        }
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

/**
 * Opens or downloads a file URL (supports standard https:// URLs, data: URLs, and firestore-blob:// chunked documents).
 */
export async function openOrDownloadStorageUrl(url: string, fileName?: string): Promise<void> {
  if (!url) return;

  try {
    let resolvedDataUrl = url;

    if (url.startsWith("firestore-blob://")) {
      const blobId = url.replace("firestore-blob://", "").trim();
      const metaSnap = await getDoc(doc(db, "mediaBlobs", blobId));
      if (!metaSnap.exists()) {
        throw new Error("Document not found in Firebase.");
      }
      const meta = metaSnap.data();
      const totalChunks = Number(meta.totalChunks || 0);
      const parts: string[] = [];
      for (let i = 0; i < totalChunks; i++) {
        const chunkSnap = await getDoc(doc(db, "mediaBlobs", blobId, "chunks", String(i)));
        if (chunkSnap.exists()) {
          parts.push(chunkSnap.data().data || "");
        }
      }
      resolvedDataUrl = parts.join("");
    }

    if (resolvedDataUrl.startsWith("data:")) {
      const res = await fetch(resolvedDataUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
      if (!win) {
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = fileName || "document.pdf";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      return;
    }

    window.open(resolvedDataUrl, "_blank", "noopener,noreferrer");
  } catch (err) {
    console.error("[StorageService] Failed to open document:", err);
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

/**
 * Compresses large raster images (>350KB) on the client before uploading to Firebase Storage
 * so product/company images load in milliseconds instead of multi-megabyte uncompressed PNGs.
 */
async function optimizeImageFileBeforeUpload(file: File, isLogo: boolean = false): Promise<File> {
  if (
    typeof window === "undefined" ||
    !file.type.startsWith("image/") ||
    file.type === "image/svg+xml" ||
    file.type === "image/gif" ||
    file.size <= 350 * 1024
  ) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const maxDimension = isLogo ? 600 : 1600;
        let width = img.width || maxDimension;
        let height = img.height || maxDimension;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = isLogo ? "image/webp" : "image/jpeg";
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size < file.size * 0.85) {
              const optimizedFile = new File([blob], file.name, {
                type: outputMime,
                lastModified: Date.now(),
              });
              resolve(optimizedFile);
            } else {
              resolve(file);
            }
          },
          outputMime,
          0.84
        );
      } catch {
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

/**
 * Upload a File directly to Firebase Storage with progress tracking and return full metadata and download URL.
 */
export async function uploadFileToStorage(
  rawFile: File,
  options: StorageUploadOptions
): Promise<StorageUploadResult> {
  const isLogo = Boolean(options.fileRole?.toLowerCase().includes("logo"));
  const file = await optimizeImageFileBeforeUpload(rawFile, isLogo);
  const storagePath = buildStoragePath(options, file.name);
  const storageRef = ref(storage, storagePath);

  const customMeta: Record<string, string> = {
    originalName: file.name,
    uploadedAt: new Date().toISOString(),
    ...(options.companyId ? { companyId: options.companyId } : {}),
    ...(options.userId ? { userId: options.userId } : {}),
    ...(options.fileRole ? { fileRole: options.fileRole } : {}),
    ...(options.metadata || {}),
  };

  const uploadMetadata: UploadMetadata = {
    contentType: file.type || "application/octet-stream",
    cacheControl: "public, max-age=31536000, immutable",
    customMetadata: customMeta,
  };

  try {
    // Limit retry stalls so fallback happens quickly if Storage CORS/rules block direct browser upload
    storage.maxUploadRetryTime = 5000;
  } catch {}

  const uploadTask = uploadBytesResumable(storageRef, file, uploadMetadata);

  return new Promise<StorageUploadResult>((resolve, reject) => {
    let settled = false;
    let hasProgressed = false;

    const fallbackToDataUrl = async (reason?: string) => {
      if (settled) return;
      settled = true;
      try {
        uploadTask.cancel();
      } catch {}
      if (reason) {
        console.warn(`[StorageService] ${reason}. Falling back to Firestore-safe data URL.`);
      }
      try {
        const maxDim = options.fileRole?.includes("logo") ? 512 : 1024;
        const dataUrl = await createFirestoreSafeDataUrl(file, maxDim);
        if (options.onProgress) {
          options.onProgress(100);
        }
        resolve({
          url: dataUrl,
          storagePath,
          fileName: file.name,
          originalName: file.name,
          sizeBytes: file.size,
          contentType: file.type || "application/octet-stream",
          uploadedAt: new Date().toISOString(),
          entityId: options.companyId || options.userId,
          category: options.categoryFolder,
        });
      } catch (err: any) {
        reject(new Error(`Upload failed: ${err?.message || reason || "Unknown error"}`));
      }
    };

    // Guard timer: if 0 bytes transferred after 12s (e.g., CORS preflight blocked), fallback immediately
    const stallTimer = setTimeout(() => {
      if (!settled && !hasProgressed) {
        fallbackToDataUrl("Firebase Storage upload stalled at 0%");
      }
    }, 12000);

    uploadTask.on(
      "state_changed",
      (snapshot) => {
        if (snapshot.bytesTransferred > 0) {
          hasProgressed = true;
        }
        if (snapshot.totalBytes > 0) {
          const percent = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          if (options.onProgress) {
            options.onProgress(percent);
          }
        }
      },
      async (error) => {
        clearTimeout(stallTimer);
        await fallbackToDataUrl(
          `Firebase Storage upload note (${error.code || "unknown"}): ${error.message}`
        );
      },
      async () => {
        clearTimeout(stallTimer);
        if (settled) return;
        try {
          const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
          if (settled) return;
          settled = true;
          if (options.onProgress) {
            options.onProgress(100);
          }

          resolve({
            url: downloadUrl,
            storagePath,
            fileName: file.name,
            originalName: file.name,
            sizeBytes: file.size,
            contentType: file.type || "application/octet-stream",
            uploadedAt: new Date().toISOString(),
            entityId: options.companyId || options.userId,
            category: options.categoryFolder,
          });
        } catch (urlError: any) {
          await fallbackToDataUrl(`Failed to retrieve download URL: ${urlError?.message}`);
        }
      }
    );
  });
}

/**
 * Converts a Base64 data URL to a Blob and uploads it to Firebase Storage.
 */
export async function uploadDataUrlToStorage(
  dataUrl: string,
  options: StorageUploadOptions,
  fallbackFileName: string = "uploaded_image.png"
): Promise<StorageUploadResult> {
  if (!dataUrl.startsWith("data:")) {
    // Already a remote URL
    return {
      url: dataUrl,
      storagePath: "",
      fileName: fallbackFileName,
      originalName: fallbackFileName,
      sizeBytes: 0,
      contentType: "image/png",
      uploadedAt: new Date().toISOString(),
    };
  }

  // Parse data URL
  const parts = dataUrl.split(",");
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mimeType = mimeMatch ? mimeMatch[1] : "image/png";
  const binaryStr = atob(parts[1]);
  const len = binaryStr.length;
  const u8arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    u8arr[i] = binaryStr.charCodeAt(i);
  }
  const blob = new Blob([u8arr], { type: mimeType });
  const file = new File([blob], fallbackFileName, { type: mimeType });

  return uploadFileToStorage(file, options);
}

/**
 * Safely delete a file from Firebase Storage.
 */
export async function deleteFileFromStorage(storagePathOrUrl: string): Promise<boolean> {
  if (!storagePathOrUrl) return false;

  try {
    let fileRef: StorageReference;

    if (storagePathOrUrl.startsWith("http://") || storagePathOrUrl.startsWith("https://")) {
      try {
        fileRef = ref(storage, storagePathOrUrl);
      } catch {
        return false;
      }
    } else {
      fileRef = ref(storage, storagePathOrUrl);
    }

    await deleteObject(fileRef);
    return true;
  } catch (err: any) {
    if (err?.code === "storage/object-not-found") {
      return true;
    }
    console.warn("[StorageService] Could not delete file from Firebase Storage:", err?.message || err);
    return false;
  }
}

/**
 * List all files in a specific Storage folder along with metadata and download URLs.
 */
export async function listFilesFromStorage(folderPath: string): Promise<StorageListedFile[]> {
  try {
    const folderRef = ref(storage, folderPath);
    const result = await listAll(folderRef);

    const items = await Promise.all(
      result.items.map(async (itemRef) => {
        try {
          const [url, metadata] = await Promise.all([
            getDownloadURL(itemRef),
            getMetadata(itemRef),
          ]);

          return {
            name: itemRef.name,
            fullPath: itemRef.fullPath,
            url,
            size: metadata.size || 0,
            contentType: metadata.contentType || "application/octet-stream",
            timeCreated: metadata.timeCreated || new Date().toISOString(),
            updated: metadata.updated || new Date().toISOString(),
          };
        } catch {
          return null;
        }
      })
    );

    return items.filter(Boolean) as StorageListedFile[];
  } catch (err) {
    console.warn(`[StorageService] listFilesFromStorage error on '${folderPath}':`, err);
    return [];
  }
}
