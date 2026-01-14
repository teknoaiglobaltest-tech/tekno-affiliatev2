
import React, { useState, useEffect, useCallback } from 'react';
import { dbService } from '../services/db';
import { getChutesServers, fetchChutesServers } from '../services/chutesKeyService';
import Card from './Card';
import { useAuth } from '../App';
import { CogIcon } from './icons/Icons';

interface SettingsProps {
    isOpen: boolean;
    onClose: () => void;
}

const SettingsModal: React.FC<SettingsProps> = ({ isOpen, onClose }) => {
    const { token, refreshToken } = useAuth();
    const [chutesServers, setChutesServers] = useState<{id: number, name: string}[]>([]);
    const [activeChutesServerId, setActiveChutesServerId] = useState<number | null>(null);
    const [isLoadingChutes, setIsLoadingChutes] = useState(true);
    const [refreshStatus, setRefreshStatus] = useState('');
    const [serverRefreshStatus, setServerRefreshStatus] = useState('');

    const loadChutesSettings = useCallback(async (forceRefresh = false) => {
        setIsLoadingChutes(true);
        if (forceRefresh) {
             setServerRefreshStatus('Memperbarui server...');
        }
        try {
            let servers;
            if (forceRefresh) {
                const fullServers = await fetchChutesServers();
                servers = fullServers.map(({id, name}) => ({id, name}));
                 setServerRefreshStatus('Server diperbarui!');
            } else {
                servers = await getChutesServers();
            }

            setChutesServers(servers);
            const activeServerSetting = await dbService.getSetting('activeChutesServerId');
            
            // Set default ke server terakhir jika belum ada setting
            const defaultServer = servers.length > 0 ? servers[servers.length - 1].id : null;
            setActiveChutesServerId(activeServerSetting?.value as number ?? defaultServer);

        } catch (error) {
            console.error("Failed to load server settings:", error);
            if (forceRefresh) setServerRefreshStatus('Gagal memperbarui server.');
        } finally {
            setIsLoadingChutes(false);
            if (forceRefresh) setTimeout(() => setServerRefreshStatus(''), 3000);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            loadChutesSettings();
        }
    }, [isOpen, loadChutesSettings]);
    
    const handleSetChutesServer = async (id: number | null) => {
        try {
            await dbService.addSetting({ key: 'activeChutesServerId', value: id });
            setActiveChutesServerId(id);
        } catch (error) {
            console.error("Failed to set active server:", error);
        }
    };

    const handleRefreshToken = async () => {
        setRefreshStatus('Memperbarui token...');
        try {
            await refreshToken();
            setRefreshStatus('Token berhasil diperbarui!');
        } catch (e: any) {
            setRefreshStatus(`Gagal: ${e.message}`);
        } finally {
            setTimeout(() => setRefreshStatus(''), 3000);
        }
    };

    if (!isOpen) return null;
    
    return (
        <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
            <Card className="w-full max-w-md max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                <div className="p-4 border-b border-gray-700 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                        <CogIcon className="w-6 h-6 text-indigo-400" />
                        <h2 className="text-xl font-bold text-indigo-400">Pengaturan</h2>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white text-3xl">&times;</button>
                </div>
                
                <div className="flex-grow overflow-y-auto p-4 space-y-6">
                     <div>
                        <div className="flex justify-between items-center mb-2">
                            <h3 className="font-semibold text-gray-300 text-lg">Server Video AI</h3>
                             <button 
                                onClick={() => loadChutesSettings(true)} 
                                className="text-xs bg-gray-700 hover:bg-gray-600 text-white px-3 py-1.5 rounded-md transition-colors"
                                disabled={!!serverRefreshStatus}
                            >
                                {serverRefreshStatus || 'Refresh List'}
                            </button>
                        </div>
                        <p className="text-xs text-gray-400 mb-3">Pilih server untuk generate video. Jika gagal/sibuk, coba server lain.</p>
                        {isLoadingChutes ? <div className="text-center py-4"><div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto"></div></div> : (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                                {chutesServers.length > 0 ? chutesServers.map(server => (
                                    <label key={server.id} className={`flex items-center p-3 rounded-lg cursor-pointer transition-all ${activeChutesServerId === server.id ? 'bg-indigo-600/20 border border-indigo-500/50' : 'bg-gray-800/50 hover:bg-gray-700 border border-transparent'}`}>
                                        <input
                                            type="radio"
                                            name="video-server"
                                            value={server.id}
                                            checked={activeChutesServerId === server.id}
                                            onChange={() => handleSetChutesServer(server.id)}
                                            className="w-4 h-4 text-indigo-500 bg-gray-900 border-gray-600 focus:ring-indigo-500 focus:ring-2 ring-offset-gray-900"
                                        />
                                        <span className="ml-3 font-medium text-sm text-gray-200">{server.name}</span>
                                    </label>
                                )) : (
                                    <p className="text-red-400 text-sm text-center bg-red-900/20 p-2 rounded">Gagal memuat daftar server.</p>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="pt-6 border-t border-gray-700">
                        <h3 className="font-semibold text-gray-300 text-lg mb-1">Otentikasi Token</h3>
                        <p className="text-xs text-gray-400 mb-3">Token diperlukan untuk akses layanan generate gambar.</p>
                        <div className="p-4 bg-gray-950/50 rounded-lg border border-gray-800">
                            <div className="mb-3">
                                <span className="text-xs text-gray-500 uppercase font-bold tracking-wider">Token Saat Ini</span>
                                <div className="mt-1 flex items-center gap-2 bg-gray-900 p-2 rounded font-mono text-xs text-indigo-300 overflow-hidden">
                                    <span className="truncate">
                                        {token ? `${token.substring(0, 12)}••••••••••••••••${token.substring(token.length - 6)}` : 'Tidak ada token aktif'}
                                    </span>
                                </div>
                            </div>
                            <button
                                onClick={handleRefreshToken}
                                disabled={!!refreshStatus && refreshStatus.includes('Memperbarui')}
                                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 px-4 rounded-lg text-sm transition-colors disabled:bg-gray-700 disabled:text-gray-400 flex items-center justify-center gap-2"
                            >
                                {refreshStatus.includes('Memperbarui') ? (
                                    <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> Memperbarui...</>
                                ) : 'Perbarui Token Sekarang'}
                            </button>
                            {refreshStatus && (
                                <p className={`text-xs text-center mt-3 font-medium ${refreshStatus.includes('Gagal') ? 'text-red-400' : 'text-green-400'}`}>
                                    {refreshStatus}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </Card>
        </div>
    );
};

export default SettingsModal;
