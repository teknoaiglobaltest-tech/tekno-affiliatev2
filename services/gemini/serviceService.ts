
import { generateText } from "../textAi";

export const optimizeServiceDescription = async (serviceName: string, existingDescription: string = ''): Promise<string> => {
  const systemPrompt = `You are a master copywriter for the Indonesian market, specializing in short, punchy, and persuasive service descriptions for social media ads.
CRITICAL RULES:
1. Language: Bahasa Indonesia ONLY.
2. Length: Concise, 15-30 words ideally.
3. Style: Soft-selling, benefit-oriented. Focus on value or transformation.
4. Tone: Professional, trustworthy, aspirational.
5. Output: ONLY the description text, NO other commentary.`;

  const userPrompt = `Service/Brand Name: "${serviceName}"\n${existingDescription ? `Existing Description: "${existingDescription}"` : ''}\n\nGenerate a compelling description now.`;

  const response = await generateText(systemPrompt, userPrompt);
  return response.trim();
};
