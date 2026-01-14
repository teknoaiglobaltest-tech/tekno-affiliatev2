
import { Type, Modality, GoogleGenAI, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { Product, Avatar, Scene } from "../../types";
import { getAiClient } from "./aiService";

const safetySettings = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
];

export const generateUgcScript = async (
  product: Product, 
  angle: string, 
  sceneCount: number, 
  language: string, 
  hookStyle: string,
  mode: 'avatar' | 'faceless',
  voiceOverStyle: 'narasi' | 'lypsing',
  languageTone: string,
  avatarName?: string,
  visualFocus?: string
): Promise<{ description: string; script: string; }[]> => {
  const ai = await getAiClient();
  
  let creatorContext = "";
  if (mode === 'avatar') {
    creatorContext = `starring a creator named "${avatarName}".`;
  } else {
    creatorContext = `in a "Faceless / POV" style. The video MUST NOT show a full face. It should focus on the product and the body part: "${visualFocus}" (e.g., hands holding it, wearing it on neck, etc).`;
  }

  let styleContext = "";
  if (angle.toLowerCase().includes('cinematic')) {
      styleContext = `
      **CINEMATIC STYLE:** 
      *   Focus on aesthetic shots, slow motion, elegant lighting, and product texture/details. 
      *   The tone should be aspirational and high-quality.
      `;
  } else {
      styleContext = "**UGC STYLE:** Authentic, raw, and relatable.";
  }

  let voiceInstruction = "";
  if (voiceOverStyle === 'narasi') {
      voiceInstruction = `**VOICE OVER STYLE: NARRATION.** The creator is NOT speaking to the camera. They are performing actions (acting). The 'script' is a voiceover narration. The 'description' should describe actions and reactions, NOT "talking to camera". Visuals should show model performing action with mouth closed.`;
  } else {
      voiceInstruction = `**VOICE OVER STYLE: LIPSYNC.** The creator IS speaking directly to the camera. The 'description' for scenes where they speak MUST mention "talking to camera" or "speaking clearly while holding product".`;
  }

  const prompt = `You are a professional Indonesian TikTok content creator specializing in affiliate product marketing. Your task is to write a complete video script ${creatorContext}

Product Name: "${product.name}"
Product Description: "${product.description}"
Chosen Content Angle: "${angle}"
Language Tone: "${languageTone}"

**CRITICAL INSTRUCTIONS:**

1.  **Embody the Angle:** You MUST strictly generate a script and scene descriptions that fully embody the **Chosen Content Angle**.
    ${styleContext}

2.  **Visual Style (${mode === 'faceless' ? 'FACELESS MODE' : 'CREATOR MODE'}):**
    ${mode === 'faceless' 
      ? `*   **POV & Close-ups:** The "description" for scenes MUST describe Point-of-View shots or close-ups. 
         *   **Focus:** Focus on the **${visualFocus}** interacting with the product. 
         *   **NO FACES:** Do not describe facial expressions like "smiling at camera". Instead describe "Hands opening the box", "Applying cream to neck", etc.` 
      : `*   **Creator Led:** The "description" should describe the creator's actions and ensure consistency with the Audio Style.`}

3.  **Audio & Language Style:** ${voiceInstruction} 
    The script must be written in the following tone: **${languageTone}**.

4.  **Language & Tone:** The entire script must be in **${language}**.
5.  **Structure:** The script must be broken down into exactly ${sceneCount} short scenes.
6.  **Hook/Opening:** The hook for the very first scene must follow this instruction: "**${hookStyle}**".
7.  **Output Format:** You MUST respond with ONLY a valid JSON array of objects. Each object must have:
    *   "description" (string): A short, clear visual instruction in English (for AI image generation).
    *   "script" (string): The spoken dialogue for that scene in ${language} (15-25 words).
8.  **CTA (Call to Action):** DO NOT include the final Call to Action.

Now, generate the script.`;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      safetySettings,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            description: { type: Type.STRING },
            script: { type: Type.STRING },
          },
          required: ["description", "script"],
        },
      },
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error(`API did not return any text content for UGC script generation.`);
  }
  const jsonString = text.trim();
  return JSON.parse(jsonString);
};


export const composeUgcSceneImage = async (
  productBase64: string, 
  sceneDescription: string,
  mode: 'avatar' | 'faceless',
  avatarBase64?: string,
  visualFocus?: string
): Promise<string> => {
  const ai = await getAiClient();
  
  let subjectPrompt = "";
  let likenessRule = "";
  
  if (mode === 'avatar' && avatarBase64) {
    subjectPrompt = "The person from the first provided image (the avatar/creator)";
    likenessRule = "2. **AVATAR LIKENESS:** Replicate the exact same person from the first provided image with 100% likeness — identical face, body, hair.";
  } else {
    subjectPrompt = `A realistic human ${visualFocus || 'hand/body part'} (NO FACE visible)`;
    likenessRule = `2. **FACELESS / POV STYLE:** The image MUST be a Point-of-View (POV) shot or a close-up. It MUST focus on the **${visualFocus || 'hands'}** interacting with the product. DO NOT show a full face. If a head is visible, crop it or show it from behind/side without facial features.`;
  }

  const prompt = `
Create a 9:16 portrait aspect ratio, ultra-photorealistic image that looks like a genuine User-Generated Content (UGC) photo or a still from a smartphone video. 

**Scene Description:** "${sceneDescription}"

**Task:** Naturally integrate the product (provided image) into the scene. The subject is: ${subjectPrompt}.

**CRITICAL RULES:**
1.  **ASPECT RATIO:** The final output image MUST be a 9:16 portrait.
${likenessRule}
3.  **PRODUCT INTEGRATION:** Naturally integrate the provided product image into the scene as described. It should look like it's physically present in the environment.
4.  **REALISTIC SETTING:** The background should be a typical home environment (bedroom, bathroom, living room) or studio setting if the scene implies it.
5.  **CAMERA STYLE:** Mimic a smartphone camera (iPhone/Android). Authentic, candid, good lighting but not overly processed.
6.  **NO EXTRAS:** No text, logos, filters, or watermarks.
`;
  
  const parts: any[] = [];
  
  if (mode === 'avatar' && avatarBase64) {
     parts.push({ inlineData: { data: avatarBase64, mimeType: 'image/jpeg' } });
  }
  
  parts.push({ inlineData: { data: productBase64, mimeType: 'image/jpeg' } });
  parts.push({ text: prompt });

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: { parts },
    config: {
      responseModalities: [Modality.IMAGE, Modality.TEXT],
      // FIX: Added imageConfig to strictly enforce 9:16 aspect ratio
      imageConfig: {
        aspectRatio: "9:16"
      }
    },
  });

  const candidate = response.candidates?.[0];
  if (!candidate) throw new Error("API did not return a candidate for UGC image generation.");
  
  const part = candidate.content?.parts?.find(p => p.inlineData);
  if (part?.inlineData) {
    return part.inlineData.data;
  }
  
  throw new Error(`No image was generated. Reason: ${candidate.finishReason}`);
};

export const generateUgcVeoPrompts = async (
  storyboard: Scene[], 
  language: string, 
  voiceOverStyle: 'narasi' | 'lypsing', 
  mode: 'avatar' | 'faceless',
  voiceName: string
): Promise<Array<{ promptA: string; promptB: string }>> => {
    const ai = await getAiClient();

    let styleContext = "";
    if (mode === 'faceless') {
        styleContext = "FOCUS ON PRODUCT USAGE AND BODY PARTS (Hands, Neck, etc). DO NOT SHOW TALKING HEADS. Use POV shots. Voiceover is narration.";
    } else {
        if (voiceOverStyle === 'lypsing') {
            styleContext = "The character is speaking directly to the camera (talking head/vlog style). Visuals MUST show lips moving and synchronization with speech.";
        } else {
            styleContext = "The character is acting out the scene (silent acting, showing emotion/reaction). They are NOT speaking. Their mouth is CLOSED. The audio is voiceover narration.";
        }
    }

    const prompt = `You are a VEO-3 prompt engineer specializing in authentic UGC style videos. For EACH scene, generate two VEO-3 prompts: "promptA" and "promptB".

**Context:** This is a ${mode === 'faceless' ? 'FACELESS' : 'CREATOR-LED'} video. ${styleContext}

- **promptA (Cinematic/Smooth):** 8-second video. Smooth camera movement. High aesthetic value.
- **promptB (Dynamic/Handheld):** 8-second video. Authentic smartphone feel. Quick cuts or motion.

**CRITICAL INSTRUCTIONS:**
1.  **Visual Consistency:** Describe the action clearly. ${voiceOverStyle === 'lypsing' ? 'Explicitly mention "talking to camera" or "lips moving" in visual descriptions.' : 'Explicitly mention "mouth closed" or "silent acting" in visual descriptions.'}
2.  **Multi-Scene:** Composed of 2-3 quick sub-scenes.
3.  **Voiceover:** Use voice name **"${voiceName}"**. Language: **${language}**.
4.  **Header:** Start with "NO TEXT, NO SUBTITLES, NO CAPTIONS, NO ON-SCREEN WORDS."
5.  **Faceless Rule:** If Faceless mode, explicitly write "No faces visible" in the prompt description.

**Storyboard Scenes:**
${storyboard.map((s, i) => `  Scene ${i + 1}:\n    Description: ${s.description}\n    Script: "${s.script.replace(/"/g, '\\"')}"`).join('\n\n')}

Respond ONLY with a valid JSON array of objects containing "promptA" and "promptB".`;

    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
            safetySettings,
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        promptA: { type: Type.STRING },
                        promptB: { type: Type.STRING },
                    },
                    required: ['promptA', 'promptB'],
                },
            },
        },
    });

    const text = response.text;
    if (!text) {
        throw new Error(`API did not return text for prompts.`);
    }
    const jsonString = text.trim();
    return JSON.parse(jsonString);
};
