import { getActiveChutesKey } from "./chutesKeyService";

interface ChuteMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export const invokeChuteText = async (messages: ChuteMessage[], max_tokens = 10000, temperature = 0.7): Promise<string> => {
    try {
        const apiKey = await getActiveChutesKey();
        const response = await fetch("https://llm.chutes.ai/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                "model": "deepseek-ai/DeepSeek-V3",
                "messages": messages,
                "stream": false,
                "max_tokens": max_tokens,
                "temperature": temperature
            })
        });

        if (!response.ok) {
             const errorText = await response.text();
             throw new Error(`Chute AI Error: ${response.status} - ${errorText}`);
        }

        const data = await response.json();
        return data.choices[0]?.message?.content || "";
    } catch (error) {
        console.error("Chute AI request failed:", error);
        throw error;
    }
};

export const generateText = async (systemPrompt: string, userPrompt: string): Promise<string> => {
    const messages: ChuteMessage[] = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
    ];
    return await invokeChuteText(messages);
};

export const generateJson = async <T>(systemPrompt: string, userPrompt: string, temperature = 0.5): Promise<T> => {
     const messages: ChuteMessage[] = [
        { role: 'system', content: systemPrompt + "\n\nCRITICAL: Respond ONLY with a valid, parseable JSON object (or array, as requested). Do not include any markdown formatting, code fences (like ```json ... ```), or any introductory or concluding text. Just the raw JSON." },
        { role: 'user', content: userPrompt }
    ];

    const rawText = await invokeChuteText(messages, 10000, temperature);
    
    try {
        // Cleanup potentially messy LLM output even with strict instructions
        let cleanedText = rawText.trim();
        // Remove markdown code blocks if present
        if (cleanedText.startsWith('```json')) {
            cleanedText = cleanedText.replace(/^```json\s*/, '').replace(/\s*```$/, '');
        } else if (cleanedText.startsWith('```')) {
             cleanedText = cleanedText.replace(/^```\s*/, '').replace(/\s*```$/, '');
        }
        
        return JSON.parse(cleanedText) as T;
    } catch (e) {
        console.error("Failed to parse JSON from Chute AI response. Raw text:", rawText);
        throw new Error("AI did not return valid JSON. Please try again.");
    }
};