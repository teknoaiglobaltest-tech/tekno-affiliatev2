
import { UgcXScene, Product, Avatar, Location } from "../../types";
import { generateJson } from "../textAi";
import { uploadImage, generateImageFromImage } from "./imageProcessor";
import { getAiClient } from "./aiService";

const UGCX_SYSTEM_PROMPT = `Bertindaklah sebagai Creative Director dan Spesialis Short-Form Video Ads (TikTok, Reels, Shorts). Kamu ahli dalam menciptakan konten yang terlihat organik dan berkonversi tinggi.

Tugas utama adalah membuat Konsep Iklan Video (Storyboard) berdasarkan "IDE", "GAYA KONTEN", dan "FOKUS VISUAL" yang dipilih pengguna.

FOKUS VISUAL (Sangat Penting):
1. 'avatar': Tunjukkan Karakter/Avatar berinteraksi dengan produk. Fokus pada ekspresi dan penggunaan.
2. 'hands': Fokus pada POV (Point of View) tangan manusia yang estetik. Karakter/Wajah tidak terlihat.
3. 'product': Fokus 100% pada keindahan produk (Cinematic B-Roll). Tidak ada bagian tubuh manusia yang terlihat.

PANDUAN:
- Sesuaikan narasi (audio) dan deskripsi visual dengan FOKUS VISUAL yang dipilih.
- Naskah harus natural, menggunakan bahasa manusia sehari-hari (Bahasa Indonesia).

PENTING: Respon HARUS dalam format JSON ARRAY yang valid.
Setiap objek scene memiliki properti:
- sceneNo: number
- duration: number
- visual: string (Deskripsi visual detail: Angle, Pencahayaan, Aksi)
- audio: string (Naskah Voiceover/Dialog)
- shotType: string (POV, B-Roll, Unboxing, dll)`;

export const generateUgcXStoryboard = async (
    concept: string,
    contentType: string,
    visualFocus: string, // 'avatar' | 'hands' | 'product'
    productName?: string
): Promise<UgcXScene[]> => {
    const userPrompt = `
IDE KONSEP: ${concept}
GAYA KONTEN: ${contentType}
FOKUS VISUAL: ${visualFocus === 'avatar' ? 'Tampilkan Avatar/Karakter' : visualFocus === 'hands' ? 'Fokus Tangan (POV)' : 'Hanya Fokus Produk (Tanpa Manusia)'}
NAMA PRODUK: ${productName || 'Produk Umum'}

Hasilkan storyboard lengkap dalam format JSON ARRAY yang konsisten dengan FOKUS VISUAL tersebut.
    `;

    return await generateJson<UgcXScene[]>(UGCX_SYSTEM_PROMPT, userPrompt);
};

export const composeUgcXImage = async (
    sceneVisual: string, 
    shotType: string,
    visualFocus: string, // 'avatar' | 'hands' | 'product'
    token: string, 
    productDataUrl?: string,
    avatarDataUrl?: string, 
    locationDataUrl?: string
): Promise<string> => {
    const mediaIds: string[] = [];
    let styleInstruction = "";

    // Load assets if relevant to focus
    if (visualFocus === 'avatar' && avatarDataUrl) {
        mediaIds.push(await uploadImage(avatarDataUrl, token));
        styleInstruction += "The character MUST have 100% identical likeness to the person in the first image. ";
    }
    
    if (productDataUrl) {
        mediaIds.push(await uploadImage(productDataUrl, token));
        styleInstruction += "The product from the second image must be the primary focus, integrated naturally. ";
    }

    if (locationDataUrl) {
        mediaIds.push(await uploadImage(locationDataUrl, token));
        styleInstruction += "Environment should match the background image provided. ";
    }

    // Strict prompt logic based on visual focus
    let focusPrompt = sceneVisual;
    if (visualFocus === 'hands') {
        focusPrompt += ". CLOSE-UP POV SHOT. Only aesthetic, clean, well-manicured hands are visible interacting with the product. No face, no full body. Focus on touch, texture, and usage.";
    } else if (visualFocus === 'product') {
        focusPrompt += ". CINEMATIC PRODUCT PHOTOGRAPHY. 100% Product focus. NO humans, NO hands, NO body parts. Beautiful studio lighting, macro details, artistic bokeh, extremely professional commerce look.";
    } else if (visualFocus === 'avatar' && !avatarDataUrl) {
        focusPrompt += ". Show a real, friendly human model interacting with the product. High-end smartphone camera style.";
    }

    const prompt = `
Create an ultra-photorealistic 9:16 portrait image for a social media ad.
${focusPrompt}
${styleInstruction}

CRITICAL RULES:
1. ASPECT RATIO: 9:16 portrait.
2. PHOTOREALISM: Indistinguishable from a real photo. No 3D render, no CGI.
3. CLEAN: No text, no logos, no watermarks, no graphic overlays.
`;

    const resultBase64 = await generateImageFromImage(mediaIds, prompt, 'PORTRAIT', token);
    return resultBase64;
};

export const generateVeoPromptForScene = async (visualDescription: string): Promise<string> => {
    const ai = await getAiClient();
    const systemPrompt = `You are an expert AI video director. Your task is to generate a highly descriptive, dynamic ENGLISH action prompt for a 5-second video clip based on a visual description.
CRITICAL INSTRUCTIONS:
1. Output: ONLY the prompt string in English.
2. Focus on movement: Use strong action verbs and explicit camera movements (e.g., "slow dolly in", "gentle tilt", "handheld camera shake").
3. Content: Describe how the subject moves or how the product is showcased.
4. NO text on screen instructions needed, just the visual action.`;

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [{ text: `Visual Description: "${visualDescription}"\nGenerate a cinematic video prompt now.` }],
    });

    return response.text.trim();
};
