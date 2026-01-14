
// FIX: Define and export all necessary types for the application.

export type Page = 'home' | 'general-product' | 'asset' | 'fashion' | 'history' | 'property' | 'service' | 'ugc-x';

// FIX: Add ApiKey type to support API key management in settings.
export interface ApiKey {
  id?: number;
  name: string;
  key: string;
  createdAt: string;
}

export interface SeoContent {
  judul_clickbait: string;
  tiktok: {
    deskripsi: string;
    tagar: string;
  };
  shopee: {
    deskripsi: string;
    tagar: string;
  };
  reels_youtube: {
    deskripsi: string;
    tagar: string;
  };
  facebook_pro: {
    deskripsi: string;
    tagar: string;
  };
  whatsapp: {
    deskripsi: string;
    tagar: string;
  };
}

export interface Avatar {
  id?: number;
  name: string;
  imageBase64: string;
  gender?: 'Pria' | 'Wanita';
}

export interface Product {
  id?: number;
  name: string;
  description: string;
  imageBase64: string;
}

export interface Location {
  id?: number;
  name: string;
  imageBase64: string;
}

export interface Place {
  id?: number;
  name: string;
  description: string;
  imageExterior: string;
  imageInterior: string;
  imageBest: string;
}

export interface Service {
  id?: number;
  name: string;
  description: string;
  logoImageBase64?: string;
  createdAt: string;
}

export interface Scene {
  sceneNumber: number;
  description: string;
  script: string;
  image: string;
  placeImageType?: 'exterior' | 'interior' | 'best'; // New field for smart place ads
  veoPrompts?: { promptA: string; promptB: string };
  isRegenerating?: boolean;
  video1Url?: string;
  video2Url?: string;
  isGeneratingVideo1?: boolean;
  isGeneratingVideo2?: boolean;
  video1Error?: string;
  video2Error?: string;
  // New VEO 3 fields
  veo3VideoUrl?: string;
  isGeneratingVeo3Video?: boolean;
  veo3VideoError?: string;
}

export interface UgcXScene {
    sceneNo: number;
    duration: number;
    visual: string;
    audio: string;
    shotType: string;
    image?: string;
    isGeneratingImage?: boolean;
    veoPrompt?: string;
    videoUrl?: string;
    isGeneratingVideo?: boolean;
    videoError?: string;
}

export interface Project {
  id?: number;
  avatarId: number;
  productId: number; // Can be product or location or service ID
  avatarName: string;
  productName: string; // Can be product or location or service name
  storyboard: Scene[];
  ugcXStoryboard?: UgcXScene[];
  createdAt: string;
  seoContent?: SeoContent;
  type?: 'general' | 'property' | 'service' | 'ugc-x';
}

export interface FashionHistoryItem {
    id?: number;
    type: 'tryon' | 'pose';
    inputImage1: string;
    inputImage2?: string;
    outputImage: string;
    createdAt: string;
    veoPrompt?: string;
    seoContent?: SeoContent;
    batchId?: string;
    videoUrl?: string;
}

export interface TTSHistoryItem {
    id?: number;
    text: string;
    voice: string;
    style: string;
    audioBase64: string;
    createdAt: string;
    speakingRate?: number;
}

// Aspect ratio keys for the new image service
export type ImageAspectRatioKey = 'SQUARE' | 'PORTRAIT' | 'LANDSCAPE' | 'TALL' | 'WIDE';

// Custom error for authentication issues
export class ImageGenerationAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageGenerationAuthError';
  }
}

// For VEO 3 video generation
export type VideoAspectRatio = '16:9' | '9:16';

export interface VideoHistoryItem {
    id: string;
    prompt: string;
    videoUrl: string;
    aspectRatio: VideoAspectRatio;
    seed: string;
    timestamp: number;
    sourceImageData?: string;
}

export interface MediaIdCacheItem {
  hash: string;
  mediaId: string;
  timestamp: number;
}
