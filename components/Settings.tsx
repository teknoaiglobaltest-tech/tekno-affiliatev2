
import React, { useState, useEffect, useCallback } from 'react';
import { GoogleGenAI } from "@google/genai";
import { dbService } from '../services/db';
import { reinitializeAiClient } from '../services/gemini/aiService';
import { ApiKey } from '../types';
import Card from './Card';
import { CheckIcon, TrashIcon, ClipboardIcon, PlusIcon } from './icons/Icons';

interface SettingsProps {
    isOpen: boolean;
    onClose: () => void;
}

const Settings: React.FC<SettingsProps> = ({ isOpen, onClose }) => {
    const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
    const [newApiKey, setNewApiKey] = useState('');
    const [activeKeyId, setActiveKeyId] = useState<number | null>(null);
    const [editingKeyId, setEditingKeyId] = useState<number | null>(null);
    const [editingValues, setEditingValues] = useState<{ name: string; key: string }>({ name: '', key: '' });
    const [testResults, setTestResults] = useState<Record<number, { status: 'success' | 'error' | 'testing'; message: string }>>({});
    const [isLoading, setIsLoading] = useState(true);

    const loadSettings = useCallback(async () => {
        setIsLoading(true);
        try {
            const [keys, activeIdSetting] = await Promise.all([
                dbService.getApiKeys(),
                dbService.getSetting('activeApiKeyId'),
            ]);
            setApiKeys(keys.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()));
            setActiveKeyId(activeIdSetting?.value as number | null);
        } catch (error) {
            console.error("Failed to load settings:", error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isOpen) {
            loadSettings();
        }
    }, [isOpen, loadSettings]);

    const handleSaveNewKey = async () => {
        if (!newApiKey.trim()) return;
        try {
            const newKeyData: Omit<ApiKey, 'id'> = {
                name: `Kunci API ${apiKeys.length + 1}`,
                key: newApiKey.trim(),
                createdAt: new Date().toISOString(),
            };
            const newId = await dbService.addApiKey(newKeyData);
            setNewApiKey('');
            await handleSetActiveKey(newId); // Activate the new key immediately
            await loadSettings(); // Reload the list to show the new key
        } catch (error) {
            console.error("Failed to save and activate new API key:", error);
        }
    };

    const handleDeleteKey = async (id: number) => {
        try {
            await dbService.deleteApiKey(id);
            if (activeKeyId === id) {
                await handleSetActiveKey(null);
            }
            await loadSettings();
        } catch (error) {
            console.error("Failed to delete API key:", error);
        }
    };

    const handleSetActiveKey = async (id: number | null) => {
        try {
            await dbService.addSetting({ key: 'activeApiKeyId', value: id });
            setActiveKeyId(id);
            await reinitializeAiClient();
        } catch (error) {
            console.error("Failed to set active API key:", error);
        }
    };

    const handleTestKey = async (id: number, key: string) => {
        setTestResults(prev => ({ ...prev, [id]: { status: 'testing', message: 'Menguji...' } }));
        try {
            const testAi = new GoogleGenAI({ apiKey: key });
            await testAi.models.generateContent({model: 'gemini-2.5-flash', contents: 'test'});
            setTestResults(prev => ({ ...prev, [id]: { status: 'success', message: 'Aktif' } }));
        } catch (err) {
            setTestResults(prev => ({ ...prev, [id]: { status: 'error', message: 'Gagal' } }));
        } finally {
            setTimeout(() => setTestResults(prev => {
                const newResults = { ...prev };
                delete newResults[id];
                return newResults;
            }), 3000);
        }
    };
    
    const handleStartEdit = (key: ApiKey) => {
        setEditingKeyId(key.id!);
        setEditingValues({ name: key.name, key: key.key });
    };

    const handleCancelEdit = () => {
        setEditingKeyId(null);
        setEditingValues({ name: '', key: '' });
    };

    const handleSaveEdit = async () => {
        if (!editingKeyId || !editingValues.name.trim() || !editingValues.key.trim()) return;
        try {
            const keyToUpdate = apiKeys.find(k => k.id === editingKeyId);
            if (keyToUpdate) {
                await dbService.updateApiKey({ ...keyToUpdate, name: editingValues.name, key: editingValues.key });
                handleCancelEdit();
                await loadSettings();
            }
        } catch (error) {
            console.error("Failed to update API key:", error);
        }
    };

    const handlePasteKey = async () => {
        try {
            const text = await navigator.clipboard.readText();
            if (text) {
                setNewApiKey(text.trim());
            }
        } catch (err) {
            console.error('Failed to read clipboard contents: ', err);
        }
    };
    
    if (!isOpen) return null;

    const maskedKey = (key: string) => `${key.substring(0, 5)}...${key.substring(key.length - 4)}`;

    return (
        <div className="fixed inset-0 bg-gray-900/80 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
            <Card className="w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                <div className="p-4 border-b border-gray-700 flex justify-between items-center">
                    <h2 className="text-xl font-bold text-indigo-400">Pengaturan Kunci API</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white text-3xl">&times;</button>
                </div>

                <div className="p-4 space-y-4 overflow-y-auto">
                    {isLoading ? <p>Memuat...</p> : (
                        <div className="space-y-2">
                             {apiKeys.map(apiKey => (
                                <div key={apiKey.id} className="p-3 bg-gray-900/50 rounded-lg">
                                {editingKeyId === apiKey.id ? (
                                    <div className="space-y-2">
                                        <input type="text" value={editingValues.name} onChange={e => setEditingValues(v => ({...v, name: e.target.value}))} className="w-full bg-gray-700 p-1 rounded text-sm" />
                                        <input type="password" value={editingValues.key} onChange={e => setEditingValues(v => ({...v, key: e.target.value}))} className="w-full bg-gray-700 p-1 rounded text-sm" />
                                        <div className="flex gap-2 justify-end">
                                            <button onClick={handleCancelEdit} className="text-xs bg-gray-600 px-2 py-1 rounded">Batal</button>
                                            <button onClick={handleSaveEdit} className="text-xs bg-green-600 px-2 py-1 rounded">Simpan</button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                                        <div className="w-full sm:w-24 text-center">
                                            {activeKeyId === apiKey.id ? (
                                                <span className="flex items-center justify-center gap-1 text-xs font-semibold text-green-400 bg-green-900/50 px-2 py-1 rounded-full">
                                                    <CheckIcon className="w-3 h-3" />
                                                    Aktif
                                                </span>
                                            ) : (
                                                <button 
                                                    onClick={() => handleSetActiveKey(apiKey.id!)}
                                                    className="text-xs bg-gray-600 hover:bg-indigo-600 text-white font-semibold py-1.5 px-3 rounded-md transition-colors w-full sm:w-auto"
                                                >
                                                    Aktifkan
                                                </button>
                                            )}
                                        </div>
                                        <div className="flex-grow w-full sm:w-auto">
                                            <p className="font-semibold text-gray-200">{apiKey.name}</p>
                                            <p className="text-xs text-gray-400 font-mono break-all">{maskedKey(apiKey.key)}</p>
                                        </div>
                                        <div className="flex items-center gap-2 self-end sm:self-center">
                                            <button onClick={() => handleTestKey(apiKey.id!, apiKey.key)} className={`text-xs px-2 py-1 rounded-md transition-colors flex items-center gap-1 ${testResults[apiKey.id!] ? (testResults[apiKey.id!].status === 'success' ? 'bg-green-600' : 'bg-red-600') : 'bg-gray-600 hover:bg-gray-500'}`}>
                                                {testResults[apiKey.id!]?.status === 'testing' && <div className="w-3 h-3 border-2 border-dashed rounded-full animate-spin border-white"></div>}
                                                {testResults[apiKey.id!] ? testResults[apiKey.id!].message : 'Tes'}
                                            </button>
                                            <button onClick={() => handleStartEdit(apiKey)} className="p-1.5 text-gray-400 hover:text-white"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg></button>
                                            <button onClick={() => handleDeleteKey(apiKey.id!)} className="p-1.5 text-gray-400 hover:text-red-500"><TrashIcon className="h-4 w-4" /></button>
                                        </div>
                                    </div>
                                )}
                                </div>
                            ))}
                        </div>
                    )}
                     <div className="mt-2 text-xs text-center text-gray-500">
                        {apiKeys.length === 0 ? "Tidak ada kunci tersimpan. Tambahkan satu untuk memulai." : "Pilih satu kunci untuk dijadikan aktif."}
                    </div>
                </div>
                
                <div className="p-4 border-t border-gray-700 space-y-3">
                     <h3 className="font-semibold text-gray-300">Tambah Kunci Baru</h3>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <input
                            type="password"
                            value={newApiKey}
                            onChange={(e) => setNewApiKey(e.target.value)}
                            className="flex-grow bg-gray-700 border border-gray-600 rounded-lg p-2 text-white"
                            placeholder="Masukkan kunci API Gemini baru..."
                        />
                        <div className="flex gap-2 shrink-0 self-end sm:self-auto">
                            <button
                                onClick={handlePasteKey}
                                className="px-4 py-2 rounded-lg bg-gray-600 text-white hover:bg-gray-500 transition-colors text-sm font-semibold"
                                title="Tempel dari clipboard"
                            >
                                Tempel
                            </button>
                            <button
                                onClick={handleSaveNewKey}
                                disabled={!newApiKey.trim()}
                                className="p-2.5 rounded-lg bg-green-600 text-white hover:bg-green-700 transition-colors disabled:bg-gray-600"
                                title="Simpan & Aktifkan"
                            >
                                <CheckIcon className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                    <div className="p-2 bg-gray-900/50 border border-gray-700 rounded-lg text-xs text-gray-400">
                        <p>Kunci API disimpan <strong>hanya di browser Anda</strong>. Jika tidak ada kunci yang aktif, aplikasi akan menggunakan kunci default sistem.</p>
                    </div>
                </div>
            </Card>
        </div>
    );
};

export default Settings;
