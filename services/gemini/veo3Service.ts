import { VideoAspectRatio, VideoHistoryItem } from '../../types';

// API Constants
const API_BASE_URL = 'https://aisandbox-pa.googleapis.com';
const GENERATE_IMAGE_ENDPOINT = `${API_BASE_URL}/v1/video:batchAsyncGenerateVideoStartImage`;
const POLLING_ENDPOINT = `${API_BASE_URL}/v1/video:batchCheckAsyncVideoGenerationStatus`;

// Helper to generate a UUID
const generateUUID = () => {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const fetchWithRetry = async (url: string, options: RequestInit, retries = 5): Promise<Response> => {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, options);
      if (response.status < 500) {
        return response;
      }
    } catch (error) {
      if (i === retries - 1) throw error;
    }
    const delay = Math.random() * 2000 + 1000;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  throw new Error(`Request failed after ${retries} retries.`);
};

// Custom error for authentication issues
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

interface GenerateVideoParams {
    prompt: string;
    aspectRatio: VideoAspectRatio;
    seed: string;
    bearerToken: string;
}

interface GenerateVideoFromImageParams extends GenerateVideoParams {
    mediaId: string;
    sourceImageData: string;
}


// Shared polling logic
const pollForVideoResult = async (initialOperation: any, headers: Record<string, string>): Promise<any> => {
    let currentOperation = initialOperation;

    if (!currentOperation?.operation?.name) {
        throw new Error("Could not find operation details in the response.");
    }

    let isDone = false;
    const terminalStates = ['MEDIA_GENERATION_STATUS_SUCCESSFUL', 'MEDIA_GENERATION_STATUS_FAILED', 'MEDIA_GENERATION_STATUS_CANCELLED'];
    
    while (!isDone) {
        await new Promise(resolve => setTimeout(resolve, 5000));

        const pollPayload = { operations: [currentOperation] };

        const pollResponse = await fetchWithRetry(POLLING_ENDPOINT, { 
          method: 'POST',
          headers,
          body: JSON.stringify(pollPayload)
        });

        if (pollResponse.status === 401 || pollResponse.status === 403) {
            throw new AuthError('Authentication failed during polling. Please check your Bearer Token.');
        }
        if (!pollResponse.ok) {
             const errorData = await pollResponse.json().catch(() => ({ message: 'Unknown polling error' }));
            throw new Error(errorData.error?.message || `Polling failed: ${pollResponse.statusText}`);
        }

        const pollData = await pollResponse.json();
        currentOperation = pollData.operations?.[0];

        if (!currentOperation) {
          throw new Error("Polling response did not contain operation details.");
        }

        if (terminalStates.includes(currentOperation.status)) {
            isDone = true;
        }
    }
    return currentOperation;
}


export const generateVideoFromImage = async ({
    prompt,
    aspectRatio,
    seed,
    mediaId,
    sourceImageData,
    bearerToken,
}: GenerateVideoFromImageParams): Promise<VideoHistoryItem> => {
    const isLandscape = aspectRatio === '16:9';

    const videoModelKey = isLandscape
        ? 'veo_3_1_i2v_s_fast_ultra'
        : 'veo_3_1_i2v_s_fast_portrait_ultra';

    const requestPayload: any = {
        aspectRatio: isLandscape ? 'VIDEO_ASPECT_RATIO_LANDSCAPE' : 'VIDEO_ASPECT_RATIO_PORTRAIT',
        textInput: { prompt: prompt.trim() },
        startImage: { mediaId },
        videoModelKey: videoModelKey,
        metadata: { sceneId: generateUUID() }
    };

    if (seed.trim() && !isNaN(parseInt(seed))) {
        requestPayload.seed = parseInt(seed, 10);
    }
    
    const clientContext: any = {
        tool: "PINHOLE",
        userPaygateTier: "PAYGATE_TIER_TWO"
    };

    if (isLandscape) {
        clientContext.projectId = "ba2c9ea6-a787-4518-b35f-dc598ea60d11";
    }

    const payload = {
        clientContext,
        requests: [requestPayload]
    };

    const headers = {
        'Authorization': `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
    };
    
    const generateResponse = await fetchWithRetry(GENERATE_IMAGE_ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
    });

    if (generateResponse.status === 401 || generateResponse.status === 403) {
        throw new AuthError('Authentication failed. Please check your Bearer Token.');
    }
    if (!generateResponse.ok) {
        const errorData = await generateResponse.json().catch(() => ({ message: 'Unknown generation error' }));
        throw new Error(errorData.error?.message || `Failed to start generation: ${generateResponse.statusText}`);
    }

    const generateData = await generateResponse.json();
    const initialOperation = generateData.operations?.[0];

    const finalOperation = await pollForVideoResult(initialOperation, headers);
    
    if (finalOperation.status !== 'MEDIA_GENERATION_STATUS_SUCCESSFUL') {
        const failureReason = finalOperation.operation?.metadata?.failureReason || 'Unknown failure reason';
        throw new Error(`Video generation failed with status: ${finalOperation.status}. Reason: ${failureReason}`);
    }
    
    const videoUri = finalOperation.operation?.metadata?.video?.fifeUrl;
    if (!videoUri) {
        throw new Error('Video generation finished but no download link was provided.');
    }

    const newHistoryItem: VideoHistoryItem = {
        id: generateUUID(),
        prompt: prompt.trim(),
        videoUrl: videoUri,
        aspectRatio,
        seed: seed.trim(),
        timestamp: Date.now(),
        sourceImageData: sourceImageData,
    };

    return newHistoryItem;
};
