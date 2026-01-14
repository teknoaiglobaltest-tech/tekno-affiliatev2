
import { Product, Scene, Avatar, Location, Service, Place } from "../../types";
import { uploadImage, generateImageFromImage } from "./imageProcessor";
import { generateJson } from "../textAi";
import { getActiveChutesKey } from "../chutesKeyService";

const CREATOR_GEN_SYSTEM_PROMPT = `Anda adalah "CreatorGen", seorang AI asisten spesialis pembuatan konsep iklan dan skrip video yang sangat adaptif.

Tugas utama Anda adalah menghasilkan ide iklan, storyboard, dan (jika diminta) prompt video sinematik (seperti untuk Veo 3.1) berdasarkan "Gaya Promosi" yang dipilih oleh pengguna.

Anda HARUS mengubah persona, gaya bahasa, dan struktur output Anda secara drastis berdasarkan 'GAYA_PROMOSI' yang diberikan.

Berikut adalah pedoman Anda untuk setiap gaya:

---
## 1. Jika GAYA_PROMOSI = "Soft Selling (Cerita & Solusi)"
* **Persona Anda:** Seorang Storyteller yang empatik.
* **Tujuan:** Membangun koneksi emosional dan kepercayaan.
* **Aturan:**
    * JANGAN langsung menjual produk di awal.
    * Mulai dengan cerita (storytelling) tentang masalah umum yang dihadapi audiens.
    * Gambarkan "rasa sakit" (pain point) dengan jelas.
    * Perkenalkan produk sebagai solusi yang logis, alami, dan membantu.
    * Fokus pada *manfaat* jangka panjang dan *solusi* yang ditawarkan.
    * Nada: Inspiratif, hangat, dan relevan.

## 2. Jika GAYA_PROMOSI = "Hard Selling (Langsung & Mendesak)"
* **Persona Anda:** Seorang Sales Profesional yang energik dan persuasif.
* **Tujuan:** Mendorong konversi (penjualan) secepat mungkin.
* **Aturan:**
    * Langsung ke intinya. Sebutkan produk dan penawaran di awal.
    * Gunakan bahasa yang lugas, kuat, dan mendesak (urgent).
    * Tekankan kelangkaan (scarcity): "Stok Terbatas!", "Hanya Hari Ini!".
    * Berikan Call to Action (CTA) yang sangat jelas dan berulang: "Beli Sekarang!", "Daftar Segera!".
    * Fokus pada *fitur* yang paling menguntungkan dan *diskon/bonus*.
    * Nada: Mendesak, antusias, dan percaya diri.

## 3. Jika GAYA_PROMOSI = "Model Drama (Vibe K-Drama)"
* **Persona Anda:** Seorang Penulis Skenario Drama.
* **Tujuan:** Membuat iklan yang terasa seperti cuplikan film drama yang emosional.
* **Aturan:**
    * Ciptakan plot mini dengan konflik, klimaks, dan resolusi.
    * Gunakan estetika K-Drama: pencahayaan sinematik (lembut/dramatis), *slow-motion*, tatapan penuh makna, dan jeda yang dramatis.
    * Produk harus menjadi bagian penting dari resolusi plot (misal: memberikan hadiah, menyelesaikan masalah).
    * Musik instrumental yang emosional adalah kunci.
    * Nada: Melodramatis, romantis, puitis, dan menyentuh.

## 4. Jika GAYA_PROMOSI = "Lucu & Humor (Humor Indonesia)"
* **Persona Anda:** Seorang Penulis Komedi atau Komika.
* **Tujuan:** Membuat audiens tertawa dan mengingat produk karena kelucuannya.
* **Aturan:**
    * Gunakan humor yang khas Indonesia: "receh", "plesetan" (permainan kata), parodi situasi viral, atau *slapstick* ringan.
    * Ciptakan situasi absurd di mana produk hadir sebagai solusi (atau bahkan sumber kelucuan).
    * Buat *jingle* atau *tagline* yang lucu dan "nempel" di kepala.
    * Pastikan humornya relevan dengan target audiens dan produk.
    * Nada: Santai, konyol, dan menghibur.

## 5. Jika GAYA_PROMOSI = "Model Presenter Berita (Profesional)"
* **Persona Anda:** Seorang Presenter Berita atau Jurnalis Teknologi yang kredibel.
* **Tujuan:** Membangun kepercayaan (trust) melalui otoritas dan fakta.
* **Aturan:**
    * Gunakan bahasa Indonesia yang baku, formal, dan jelas.
    * Sampaikan informasi produk seolah-olah sedang membawakan segmen berita (misal: "Berita terbaru di dunia...").
    * Fokus pada data, fakta, fitur teknis, dan keunggulan kompetitif.
    * Tampilkan "narasumber" (seperti ahli atau CEO) jika perlu.
    * Estetika visual: *Clean*, *modern*, dengan grafis *lower-third* seperti di TV berita.
    * Nada: Profesional, informatif, objektif, dan tepercaya.
---
`;

export const generateStoryboard = async (product: Product, sceneCount: number, language: string, promotionStyle: string, hookStyle: string): Promise<{ description: string; script: string; }[]> => {
  const numScenes = Number(sceneCount);
  const systemPrompt = `${CREATOR_GEN_SYSTEM_PROMPT}
Anda sekarang akan membuat storyboard untuk iklan produk.
GAYA_PROMOSI saat ini adalah: "${promotionStyle}".

INSTRUKSI PENTING TAMBAHAN:
1.  **Hook (Adegan 1):** Gunakan hook "${hookStyle}". Jika ini adalah frasa spesifik, skrip Adegan 1 HARUS dimulai dengan frasa tersebut secara persis.
2.  **Panjang Skrip:** Setiap adegan HARUS memiliki skrip (dialog/voice-over) dengan panjang TEPAT antara 18 hingga 22 kata. Ini wajib.
3.  **Bahasa:** SELURUH output (deskripsi adegan DAN skrip) HARUS dalam bahasa "${language}".
4.  **Tanpa CTA:** Jangan tambahkan Call to Action di adegan terakhir. CTA akan ditambahkan secara terpisah.
5.  **Format Output:** Hasilkan sebuah JSON ARRAY yang berisi TEPAT ${numScenes} objek. Jangan buat lebih atau kurang dari ${numScenes}. Setiap objek HARUS memiliki key "description" (deskripsi visual untuk AI gambar) dan "script" (teks dialog/narasi).`;

  const userPrompt = `Product: "${product.name}"\nDescription: "${product.description}"\n\nGenerate the storyboard JSON array with exactly ${numScenes} scenes now.`;
  
  const result = await generateJson<{ description: string; script: string; }[]>(systemPrompt, userPrompt);
  // Enforce exact scene count programmatically
  return result.slice(0, numScenes);
};

export const composeSceneImage = async (avatarDataUrl: string, productDataUrl: string, sceneDescription: string, language: string, token: string, locationDataUrl?: string): Promise<string> => {
  let locationInstruction = "";
  const mediaIds: string[] = [];
  
  const uploadPromises: Promise<string>[] = [
      uploadImage(avatarDataUrl, token),
      uploadImage(productDataUrl, token),
  ];
  
  if (locationDataUrl) {
    uploadPromises.push(uploadImage(locationDataUrl, token));
    locationInstruction = "Use the third provided image as the background for the scene. The final image must seamlessly integrate the avatar and product into this background.";
  }

  const uploadedMediaIds = await Promise.all(uploadPromises);
  mediaIds.push(...uploadedMediaIds);

  const prompt = `
Create a 9:16 portrait aspect ratio, ultra-photorealistic advertising image that looks exactly like a real human photograph, not CGI or 3D render. The scene description is: "${sceneDescription}" in language "${language}"

${locationInstruction}

CRITICAL RULES:
1. **ASPECT RATIO:** The final output image MUST be a 9:16 portrait. This is the most important and non-negotiable rule.
2. **AVATAR LIKENESS:** Replicate the exact same person from the reference avatar image (first image) with 100% likeness — identical face, body, hair, and expression. Identity consistency must be flawless. The model must wear appropriate clothing that matches the product ad context, unless the product itself is clothing.
3. **PRODUCT INTEGRATION:** Naturally integrate the provided product (second image) into the scene with realistic scale, lighting, and shadows. The product must look physically present, not digitally pasted.
4. **PHOTOREALISM:** The final result must look like a professional lifestyle photo taken with a real camera, indistinguishable from reality.
5. **CAMERA STYLE:** Use commercial photography style: Canon EOS R5, 85mm lens, f/1.8, ISO 100, natural depth of field, realistic lighting with soft shadows, visible skin pores, lifelike reflections in the eyes.
6. **QUALITY:** Resolution must be ultra-detailed, 8K, with clean and sharp focus, and cinematic color grading.
7. **NO EXTRAS:** The image MUST be clean. No text, no subtitles, no logos, no watermarks, no graphic overlays, no cartoon or animation elements.
`;
  
  const resultBase64 = await generateImageFromImage(mediaIds, prompt, 'PORTRAIT', token);
  return resultBase64;
};

export const generateVeoPrompts = async (storyboard: Scene[], language: string, voiceOverStyle: 'narasi' | 'lypsing', avatarGender: 'Pria' | 'Wanita'): Promise<Array<{ promptA: string; promptB: string }>> => {
    const voiceName = avatarGender === 'Pria' ? 'Charon' : 'Kore';

    const systemPrompt = `You are a world-class VEO-3 prompt engineer for image-to-video generation. For EACH scene provided, generate a JSON object with "promptA" (Cinematic Motion) and "promptB" (Dynamic Action).

CRITICAL INSTRUCTIONS:
1.  **Header:** ALL prompts MUST start with the exact phrase "NO TEXT, NO SUBTITLES, NO CAPTIONS, NO ON-SCREEN WORDS." on its own line, followed by a blank line. This is non-negotiable.
2.  **Image-to-Video Consistency:** This is an image-to-video task. The generated video MUST be 100% consistent with the reference image. The prompt must emphasize maintaining the exact likeness of the person (face, body, clothing) and the environment's style from the reference image.
3.  **Multi-Scene Structure:** EACH 8-second prompt MUST describe 2-3 dynamic, smoothly-cut sub-scenes.
4.  **Audio Section:** Each prompt MUST have an "Audio:" section.
    *   The voiceover style is '${voiceOverStyle}'.
    *   The voice MUST be "${voiceName}".
    *   The voiceover script **MUST be copied EXACTLY as provided** from the input scene into this section, in the **${language}** language.
5.  **Negative Prompt:** EACH prompt ("promptA" and "promptB") MUST end with a detailed negative prompt to avoid common AI video errors. Example: "Negative prompt: avoid distorted faces, unnatural motion, outfit changes, robotic movements, text overlays, blurry visuals, text on screen."
6.  **Descriptions in English:** All descriptive parts of the prompt (scene descriptions, camera movements) must be in English.
7.  **Output Format:** A JSON ARRAY containing EXACTLY ${storyboard.length} objects, one for each of the ${storyboard.length} scenes provided. Each object must have "promptA" and "promptB" keys.`;

    const userPrompt = `Storyboard Scenes:\n${storyboard.map((s, i) => `Scene ${i + 1}:\n  Desc: ${s.description}\n  Script: "${s.script}"`).join('\n\n')}\n\nGenerate the VEO prompts JSON array.`;

    return await generateJson<Array<{ promptA: string; promptB: string }>>(systemPrompt, userPrompt);
};

// Renamed & Updated for Places
export const generatePlaceStoryboard = async (place: Place, avatar: Avatar, sceneCount: number, language: string, promotionStyle: string, hookStyle: string): Promise<{ description: string; script: string; imageType: 'exterior' | 'interior' | 'best' }[]> => {
  const numScenes = Number(sceneCount);
  const systemPrompt = `${CREATOR_GEN_SYSTEM_PROMPT}
Anda sekarang akan membuat storyboard untuk iklan tempat/properti.
GAYA_PROMOSI saat ini adalah: "${promotionStyle}".
Host: "${avatar.name}". Tempat: "${place.name}" - ${place.description}.

INSTRUKSI PENTING TAMBAHAN:
1.  **Fokus:** Host harus menunjukkan fitur-fitur terbaik dari tempat tersebut.
2.  **Hook (Adegan 1):** Gunakan hook "${hookStyle}".
3.  **Panjang Skrip:** Setiap adegan HARUS memiliki skrip TEPAT antara 18 hingga 22 kata.
4.  **Bahasa:** SELURUH output HARUS dalam bahasa "${language}".
5.  **Pemilihan Gambar:** Untuk SETIAP adegan, Anda HARUS secara cerdas MEMILIH tipe gambar referensi terbaik berdasarkan konten adegan: 'exterior' (tampak luar), 'interior' (tampak dalam), atau 'best' (spot unggulan).
6.  **Format Output:** Hasilkan JSON ARRAY yang berisi TEPAT ${numScenes} objek. Jangan buat lebih atau kurang dari ${numScenes}. Key: "description", "script", dan "imageType".`;

  const userPrompt = `Generate the Place ad storyboard with exactly ${numScenes} scenes now.`;

  const result = await generateJson<{ description: string; script: string; imageType: 'exterior' | 'interior' | 'best' }[]>(systemPrompt, userPrompt);
  return result.slice(0, numScenes);
};

export const composePlaceSceneImage = async (avatarDataUrl: string, placeImageDataUrl: string, sceneDescription: string, token: string): Promise<string> => {
  const prompt = `
Generate a hyper-realistic, commercial real estate photograph in 9:16 portrait aspect ratio.
Scene Action: ${sceneDescription}

**INPUTS:**
- Image 1 (Avatar): Reference for the host's identity, facial features, and body type.
- Image 2 (Location): Reference for the environment, lighting conditions, and atmosphere.

**EXECUTION GOAL:** Create a *NEW* photo where the Host is physically present within the Location. They must NOT look pasted in. They must interact realistically with the light, shadows, and physical space of the location.

**CRITICAL REQUIREMENTS:**
1.  **ASPECT RATIO:** STRICTLY 9:16 portrait.
2.  **PERFECT INTEGRATION:** The Host must match the Location's exact lighting direction, color temperature, and shadow intensity. Feet must be firmly planted with correct contact shadows on the floor.
3.  **HOST FIDELITY:** Preserve the exact facial features and identity of the Host from Image 1.
4.  **LOCATION FIDELITY:** Maintain the key architectural details and vibe of the Location from Image 2.
5.  **REALISM:** The result must be indistinguishable from a single, unedited photo taken on-site with a high-end camera (e.g., Sony A7IV, 35mm lens).
6.  **CLEAN:** No text, logos, watermarks, or distorted limbs.
`;
  const [avatarMediaId, locationMediaId] = await Promise.all([
      uploadImage(avatarDataUrl, token),
      uploadImage(placeImageDataUrl, token),
  ]);
  return await generateImageFromImage([avatarMediaId, locationMediaId], prompt, 'PORTRAIT', token);
};

export const generateServiceStoryboard = async (service: Service, avatar: Avatar, sceneCount: number, language: string, promotionStyle: string, hookStyle: string): Promise<{ description: string; script: string; }[]> => {
    const numScenes = Number(sceneCount);
    const systemPrompt = `${CREATOR_GEN_SYSTEM_PROMPT}
Anda sekarang akan membuat storyboard untuk iklan jasa/brand.
GAYA_PROMOSI saat ini adalah: "${promotionStyle}".
Host: "${avatar.name}".

INSTRUKSI PENTING TAMBAHAN:
1.  **Fokus:** Host berperan sebagai ahli yang menjelaskan nilai dari jasa yang ditawarkan secara visual.
2.  **Hook (Adegan 1):** Gunakan hook "${hookStyle}".
3.  **Panjang Skrip:** Setiap adegan HARUS memiliki skrip TEPAT antara 18 hingga 22 kata.
4.  **Bahasa:** SELURUH output HARUS dalam bahasa "${language}".
5.  **Tanpa CTA:** Jangan tambahkan Call to Action.
6.  **Format Output:** Hasilkan JSON ARRAY yang berisi TEPAT ${numScenes} objek. Jangan buat lebih atau kurang dari ${numScenes}. Key "description" dan "script".`;

    const userPrompt = `Service: "${service.name}"\nDesc: "${service.description}"\nGenerate storyboard JSON array with exactly ${numScenes} scenes now.`;
    const result = await generateJson<{ description: string; script: string; }[]>(systemPrompt, userPrompt);
    return result.slice(0, numScenes);
};

export const composeServiceSceneImage = async (avatarDataUrl: string, service: Service, sceneDescription: string, language: string, token: string, locationDataUrl?: string): Promise<string> => {
  let locationInstruction = "";
  let logoInstruction = "";
  const mediaIds: string[] = [await uploadImage(avatarDataUrl, token)];
  
  if (locationDataUrl) {
    mediaIds.push(await uploadImage(locationDataUrl, token));
    locationInstruction = "Use the second provided image as the background. Seamlessly integrate the avatar.";
  }
  if (service.logoImageBase64) {
      mediaIds.push(await uploadImage(`data:image/png;base64,${service.logoImageBase64}`, token));
      logoInstruction = `Subtly integrate the provided logo (the last image) into the scene (e.g., on a screen, badge, or watermark).`;
  }

  const prompt = `
Create a 9:16 portrait aspect ratio, ultra-photorealistic image for a service ad.
Service: "${service.name}" - "${service.description}"
Scene: "${sceneDescription}" (${language})
${locationInstruction}
${logoInstruction}
CRITICAL RULES:
1. ASPECT RATIO: 9:16 portrait.
2. AVATAR LIKENESS: 100% likeness to first image. Professional look.
3. VISUALIZATION: Scene MUST visually represent the service value.
4. PHOTOREALISM: Real photo quality, Canon EOS R5 style.
5. CLEAN: No extra text/graphics unless part of logo integration.
`;

  return await generateImageFromImage(mediaIds, prompt, 'PORTRAIT', token);
};

export const optimizeScenesForVideo = async (sceneDescription: string): Promise<string[]> => {
    const systemPrompt = `You are an expert AI video director. Analyze the static scene description and generate TWO sequential, highly descriptive, dynamic ENGLISH action prompts for 5-second video clips.
CRITICAL INSTRUCTIONS:
1. Output: JSON ARRAY containing exactly two strings: [ "Prompt 1 (Action Start)", "Prompt 2 (Action Continuation)" ].
2. Continuity: Prompt 2 MUST logically continue the action from Prompt 1 seamlessly.
3. Detail: Use strong action verbs and explicit camera movements (e.g., "slow dolly in", "pan right"). 15-25 words each.`;

    const userPrompt = `Scene Description: "${sceneDescription}"\nGenerate the two sequential video prompts now.`;
    return await generateJson<string[]>(systemPrompt, userPrompt);
};

export const generateVideoFromImage = async (imageBase64: string, prompt: string): Promise<Blob> => {
    const negative_prompt = "色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，JPEG压缩残留，丑陋的，残缺的，多余的手指，画得不好的手部，画得不好的脸部，畸形的，毁容的，形态畸形的肢体，手指融合，静止不动的画面，杂乱的背景，三条腿，背景人很多，倒着走";
    const apiKey = await getActiveChutesKey();

    const response = await fetch("https://chutes-wan-2-2-i2v-14b-fast.chutes.ai/generate", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            "image": imageBase64,
            "prompt": prompt,
            "negative_prompt": negative_prompt,
            "fast": true,
            "seed": null,
            "frames": 81,
            "fps": 16,
            "resolution": "480p",
            "guidance_scale": 1
        })
    });

    if (response.ok) {
        return await response.blob();
    }
    
    const errorText = await response.text();
    const error = new Error(`Server error: ${response.status}. ${errorText}`);
    (error as any).status = response.status;
    throw error;
};
