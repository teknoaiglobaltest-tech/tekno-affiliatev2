
import { dbService } from './db';

export interface ChutesServer {
    id: number;
    name: string;
    key: string;
}

let cachedServers: ChutesServer[] = [];

// Fallback server in case fetching fails entirely initially
const DEFAULT_FALLBACK_KEY = 'cpk_d0ede59ceda74784a88628fe012845e4.0dce1b81fd69535fbda051012064a30e.KBX3uunfQNB3LPqGbiZrKFBSDTu753ln';

export const fetchChutesServers = async (): Promise<ChutesServer[]> => {
    try {
        const chuteUrl = "https://firestore.googleapis.com/v1/projects/tekno-335f8/databases/(default)/documents/artifacts/default-app-id/public/data/public_files/chute.txt?key=AIzaSyCirtabCZOy3XMnNLUc-iKIYGegZJbPqhw";
        const response = await fetch(chuteUrl);
        if (!response.ok) {
            throw new Error(`Failed to fetch server list: ${response.status}`);
        }
        
        const data = await response.json();
        const content = data.fields?.content?.stringValue;

        if (!content || !content.trim()) {
            console.warn("Fetched server content is empty or not found in Firestore response.");
            return cachedServers; 
        }

        // Pisahkan berdasarkan spasi atau baris baru (whitespace apa pun) dan filter string kosong
        const keys = content.split(/\s+/).filter(k => k.trim().length > 0);

        cachedServers = keys.map((key, index) => ({
            id: index + 1,
            name: `Server ${index + 1}`,
            key: key.trim()
        }));

        console.log(`Loaded ${cachedServers.length} video servers.`);
        return cachedServers;

    } catch (error) {
        console.error("Error fetching chutes servers:", error);
        // Kembalikan server yang sudah ada di cache jika fetch gagal
        return cachedServers;
    }
};

export const getChutesServers = async (): Promise<{id: number, name: string}[]> => {
    if (cachedServers.length === 0) {
        await fetchChutesServers();
    }
    return cachedServers.map(({id, name}) => ({id, name}));
};

export const getActiveChutesKey = async (): Promise<string> => {
    // Ensure servers are loaded
    if (cachedServers.length === 0) {
        await fetchChutesServers();
    }

    // If still empty after attempted fetch, use fallback
    if (cachedServers.length === 0) {
        console.warn("No servers available, using default fallback.");
        return DEFAULT_FALLBACK_KEY;
    }

    try {
        const setting = await dbService.getSetting('activeChutesServerId');
        const activeId = setting?.value as number | undefined;

        if (activeId !== null && activeId !== undefined) {
            const server = cachedServers.find(s => s.id === activeId);
            if (server) {
                return server.key;
            }
        }
    } catch (e) {
        console.error("Error getting active Chutes server from DB, using default.", e);
    }
    
    // Default to the last server if nothing is set or found
    return cachedServers[cachedServers.length - 1].key;
};
