
import { generateText } from "../textAi";

export const optimizeDescription = async (productName: string, existingDescription: string = ''): Promise<string> => {
  const systemPrompt = `You are a master copywriter for the Indonesian e-commerce market, specializing in short, punchy, and persuasive product descriptions for platforms like TikTok Shop and Shopee Video.
CRITICAL RULES:
1. Language: Bahasa Indonesia ONLY.
2. Length: Concise, 15-25 words ideally.
3. Style: Soft-selling, benefit-oriented. Focus on what the customer gets or feels.
4. Tone: Enthusiastic, trustworthy, slightly urgent. Use phrases like "Wajib punya!", "Solusi buat kamu...".
5. Output: ONLY the description text, NO other commentary.`;

  const userPrompt = `Product Name: "${productName}"\n${existingDescription ? `Existing Description: "${existingDescription}"` : ''}\n\nGenerate a compelling description now.`;

  const response = await generateText(systemPrompt, userPrompt);
  return response.trim();
};
