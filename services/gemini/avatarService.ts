

// FIX: Correct the import path for the image service.
import { generateImagesFromText } from "./imageProcessor";

export const generateAvatarImage = async (prompt: string, token: string): Promise<string> => {
  const finalPrompt = `
Create an ultra-photorealistic portrait of a person that looks exactly like a real human photograph, not CGI or 3D render. The image should be suitable for a full-body or three-quarters view.

**Description:** ${prompt}

**CRITICAL RULES:**
1.  The final result must look like a professional portrait photo taken with a real camera, indistinguishable from reality.
2.  Use commercial photography style: Canon EOS R5, 85mm lens, f/1.8, ISO 100, natural depth of field, realistic lighting with soft shadows, visible skin pores, lifelike reflections in the eyes.
3.  Resolution must be ultra-detailed, 8K, with clean and sharp focus, and cinematic color grading.
4.  The image must look 100% like a real human, not a 3D render, cartoon, or animation.
5.  No text, no logos, no watermarks.
6.  The person must be facing forward, looking directly at the camera.
`;

  const results = await generateImagesFromText({
    prompt: finalPrompt,
    aspectRatio: 'PORTRAIT', // Maps to 9:16
    token: token,
    candidatesCount: 1,
  });

  if (results.length === 0) {
      throw new Error("AI did not return an image for the avatar.");
  }
  return results[0];
};