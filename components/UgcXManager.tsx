
import React, { useState, useEffect, useRef } from 'react';
import { dbService } from '../services/db';
import * as ugcXService from '../services/gemini/ugcXService';
import * as seoService from '../services/gemini/seoService';
import * as storyboardService from '../services/gemini/storyboardService';
import { Avatar, Product, Location, UgcXScene, Project, Page, SeoContent } from '../types';
import LoadingOverlay from './LoadingOverlay';
import Card from './Card';
import { DownloadIcon, ClipboardIcon, SparklesIcon, SpeakerWaveIcon, UserGroupIcon, PencilIcon, VideoCameraIcon, ArchiveBoxIcon, UserCircleIcon } from './icons/Icons';
import SeoDisplay from './SeoDisplay';
import ImageEditor from './ImageEditor';
import { useAuth } from '../App';
import Loader from './Loader';

interface UgcXManagerProps {
    setCurrentPage: (page: Page) => void;
}

const AssetSelector: React.FC<{
    items: any[];
    selectedId: string;
    onSelect: (id: string) => void;
    title: string;
    renderItem: (item: any) => React.ReactNode;
    onAddNew: () => void;
}> = ({ items, selectedId, onSelect, title, renderItem, onAddNew }) => (
    <div className="space-y-3">
        <h3 className="text-lg font-bold text-gray-200">{title}</h3>
        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2">
            {items.map(item => (
                <Card 
                    key={item.id} 
                    onClick={() => onSelect(item.id!.toString())}
                    className={`p-1 cursor-pointer transition-all duration-200 border-2 ${selectedId === item.id!.toString() ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-gray-800 bg-gray-900/40 hover:border-gray-600'}`}
                >
                    {renderItem(item)}
                </Card>
            ))}
             <Card 
                onClick={onAddNew}
                className="p-1 cursor-pointer transition-colors duration-200 border-2 border-dashed border-gray-700 hover:border-indigo-500 bg-gray-800/20 flex flex-col items-center justify-center aspect-square"
            >
                <div className="w-8 h-8 bg-indigo-600 rounded-full flex items-center justify-center text-xl font-bold mb-1 shadow-lg">+</div>
                <p className="text-[10px] text-center font-bold leading-tight text-gray-500">Tambah</p>
            </Card>
        </div>
    </div>
);

export const UgcXManager: React.FC<UgcXManagerProps> = ({ setCurrentPage }) => {
    const { token } = useAuth();
    const [avatars, setAvatars] = useState<Avatar[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [locations, setLocations] = useState<Location[]>([]);

    // Simplified Input State
    const [videoIdea, setVideoIdea] = useState<string>('');
    const [contentType, setContentType] = useState<string>('Otomatis (AI Pilih)');
    const [visualFocus, setVisualFocus] = useState<'avatar' | 'hands' | 'product'>('avatar');
    const [selectedAvatarId, setSelectedAvatarId] = useState<string>('');
    const [selectedProductId, setSelectedProductId] = useState<string>('');
    const [selectedLocationId, setSelectedLocationId] = useState<string>('');

    // Workflow State
    const [storyboard, setStoryboard] = useState<UgcXScene[]>([]);
    const [seoContent, setSeoContent] = useState<SeoContent | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [loadingText, setLoadingText] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const [currentStep, setCurrentStep] = useState<'setup' | 'storyboard'>('setup');
    const [editingImage, setEditingImage] = useState<{ image: string; index: number } | null>(null);
    const isCancelledRef = useRef(false);
    const isVideoCancelledRef = useRef(false);

    useEffect(() => {
        const loadData = async () => {
            const [avs, prods, locs] = await Promise.all([
                dbService.getAvatars(),
                dbService.getProducts(),
                dbService.getLocations()
            ]);
            setAvatars(avs);
            setProducts(prods);
            setLocations(locs);
        };
        loadData();
    }, []);

    const handleGenerateConcept = async () => {
        if (!videoIdea.trim()) {
            setError("Tolong masukkan ide video atau brief singkat.");
            return;
        }
        
        setIsLoading(true);
        setError(null);
        setLoadingText("Creative Director sedang merancang storyboard...");
        isCancelledRef.current = false;

        try {
            const product = products.find(p => p.id === parseInt(selectedProductId));
            const sb = await ugcXService.generateUgcXStoryboard(videoIdea, contentType, visualFocus, product?.name);
            setStoryboard(sb);

            setLoadingText("Mengoptimalkan deskripsi SEO...");
            const context = `Gaya: ${contentType}. Fokus: ${visualFocus}. Ide: ${videoIdea}. ${product ? `Produk: ${product.name}` : ''}`;
            const seo = await seoService.generateSeoContent(context);
            setSeoContent(seo);

            setCurrentStep('storyboard');
        } catch (err: any) {
            console.error(err);
            setError("Maaf, AI gagal merumuskan konsep. Silakan coba prompt lain.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleGenerateSceneImage = async (index: number) => {
        if (!token) return;
        const scene = storyboard[index];
        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingImage: true } : s));
        
        try {
            const avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
            const product = products.find(p => p.id === parseInt(selectedProductId));
            const location = locations.find(l => l.id === parseInt(selectedLocationId));

            const image = await ugcXService.composeUgcXImage(
                scene.visual,
                scene.shotType,
                visualFocus,
                token,
                product ? `data:image/jpeg;base64,${product.imageBase64}` : undefined,
                visualFocus === 'avatar' && avatar ? `data:image/jpeg;base64,${avatar.imageBase64}` : undefined,
                location ? `data:image/jpeg;base64,${location.imageBase64}` : undefined
            );

            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, image: `data:image/jpeg;base64,${image}`, isGeneratingImage: false } : s));
        } catch (err) {
            console.error("Visual gen error:", err);
            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingImage: false } : s));
            setError(`Gagal memvisualisasikan adegan ${index + 1}`);
        }
    };

    const handleGenerateVideo = async (index: number) => {
        const scene = storyboard[index];
        if (!scene.image) return;

        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVideo: true, videoError: undefined, videoUrl: undefined } : s));
        isVideoCancelledRef.current = false;

        try {
            let prompt = scene.veoPrompt;
            if (!prompt) {
                setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, videoError: 'Menyusun aksi...' } : s));
                prompt = await ugcXService.generateVeoPromptForScene(scene.visual);
            }

            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, videoError: 'Mengirim ke Server Video...', veoPrompt: prompt } : s));
            const videoBlob = await storyboardService.generateVideoFromImage(scene.image.split(',')[1], prompt);
            
            if (isVideoCancelledRef.current) throw new Error("Dibatalkan");

            const videoUrl = URL.createObjectURL(videoBlob);
            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVideo: false, videoUrl, videoError: undefined } : s));

        } catch (err: any) {
            console.error("Video generation error:", err);
            const msg = err.message.includes("Dibatalkan") ? "Dibatalkan" : (err.status === 429 ? "Server Sibuk, Coba Lagi" : "Gagal Membuat Video");
            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVideo: false, videoError: msg } : s));
        }
    };

    const handleImageEditSave = async (newImage: string) => {
        if (!editingImage) return;
        setStoryboard(prev => prev.map((s, i) => i === editingImage.index ? { ...s, image: newImage } : s));
        setEditingImage(null);
    };

    const handleSaveProject = async () => {
        if (storyboard.length === 0) return;
        setIsLoading(true);
        setLoadingText("Menyimpan ke Riwayat...");
        try {
            const avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
            const product = products.find(p => p.id === parseInt(selectedProductId));
            
            const project: Project = {
                avatarId: avatar?.id || 0,
                productId: product?.id || 0,
                avatarName: visualFocus === 'avatar' ? (avatar?.name || 'Avatar AI') : (visualFocus === 'hands' ? 'POV Tangan' : 'Hanya Produk'),
                productName: `${product?.name || 'Produk'} - ${visualFocus}`,
                storyboard: storyboard.map(s => ({
                    sceneNumber: s.sceneNo,
                    description: `[${s.shotType}] ${s.visual}`,
                    script: s.audio,
                    image: s.image || ''
                })),
                ugcXStoryboard: storyboard,
                createdAt: new Date().toISOString(),
                seoContent: seoContent || undefined,
                type: 'ugc-x'
            };

            await dbService.addProject(project);
            alert("Konsep Iklan Berhasil Disimpan!");
        } catch (err) {
            setError("Gagal menyimpan ke riwayat.");
        } finally {
            setIsLoading(false);
        }
    };

    const reset = () => {
        setCurrentStep('setup');
        setStoryboard([]);
        setSeoContent(null);
        setVideoIdea('');
    };

    return (
        <div className="max-w-6xl mx-auto space-y-8 pb-20">
            {isLoading && <LoadingOverlay text={loadingText} onCancel={() => isCancelledRef.current = true} />}
            
            <header className="text-center space-y-2">
                <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400">
                    UGC-X: AI Concept Magic
                </h1>
                <p className="text-gray-400 text-lg">Ubah ide singkat menjadi konsep video iklan profesional dalam sekejap.</p>
            </header>

            {currentStep === 'setup' ? (
                <div className="max-w-5xl mx-auto space-y-6">
                    <Card className="p-6 md:p-10 space-y-8 bg-gray-900/60 border-indigo-500/20 shadow-2xl">
                        <div className="space-y-3">
                            <label className="text-xl font-bold text-gray-200 flex items-center gap-2">
                                <SparklesIcon className="w-6 h-6 text-indigo-400" />
                                1. Apa ide iklan Anda?
                            </label>
                            <textarea 
                                value={videoIdea}
                                onChange={e => setVideoIdea(e.target.value)}
                                placeholder="Contoh: Iklan serum wajah yang bikin glowing seketika, tunjukkan hasil nyata pemakaian..."
                                className="w-full bg-gray-800/80 border border-gray-700 rounded-2xl p-5 text-white text-lg min-h-[140px] focus:ring-2 focus:ring-indigo-500 transition-all placeholder:text-gray-600 shadow-inner"
                            />
                        </div>

                        <div className="space-y-4">
                            <label className="text-sm font-bold text-gray-400 uppercase tracking-widest ml-1">2. Pilih Fokus Visual</label>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {[
                                    { id: 'avatar', label: 'Avatar + Produk', icon: <UserCircleIcon className="w-5 h-5"/> },
                                    { id: 'hands', label: 'POV Tangan', icon: <SparklesIcon className="w-5 h-5"/> },
                                    { id: 'product', label: 'Hanya Produk', icon: <ArchiveBoxIcon className="w-5 h-5"/> }
                                ].map(opt => (
                                    <button 
                                        key={opt.id}
                                        onClick={() => setVisualFocus(opt.id as any)}
                                        className={`flex items-center justify-center gap-2 p-4 rounded-xl border-2 transition-all font-bold text-sm ${visualFocus === opt.id ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-500/20' : 'bg-gray-800/50 border-gray-700 text-gray-400 hover:bg-gray-700'}`}
                                    >
                                        {opt.icon}
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-6">
                            {visualFocus === 'avatar' && (
                                <AssetSelector 
                                    title="Pilih Kreator (Avatar)"
                                    items={avatars}
                                    selectedId={selectedAvatarId}
                                    onSelect={setSelectedAvatarId}
                                    onAddNew={() => setCurrentPage('asset')}
                                    renderItem={(item: Avatar) => (
                                        <div className="flex flex-col">
                                            <img src={`data:image/jpeg;base64,${item.imageBase64}`} alt={item.name} className="aspect-square w-full object-cover rounded-md" />
                                            <p className="text-[10px] font-bold truncate text-center mt-1 text-gray-400">{item.name}</p>
                                        </div>
                                    )}
                                />
                            )}

                            <AssetSelector 
                                title="Pilih Produk Jagoan"
                                items={products}
                                selectedId={selectedProductId}
                                onSelect={setSelectedProductId}
                                onAddNew={() => setCurrentPage('asset')}
                                renderItem={(item: Product) => (
                                    <div className="flex flex-col">
                                        <div className="aspect-square w-full rounded-md bg-gray-950 flex items-center justify-center p-1">
                                            <img src={`data:image/jpeg;base64,${item.imageBase64}`} alt={item.name} className="max-h-full max-w-full rounded" />
                                        </div>
                                        <p className="text-[10px] font-bold truncate text-center mt-1 text-gray-400">{item.name}</p>
                                    </div>
                                )}
                            />

                            <AssetSelector 
                                title="Latar Belakang (Opsional)"
                                items={locations}
                                selectedId={selectedLocationId}
                                onSelect={(id) => setSelectedLocationId(id === selectedLocationId ? '' : id)}
                                onAddNew={() => setCurrentPage('asset')}
                                renderItem={(item: Location) => (
                                    <div className="flex flex-col">
                                        <img src={`data:image/jpeg;base64,${item.imageBase64}`} alt={item.name} className="aspect-square w-full object-cover rounded-md" />
                                        <p className="text-[10px] font-bold truncate text-center mt-1 text-gray-400">{item.name}</p>
                                    </div>
                                )}
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-gray-800">
                            <div className="space-y-2">
                                <label className="text-sm font-bold text-gray-400 uppercase tracking-widest ml-1">Gaya Konten</label>
                                <select value={contentType} onChange={e => setContentType(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-indigo-500 outline-none transition-all">
                                    <option>Otomatis (AI Pilih)</option>
                                    <option>Unboxing (ASMR Vibe)</option>
                                    <option>POV Review (Edukasi)</option>
                                    <option>Cinematic B-Roll (Estetik)</option>
                                    <option>Mirror Selfie (Lifestyle)</option>
                                    <option>UGC Testimonial (Review)</option>
                                </select>
                            </div>
                            <div className="flex items-end">
                                <button 
                                    onClick={handleGenerateConcept} 
                                    disabled={isLoading} 
                                    className="w-full btn-primary font-black py-4 rounded-2xl text-xl shadow-[0_10px_40px_-10px_rgba(99,102,241,0.5)] hover:scale-[1.01] active:scale-95 transition-all"
                                >
                                🚀 Mulai Sulap Konsep
                                </button>
                            </div>
                        </div>
                    </Card>
                </div>
            ) : (
                <div className="space-y-10 animate-fadeIn">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-gray-900/40 p-4 rounded-2xl border border-gray-800">
                        <div className="px-2">
                            <h2 className="text-xl font-black text-indigo-400 uppercase tracking-tight">Storyboard: {contentType}</h2>
                            <div className="flex items-center gap-2 mt-1">
                                <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full font-bold uppercase border border-indigo-500/30">Fokus: {visualFocus}</span>
                                <p className="text-xs text-gray-500 italic line-clamp-1">"{videoIdea}"</p>
                            </div>
                        </div>
                        <div className="flex gap-2 w-full md:w-auto">
                             <button onClick={reset} className="flex-1 md:flex-none bg-gray-800 hover:bg-gray-700 text-gray-300 px-6 py-2.5 rounded-xl text-sm font-bold border border-gray-700 transition-colors">Ubah Ide</button>
                             <button onClick={handleSaveProject} className="flex-1 md:flex-none bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-indigo-500/20 transition-colors">Simpan Proyek</button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {storyboard.map((scene, idx) => (
                            <Card key={idx} className="flex flex-col overflow-hidden bg-gray-950/40 border-gray-800 group hover:border-indigo-500/50 transition-all duration-500">
                                <div className="relative aspect-[9/16] bg-gray-900 flex items-center justify-center overflow-hidden">
                                    {scene.videoUrl ? (
                                        <div className="relative w-full h-full group/video">
                                            <video src={scene.videoUrl} className="w-full h-full object-cover" controls loop autoPlay muted />
                                            <div className="absolute top-4 right-4 z-10 flex gap-2 opacity-0 group-hover/video:opacity-100 transition-opacity">
                                                <button onClick={() => handleGenerateVideo(idx)} className="bg-indigo-600/80 p-2 rounded-lg text-white" title="Ulang Video">
                                                    <VideoCameraIcon className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    ) : scene.image ? (
                                        <>
                                            <img src={scene.image} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" alt="Scene Visual" />
                                            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-4">
                                                <button onClick={() => setEditingImage({ image: scene.image!, index: idx })} className="bg-white text-black px-6 py-2.5 rounded-xl font-black flex items-center gap-2 text-sm shadow-xl active:scale-95 transition-all">
                                                    <PencilIcon className="w-4 h-4" /> Edit Gambar
                                                </button>
                                                <button onClick={() => handleGenerateVideo(idx)} className="bg-indigo-600 text-white px-6 py-2.5 rounded-xl font-black flex items-center gap-2 text-sm shadow-xl active:scale-95 transition-all">
                                                    <VideoCameraIcon className="w-4 h-4" /> Buat Video
                                                </button>
                                                <button onClick={() => handleGenerateSceneImage(idx)} className="bg-gray-700 text-white px-6 py-2.5 rounded-xl font-black flex items-center gap-2 text-sm shadow-xl active:scale-95 transition-all border border-gray-600">
                                                    <SparklesIcon className="w-4 h-4" /> Regenerate Gambar
                                                </button>
                                            </div>
                                        </>
                                    ) : (
                                        <button 
                                            onClick={() => handleGenerateSceneImage(idx)}
                                            disabled={scene.isGeneratingImage}
                                            className="w-full h-full flex flex-col items-center justify-center gap-5 hover:bg-gray-800/50 transition-all group/btn"
                                        >
                                            {scene.isGeneratingImage ? (
                                                <div className="flex flex-col items-center gap-3">
                                                    <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                                                    <span className="text-[10px] text-indigo-400 font-black uppercase tracking-widest">AI Sedang Melukis...</span>
                                                </div>
                                            ) : (
                                                <>
                                                    <div className="w-20 h-20 bg-indigo-600/10 rounded-3xl flex items-center justify-center ring-1 ring-indigo-500/30 group-hover/btn:scale-110 group-hover/btn:bg-indigo-600/20 transition-all duration-500">
                                                        <SparklesIcon className="w-10 h-10 text-indigo-400" />
                                                    </div>
                                                    <div className="text-center space-y-1">
                                                        <span className="text-gray-400 font-black tracking-widest text-xs uppercase block">Generate Visual</span>
                                                        <span className="text-[10px] text-gray-600 uppercase font-bold">Adegan {scene.sceneNo}</span>
                                                    </div>
                                                </>
                                            )}
                                        </button>
                                    )}

                                    {scene.isGeneratingVideo && (
                                        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-20">
                                            <div className="w-12 h-12 border-4 border-dashed rounded-full animate-spin border-indigo-400 mb-4"></div>
                                            <p className="text-white font-black text-xs uppercase tracking-widest">{scene.videoError || 'Membangun Video...'}</p>
                                            <button onClick={() => isVideoCancelledRef.current = true} className="mt-4 text-[10px] text-red-400 font-bold uppercase hover:underline">Hentikan</button>
                                        </div>
                                    )}

                                    <div className="absolute top-4 left-4 bg-indigo-600/90 backdrop-blur-md px-3 py-1.5 rounded-lg text-[10px] font-black shadow-2xl border border-white/10">
                                        SCENE {scene.sceneNo} • {scene.duration}s
                                    </div>
                                    <div className="absolute top-4 right-4 bg-black/60 px-2 py-1.5 rounded-lg text-[10px] font-black text-indigo-300 backdrop-blur-md border border-indigo-500/30">
                                        {scene.shotType}
                                    </div>
                                </div>
                                <div className="p-6 flex-grow space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                                            <div className="w-2 h-2 rounded-full bg-pink-500 shadow-[0_0_10px_rgba(236,72,153,0.5)]"></div> Visual & Action
                                        </label>
                                        <p className="text-sm text-gray-300 leading-relaxed font-medium">{scene.visual}</p>
                                    </div>
                                    <div className="space-y-2 pt-4 border-t border-gray-800/50">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                                            <div className="w-2 h-2 rounded-full bg-teal-500 shadow-[0_0_10px_rgba(20,184,166,0.5)]"></div> Script / VO
                                        </label>
                                        <p className="text-base text-white leading-relaxed italic font-bold">"{scene.audio}"</p>
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        <Card className="p-8 bg-gray-900/60 border-indigo-500/10 shadow-2xl">
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-2xl font-black text-indigo-400 flex items-center gap-3">
                                    <SpeakerWaveIcon className="w-7 h-7" />
                                    Naskah Gabungan
                                </h3>
                                <button onClick={() => {
                                    const full = storyboard.map(s => s.audio).join('\n\n');
                                    navigator.clipboard.writeText(full);
                                    alert("Skrip disalin ke clipboard!");
                                }} className="text-xs bg-gray-800 border border-gray-700 px-5 py-2.5 rounded-xl flex items-center gap-2 font-black text-gray-300 hover:bg-gray-700 transition-all hover:scale-105 active:scale-95">
                                    <ClipboardIcon className="w-4 h-4" /> SALIN SKRIP
                                </button>
                            </div>
                            <div className="bg-black/40 p-6 rounded-2xl text-gray-300 text-base whitespace-pre-wrap leading-relaxed border border-gray-800 shadow-inner max-h-[400px] overflow-y-auto custom-scrollbar">
                                {storyboard.map(s => s.audio).join('\n\n')}
                            </div>
                        </Card>

                        {seoContent && <SeoDisplay content={seoContent} />}
                    </div>
                </div>
            )}

            {editingImage && (
                <ImageEditor 
                    src={editingImage.image} 
                    onSave={handleImageEditSave} 
                    onClose={() => setEditingImage(null)} 
                />
            )}

            {error && (
                <div className="max-w-md mx-auto p-5 bg-red-900/20 border border-red-500/30 rounded-2xl text-red-400 text-center font-bold shadow-2xl animate-bounce mt-10">
                    ⚠️ {error}
                </div>
            )}
        </div>
    );
};

export default UgcXManager;
