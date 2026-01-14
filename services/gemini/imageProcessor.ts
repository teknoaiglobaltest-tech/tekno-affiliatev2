import { ImageAspectRatioKey, ImageGenerationAuthError, MediaIdCacheItem } from "../../types";
import { dbService } from '../db';

// Map internal aspect ratio keys to the API's expected enum strings
const ASPECT_RATIO_MAP: Record<ImageAspectRatioKey, string> = {
    SQUARE: 'IMAGE_ASPECT_RATIO_SQUARE',
    PORTRAIT: 'IMAGE_ASPECT_RATIO_PORTRAIT',
    LANDSCAPE: 'IMAGE_ASPECT_RATIO_LANDSCAPE',
    TALL: 'IMAGE_ASPECT_RATIO_PORTRAIT', // Fallback to portrait if tall not explicitly supported
    WIDE: 'IMAGE_ASPECT_RATIO_LANDSCAPE'   // Fallback to landscape
};

const simpleHash = (str: string) => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash |= 0; // Convert to 32bit integer
    }
    return String(hash);
};

export const uploadImage = async (dataUrl: string, token: string, forceUpload = false): Promise<string> => {
    const imageHash = simpleHash(dataUrl);

    if (!forceUpload) {
        try {
            const cachedItem = await dbService.getMediaId(imageHash);
            // Cache for 1 hour
            if (cachedItem && (Date.now() - cachedItem.timestamp < 3600 * 1000)) {
                console.log("Using cached mediaId:", cachedItem.mediaId);
                return cachedItem.mediaId;
            }
        } catch (e) {
            console.warn("Failed to check mediaId cache:", e);
        }
    }
    
    console.log(forceUpload ? "Forcing re-upload..." : "No valid cache found. Uploading image...");
    
    try {
        const parts = dataUrl.split(',');
        if (parts.length < 2) {
             throw new Error("Invalid Data URL format");
        }
        const base64Data = parts[1];
        const mimeTypePart = parts[0].split(';')[0];
        if (!mimeTypePart.includes(':')) {
             throw new Error("Invalid MIME type in Data URL");
        }
        const mimeType = mimeTypePart.split(':')[1];
        
        const payload = {
            clientContext: { sessionId: crypto.randomUUID(), tool: "ASSET_MANAGER" },
            imageInput: { isUserUploaded: true, mimeType: mimeType, rawImageBytes: base64Data }
        };

        const response = await fetch('https://aisandbox-pa.googleapis.com/v1:uploadUserImage', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (response.status === 401 || response.status === 403) {
            window.dispatchEvent(new Event('auth-error'));
            throw new ImageGenerationAuthError('Authentication failed during image upload.');
        }

        if (!response.ok) {
            const errorText = await response.text();
            // Heuristic: 400 often indicates a policy / bad request error from the API side for uploads.
            if (response.status === 400 || errorText.toLowerCase().includes("policy") || errorText.toLowerCase().includes("safety")) {
                 throw new Error("POLICY_VIOLATION");
            }
            throw new Error(`Upload failed: ${response.status}. ${errorText}`);
        }

        const data: any = await response.json();
        
        // ROBUST EXTRACTION based on various API response formats
        let extractedMediaId: string | undefined = undefined;

        // Check for nested mediaGenerationId (common in new endpoints)
        if (data.mediaGenerationId) {
            if (typeof data.mediaGenerationId === 'string') {
                extractedMediaId = data.mediaGenerationId;
            } else if (data.mediaGenerationId?.mediaGenerationId) {
                extractedMediaId = data.mediaGenerationId.mediaGenerationId;
            }
        }

        // Fallbacks for other known structures
        if (!extractedMediaId) extractedMediaId = data.mediaId;
        if (!extractedMediaId) extractedMediaId = data.userImage?.mediaId;
        if (!extractedMediaId) extractedMediaId = data.image?.mediaId;

        if (!extractedMediaId) {
            console.error("Unexpected upload response structure:", data);
            throw new Error("Could not find mediaId in the upload response.");
        }
        
         try {
            await dbService.saveMediaId({
                hash: imageHash,
                mediaId: extractedMediaId,
                timestamp: Date.now()
            });
            console.log("Saved new mediaId to cache:", extractedMediaId);
        } catch (e) {
            console.warn("Failed to save mediaId to cache:", e);
        }

        return extractedMediaId;
    } catch (error) {
        console.error("Error in uploadImage:", error);
        throw error;
    }
};

export const generateImageFromImage = async (mediaIds: string[], prompt: string, aspectRatio: ImageAspectRatioKey, token: string): Promise<string> => {
    const referenceImages = mediaIds.map(id => ({ mediaId: id }));
    const apiAspectRatio = ASPECT_RATIO_MAP[aspectRatio] || 'IMAGE_ASPECT_RATIO_SQUARE';

    const payload = {
        aspectRatio: apiAspectRatio,
        clientContext: {
            sessionId: crypto.randomUUID(),
            tool: "PINHOLE",
            projectId: "936c0440-9e71-47ce-a098-0bcc6c96f39b" 
        },
        modelInput: { modelNameType: "GEM_PIX" },
        userInput: {
            candidatesCount: 1,
            seed: Math.floor(Math.random() * 100000),
            prompts: [prompt],
            referenceImageInput: {
                referenceImages: referenceImages
            }
        }
    };

    try {
        const response = await fetch('https://aisandbox-pa.googleapis.com/v1:runImageFx', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (response.status === 401 || response.status === 403) {
            window.dispatchEvent(new Event('auth-error'));
            throw new ImageGenerationAuthError('Authentication failed during image generation.');
        }

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Generation failed: ${response.status}. ${errorText}`);
        }
        
        const data = await response.json();
        let image: string | undefined;

        // Try to find the image in various possible response structures
        if (Array.isArray(data?.imagePanels) && data.imagePanels[0]?.generatedImages?.length > 0) {
            image = data.imagePanels[0].generatedImages[0].encodedImage;
        } 
        else if (Array.isArray(data?.predictions) && data.predictions.length > 0) {
            image = data.predictions[0]?.bytesBase64Encoded;
        } 
        else if (Array.isArray(data?.generatedImages) && data.generatedImages.length > 0) {
            const imgData = data.generatedImages[0];
            image = imgData.image?.imageBytes || imgData.imageBytes;
        }

        if (image) {
            return image;
        } else {
            console.warn("Async generation response or empty result:", data);
            throw new Error('Image generation did not return an image.');
        }
    } catch (error) {
        console.error("Error in generateImageFromImage:", error);
        throw error;
    }
};


interface GenerateImagesParams {
    prompt: string;
    aspectRatio: ImageAspectRatioKey;
    seed?: string;
    token: string;
    candidatesCount?: number;
}

export const generateImagesFromText = async ({ 
    prompt, 
    aspectRatio, 
    seed, 
    token,
    candidatesCount = 1,
}: GenerateImagesParams): Promise<string[]> => {
    
    const parsedSeed = seed && seed.trim() && !isNaN(parseInt(seed)) 
        ? parseInt(seed, 10) 
        : Math.floor(Math.random() * 1000000);
        
    const apiAspectRatio = ASPECT_RATIO_MAP[aspectRatio] || 'IMAGE_ASPECT_RATIO_SQUARE';

    const payload = {
        aspectRatio: apiAspectRatio,
        clientContext: {
            sessionId: `;${Date.now()}`, 
            tool: "PINHOLE",
            projectId: "eeebbf69-2115-4cad-a52b-726a38b1b835"
        },
        modelInput: { modelNameType: "IMAGEN_3_5" },
        userInput: {
            candidatesCount: candidatesCount,
            seed: parsedSeed,
            prompts: [prompt],
            referenceImageInput: { referenceImages: [] }
        }
    };

    try {
        const response = await fetch('https://aisandbox-pa.googleapis.com/v1:runImageFx', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });
        
        if (response.status === 401 || response.status === 403) {
            window.dispatchEvent(new Event('auth-error'));
            throw new ImageGenerationAuthError('Authentication failed. Please check your Bearer Token.');
        }

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Generation failed: ${response.status}. ${errorText}`);
        }
        
        const data = await response.json();
        let images: string[] = [];
        
        if (Array.isArray(data?.imagePanels) && data.imagePanels[0]?.generatedImages?.length > 0) {
            images = data.imagePanels[0].generatedImages.map((img: any) => img.encodedImage).filter(Boolean);
        } 
        else if (Array.isArray(data?.predictions) && data.predictions.length > 0) {
            images = data.predictions.map((pred: any) => pred?.bytesBase64Encoded).filter(Boolean);
        } 
        else if (Array.isArray(data?.generatedImages) && data.generatedImages.length > 0) {
            images = data.generatedImages.map((imgData: any) => imgData.image?.imageBytes || imgData.imageBytes).filter(Boolean);
        }

        if (images.length > 0) {
            return images;
        } else {
            console.warn("Async generation response or empty result:", data);
            throw new Error('Image generation did not return any images.');
        }
    } catch (error) {
        console.error("Error in generateImagesFromText:", error);
        throw error;
    }
};