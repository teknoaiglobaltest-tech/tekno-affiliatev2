
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { dbService } from '../services/db';
import * as ugcService from '../services/gemini/ugcService';
import * as storyboardService from '../services/gemini/storyboardService';
import * as seoService from '../services/gemini/seoService';
import * as ttsService from '../services/gemini/ttsService';
import { Avatar, Product, Scene, Project, Page, SeoContent } from '../types';
import LoadingOverlay from './LoadingOverlay';
import Card from './Card';
import { DownloadIcon, ClipboardIcon, CheckIcon, SparklesIcon, ExternalLinkIcon, VideoCameraIcon, SpeakerWaveIcon, UserCircleIcon, ArchiveBoxIcon, PencilIcon } from './icons/Icons';
import SeoDisplay from './SeoDisplay';
import ImageEditor from './ImageEditor';
import Loader from './Loader';
import { useAuth } from '../App';

type Step = 'setup' | 'storyboard' | 'final';
type VoiceOverStyle = 'narasi' | 'lypsing';
type SceneTab = 'image' | 'video1' | 'video2';
type UGCMode = 'avatar' | 'faceless';

interface GeneralProductManagerProps {
    setCurrentPage: (page: Page) => void;
}

const UGC_ANGLES = [
    'Review Jujur',
    'Iklan Produk Sinematik (Cinematic)',
    'Unboxing & First Impression',
    'Problem & Solusi',
    'Before & After',
    'Life Hack / Tips Cerdas',
    'Get Ready With Me (GRWM)',
    'Lainnya...',
];

const LANGUAGE_STYLES = [
    'Santai / Slang (Gen Z)',
    'Formal & Terpercaya',
    'Antusias / Ceria (High Energy)',
    'Bercerita (Storytelling)',
    'To-the-point / Informatif',
];

const VISUAL_FOCUS_OPTIONS = [
    'Tangan (Hands)',
    'Leher & Bahu (Neck & Shoulder)',
    'Telinga (Ear)',
    'Kaki (Feet)',
    'Wajah Close-up (Lips/Eyes)',
    'Produk Saja (Product Only)',
];

const FEMALE_VOICES = [ { name: 'Zephyr', description: 'Cerah, bersemangat, ringan' }, { name: 'Kore', description: 'Tegas, profesional, percaya diri' }, { name: 'Leda', description: 'Muda, segar, lincah' }, { name: 'Aoede', description: 'Ringan, santai, mengalir alami' }, { name: 'Callirrhoe', description: 'Tenang, rileks, ramah' }, { name: 'Autonoe', description: 'Cerah, hangat, optimis' }, { name: 'Despina', description: 'Halus, elegan, profesional' }, { name: 'Erinome', description: 'Jernih, ringan, mudah dipahami' }, { name: 'Laomedeia', description: 'Ceria, optimis, positif' }, { name: 'Achernar', description: 'Lembut, sopan, bersahabat' }, { name: 'Gacrux', description: 'Dewasa, tenang, berwawa' }, { name: 'Sulafat', description: 'Hangat, ramah, empatik' } ];
const MALE_VOICES = [ { name: 'Puck', description: 'Ceria, energik, positif' }, { name: 'Charon', description: 'Informatif, jelas, profesional' }, { name: 'Fenrir', description: 'Antusias, ekspresif, penuh energi' }, { name: 'Orus', description: 'Tegas, mantap, authoritative' }, { name: 'Enceladus', description: 'Lembut, natural, bernapas' }, { name: 'Iapetus', description: 'Jernih, tegas, fokus' }, { name: 'Umbriel', description: 'Santai, ramah, fleksibel' }, { name: 'Algieba', description: 'Halus, elegan, berkelas' }, { name: 'Algenib', description: 'Berat, berkarakter, unik' }, { name: 'Rasalgethi', description: 'Informatif, netral, terstruktur' }, { name: 'Alnilam', description: 'Tegas, profesional, kuat' }, { name: 'Schedar', description: 'Seimbang, natural, stabil' }, { name: 'Pulcherrima', description: 'Tegas, fokus, dominan' }, { name: 'Achird', description: 'Ramah, bersahabat, ringan' }, { name: 'Zubenelgenubi', description: 'Santai, informal, natural' }, { name: 'Vindemiatrix', description: 'Lembut, tenang, penuh empati' }, { name: 'Sadachbia', description: 'Ceria, hidup, enerjik' }, { name: 'Sadaltager', description: 'Pintar, tenang, seperti mentor' } ];
const TTS_STYLES = [
    { value: '', label: 'Natural (Tanpa Gaya)' },
    { value: 'cheerful', label: 'Ceria & Bersemangat' },
    { value: 'professional', label: 'Profesional & Informatif' },
    { value: 'calm', label: 'Tenang & Meyakinkan' },
    { value: 'energetic', label: 'Enerjik & Antusias' },
    { value: 'sad', label: 'Sedih & Empatik' },
    { value: 'whispering', label: 'Berbisik & Intim' },
    { value: 'isi sendiri', label: 'Isi Sendiri...' }
];

function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function createWavBlob(decodedPcmData: Uint8Array): Blob {
    const SAMPLE_RATE = 24000;
    const NUM_CHANNELS = 1;
    const header = new ArrayBuffer(44);
    const view = new DataView(header);
    const dataSize = decodedPcmData.length;
    const bitsPerSample = 16;
    const blockAlign = NUM_CHANNELS * (bitsPerSample / 8);

    function writeString(view: DataView, offset: number, str: string) {
        for (let i = 0; i < str.length; i++) {
            view.setUint8(offset + i, str.charCodeAt(i));
        }
    }

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, NUM_CHANNELS, true);
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);

    return new Blob([view, decodedPcmData], { type: 'audio/wav' });
}

const cancellableRetry = async <T,>(
  asyncFn: () => Promise<T>,
  options: {
    maxRetries?: number;
    delayMs?: number;
    onRetry: (attempt: number, error: any) => void;
    isCancelled: () => boolean;
  }
): Promise<T> => {
  const { maxRetries = 5, delayMs = 2000, onRetry, isCancelled } = options;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    if (isCancelled()) {
      throw new Error("Operation cancelled by user.");
    }
    try {
      return await asyncFn();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) {
        const delay = delayMs * Math.pow(2, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
};

const AssetSelector: React.FC<{
    items: any[];
    selectedId: string;
    onSelect: (id: string) => void;
    title: string;
    renderItem: (item: any) => React.ReactNode;
    onAddNew: () => void;
}> = ({ items, selectedId, onSelect, title, renderItem, onAddNew }) => (
    <div className="space-y-3">
        <h3 className="text-lg font-semibold text-gray-200">{title}</h3>
        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2">
            {items.map(item => (
                <Card 
                    key={item.id} 
                    onClick={() => onSelect(item.id!.toString())}
                    className={`p-1 cursor-pointer transition-colors duration-200 ${selectedId === item.id!.toString() ? 'border-indigo-500 ring-2 ring-indigo-500' : 'border-gray-700'}`}
                >
                    {renderItem(item)}
                </Card>
            ))}
             <Card 
                onClick={onAddNew}
                className="p-1 cursor-pointer transition-colors duration-200 border-gray-600 hover:border-indigo-500 bg-gray-700/50 flex flex-col items-center justify-center aspect-square"
            >
                <div className="w-8 h-8 bg-indigo-600 rounded-full flex items-center justify-center text-xl font-bold mb-1">+</div>
                <p className="text-[10px] text-center font-semibold leading-tight">Buat Baru</p>
            </Card>
        </div>
    </div>
);

export const GeneralProductManager: React.FC<GeneralProductManagerProps> = ({ setCurrentPage }) => {
  const { token } = useAuth();
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  
  const [ugcMode, setUgcMode] = useState<UGCMode>('avatar');
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>('');
  const [visualFocus, setVisualFocus] = useState<string>('Tangan (Hands)');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [sceneCount, setSceneCount] = useState<number>(4);
  const [language, setLanguage] = useState<string>('Bahasa Indonesia');
  const [contentAngle, setContentAngle] = useState<string>(UGC_ANGLES[0]);
  const [customAngle, setCustomAngle] = useState<string>('');
  const [languageStyle, setLanguageStyle] = useState<string>(LANGUAGE_STYLES[0]);
  const [hookStyle, setHookStyle] = useState<string>('sesuaikan gaya promosi');
  const [customHook, setCustomHook] = useState<string>('');
  const [cta, setCta] = useState<string>('Cek Keranjang Kiri Bawah');
  const [customCta, setCustomCta] = useState<string>('');
  const [voiceOverStyle, setVoiceOverStyle] = useState<VoiceOverStyle>('lypsing');

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingText, setLoadingText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const [storyboard, setStoryboard] = useState<Scene[]>([]);
  const [seoContent, setSeoContent] = useState<SeoContent | null>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [currentStep, setCurrentStep] = useState<Step>('setup');
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [copiedScriptIndex, setCopiedScriptIndex] = useState<number | null>(null);
  const [editingImage, setEditingImage] = useState<{ image: string; index: number } | null>(null);
  const [openVeoAccordion, setOpenVeoAccordion] = useState<string | null>(null);
  const isCancelledRef = useRef(false);
  const [activeTabs, setActiveTabs] = useState<Record<number, SceneTab>>({});
  
  // TTS State
  const [fullScript, setFullScript] = useState('');
  const [ttsSaveStatus, setTtsSaveStatus] = useState('');
  const [isTtsLoading, setIsTtsLoading] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [selectedTtsGender, setSelectedTtsGender] = useState<'Wanita' | 'Pria'>('Wanita');
  const [selectedTtsVoice, setSelectedTtsVoice] = useState<string>(FEMALE_VOICES[0].name);
  const [selectedTtsStyle, setSelectedTtsStyle] = useState<string>('');
  const [customTtsStyle, setCustomTtsStyle] = useState<string>('');
  const isGenerationCancelledRef = useRef(false);

  const fetchData = useCallback(async () => {
    try {
      const [avatarsData, productsData] = await Promise.all([
        dbService.getAvatars(),
        dbService.getProducts(),
      ]);
      setAvatars(avatarsData);
      setProducts(productsData);
    } catch (err) {
      console.error("Failed to fetch data:", err);
      setError("Gagal memuat data dari database.");
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (ugcMode === 'avatar' && selectedAvatarId) {
      const selectedAvatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
      if (selectedAvatar?.gender) {
        setSelectedTtsGender(selectedAvatar.gender);
      }
    } else if (ugcMode === 'faceless') {
        setVoiceOverStyle('narasi');
    }
  }, [selectedAvatarId, avatars, ugcMode]);
  
  useEffect(() => {
    setSelectedTtsVoice(selectedTtsGender === 'Wanita' ? FEMALE_VOICES[0].name : MALE_VOICES[0].name);
  }, [selectedTtsGender]);

  const handleGenerateStoryboard = async () => {
    const finalHook = hookStyle === 'isi sendiri' ? customHook : hookStyle;
    const finalAngle = contentAngle === 'Lainnya...' ? customAngle : contentAngle;
    const finalCta = cta === 'Isi Sendiri...' ? customCta : cta;

    if (ugcMode === 'avatar' && !selectedAvatarId) {
        setError("Silakan pilih Kreator/Avatar terlebih dahulu.");
        return;
    }
    if (!selectedProductId || !finalAngle.trim() || !finalHook.trim() || !finalCta.trim()) {
      setError("Silakan lengkapi semua pilihan konsep iklan terlebih dahulu.");
      return;
    }
    setError(null);
    setIsLoading(true);
    setStoryboard([]);
    isCancelledRef.current = false;
    
    try {
      const product = products.find(p => p.id === parseInt(selectedProductId));
      let avatar: Avatar | undefined;
      
      if (ugcMode === 'avatar') {
          avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
          if (!avatar) throw new Error("Avatar tidak ditemukan.");
      } else {
          avatar = { name: 'Faceless Creator', imageBase64: '', gender: selectedTtsGender }; 
      }

      if (!product) throw new Error("Produk tidak ditemukan.");
      if (!token) throw new Error("Token otentikasi tidak ditemukan.");
      
      setLoadingText("Membuat naskah UGC...");
      const generatedStoryboardText = await cancellableRetry(
        () => ugcService.generateUgcScript(
            product, 
            finalAngle, 
            sceneCount, 
            language, 
            finalHook, 
            ugcMode,
            voiceOverStyle,
            languageStyle,
            ugcMode === 'avatar' ? avatar!.name : undefined, 
            ugcMode === 'faceless' ? visualFocus : undefined
        ),
        {
          onRetry: (attempt) => setLoadingText(`Gagal membuat naskah. Mencoba lagi... (${attempt}/5)`),
          isCancelled: () => isCancelledRef.current
        }
      );

      if (generatedStoryboardText.length > 0) {
        const lastSceneIndex = generatedStoryboardText.length - 1;
        generatedStoryboardText[lastSceneIndex].script = `${generatedStoryboardText[lastSceneIndex].script} ${finalCta}.`;
      }
      
      const scenes: Scene[] = [];
      for (let i = 0; i < generatedStoryboardText.length; i++) {
        if (isCancelledRef.current) throw new Error("Operation cancelled by user.");
        setLoadingText(`Membuat gambar adegan ${i + 1}/${sceneCount}...`);
        const sceneText = generatedStoryboardText[i];
        
        const sceneImage = await cancellableRetry(
          () => ugcService.composeUgcSceneImage(
              product.imageBase64, 
              sceneText.description, 
              ugcMode,
              token,
              ugcMode === 'avatar' ? avatar!.imageBase64 : undefined,
              ugcMode === 'faceless' ? visualFocus : undefined
          ),
          {
            onRetry: (attempt) => setLoadingText(`Gagal adegan ${i + 1}. Mencoba lagi... (${attempt}/5)`),
            isCancelled: () => isCancelledRef.current
          }
        );
        
        scenes.push({
          sceneNumber: i + 1,
          description: sceneText.description,
          script: sceneText.script,
          image: `data:image/jpeg;base64,${sceneImage}`
        });
      }
      setStoryboard(scenes);
      setCurrentStep('storyboard');
    } catch (err: any) {
      console.error(err);
      if (err.message.includes("cancelled")) {
        setError("Proses dihentikan oleh pengguna.");
      } else {
        setError(err.message || "Terjadi kesalahan saat membuat storyboard.");
      }
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleRegenerateScene = async (index: number) => {
    const sceneToRegen = storyboard[index];
    if (!sceneToRegen || sceneToRegen.isRegenerating) return;

    setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isRegenerating: true } : s));
    setError(null);
    
    try {
        const product = products.find(p => p.id === parseInt(selectedProductId));
        if (!product || !token) throw new Error("Aset tidak valid.");
        
        let avatarBase64: string | undefined;
        if (ugcMode === 'avatar') {
            const avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
            avatarBase64 = avatar?.imageBase64;
        }

        const newImageBase64 = await ugcService.composeUgcSceneImage(
            product.imageBase64, 
            sceneToRegen.description,
            ugcMode,
            token,
            avatarBase64,
            ugcMode === 'faceless' ? visualFocus : undefined
        );
        const newImage = `data:image/jpeg;base64,${newImageBase64}`;
        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, image: newImage, isRegenerating: false } : s));
    } catch (err) {
        console.error("Gagal membuat ulang adegan:", err);
        setError(`Gagal membuat ulang gambar untuk Adegan ${index + 1}.`);
        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isRegenerating: false } : s));
    }
  };

  const handleScriptChange = (index: number, newScript: string) => {
    const updatedStoryboard = [...storyboard];
    updatedStoryboard[index].script = newScript;
    setStoryboard(updatedStoryboard);
  };

  const handleDescriptionChange = (index: number, newDescription: string) => {
    const updatedStoryboard = [...storyboard];
    updatedStoryboard[index].description = newDescription;
    setStoryboard(updatedStoryboard);
  };

  const autoSaveProject = async (storyboardToSave: Scene[], seoToSave: SeoContent | null): Promise<number> => {
      const product = products.find(p => p.id === parseInt(selectedProductId));
      if (!product) throw new Error("Produk tidak ditemukan.");
      
      let avatarId = 0;
      let avatarName = 'Faceless';
      if (ugcMode === 'avatar') {
         const avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
         if (avatar) {
             avatarId = avatar.id!;
             avatarName = avatar.name;
         }
      }
  
      const project: Project = {
        avatarId: avatarId,
        productId: product.id!,
        avatarName: avatarName,
        productName: `${product.name} (UGC ${ugcMode === 'faceless' ? 'Faceless' : ''})`,
        storyboard: storyboardToSave,
        createdAt: new Date().toISOString(),
        seoContent: seoToSave || undefined
      };
      const newId = await dbService.addProject(project);
      return newId;
  };
  
  const handleGenerateFinalAssets = async () => {
    const product = products.find(p => p.id === parseInt(selectedProductId));

    if (!product) { setError("Produk tidak ditemukan."); return; }

    setIsLoading(true);
    setError(null);
    isCancelledRef.current = false;
    try {
        setLoadingText("Membuat prompt video UGC...");
        const prompts = await cancellableRetry(
          () => ugcService.generateUgcVeoPrompts(storyboard, language, voiceOverStyle, ugcMode, selectedTtsVoice),
          {
            onRetry: (attempt) => setLoadingText(`Gagal membuat prompt. Mencoba lagi... (${attempt}/5)`),
            isCancelled: () => isCancelledRef.current,
          }
        );
        
        const finalStoryboard = storyboard.map((scene, index) => ({ ...scene, veoPrompts: prompts[index] }));
        setStoryboard(finalStoryboard);

        if (isCancelledRef.current) throw new Error("Dibatalkan");

        setLoadingText("Membuat konten SEO...");
        const context = `Iklan video UGC untuk produk '${product.name}'. Naskah: ${finalStoryboard.map(s => s.script).join(' ')}`;
        const generatedSeo = await seoService.generateSeoContent(context);
        setSeoContent(generatedSeo);
        
        if (isCancelledRef.current) throw new Error("Dibatalkan");

        setLoadingText("Menyimpan proyek...");
        const newProjectId = await autoSaveProject(finalStoryboard, generatedSeo);
        setProjectId(newProjectId);
        const initialFullScript = finalStoryboard.map(s => s.script).join('\n\n');
        setFullScript(initialFullScript);
        setCurrentStep('final');

    } catch (err: any) {
       if (err.message.includes("cancelled")) { setError("Proses dihentikan."); }
       else { setError("Gagal membuat hasil akhir."); }
    } finally {
      setIsLoading(false);
    }
  };

    const handleGenerateSceneVideos = async (index: number) => {
        isGenerationCancelledRef.current = false;
        const scene = storyboard[index];
        if (!scene || !scene.image) return;
    
        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVideo1: true, isGeneratingVideo2: true, video1Error: 'Membuat Video 1...', video2Error: 'Membuat Video 2...', video1Url: undefined, video2Url: undefined } : s));
        setActiveTabs(prev => ({ ...prev, [index]: 'video1' }));
    
        try {
            // Sequential generation to avoid overwhelming API in early storyboard review if called individually
            const optimizedPrompts = await storyboardService.optimizeScenesForVideo(scene.description);
            if (isGenerationCancelledRef.current) throw new Error("Dibatalkan");
            
            const videoBlob1 = await cancellableRetry(
                () => storyboardService.generateVideoFromImage(scene.image.split(',')[1], optimizedPrompts[0]),
                {
                    onRetry: (attempt, error: any) => {
                        const message = (error as any).status === 429 ? `Server sibuk. Mencoba lagi... (${attempt}/5)` : `Gagal Video 1. Mencoba lagi... (${attempt}/5)`;
                        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, video1Error: message } : s));
                    },
                    isCancelled: () => isGenerationCancelledRef.current,
                }
            );
            if (isGenerationCancelledRef.current) throw new Error("Dibatalkan");
    
            const videoUrl1 = URL.createObjectURL(videoBlob1);
            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVideo1: false, video1Url: videoUrl1, video1Error: undefined } : s));
            setActiveTabs(prev => ({ ...prev, [index]: 'video2' }));
    
            const videoBlob2 = await cancellableRetry(
                () => storyboardService.generateVideoFromImage(scene.image.split(',')[1], optimizedPrompts[1]),
                {
                    onRetry: (attempt, error: any) => {
                        const message = (error as any).status === 429 ? `Server sibuk. Mencoba lagi... (${attempt}/5)` : `Gagal Video 2. Mencoba lagi... (${attempt}/5)`;
                        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, video2Error: message } : s));
                    },
                    isCancelled: () => isGenerationCancelledRef.current,
                }
            );
            if (isGenerationCancelledRef.current) throw new Error("Dibatalkan");
            
            const videoUrl2 = URL.createObjectURL(videoBlob2);
            
            setStoryboard(prev => {
                const newStoryboard = prev.map((s, i) => i === index ? { ...s, isGeneratingVideo2: false, video2Url: videoUrl2, video2Error: undefined } : s);
                if (projectId) { dbService.getProjects().then(projects => { const p = projects.find(p => p.id === projectId); if (p) { dbService.updateProject({ ...p, storyboard: newStoryboard }); } }); }
                return newStoryboard;
            });
    
        } catch (err: any) {
            const errorMessage = err.message.includes("Dibatalkan") ? "Proses dibatalkan." : (err.message || "Gagal membuat video.");
            setStoryboard(prev => prev.map((s, i) => i === index ? { 
                ...s, 
                isGeneratingVideo1: false, 
                isGeneratingVideo2: false,
                video1Error: s.isGeneratingVideo1 ? errorMessage : s.video1Error,
                video2Error: s.isGeneratingVideo2 ? errorMessage : s.video2Error,
            } : s));
        }
    };
  
  const handleImageEditSave = async (newImage: string) => {
    if (editingImage === null) return;
    const updatedStoryboard = [...storyboard];
    updatedStoryboard[editingImage.index].image = newImage;
    setStoryboard(updatedStoryboard);
    if (projectId) {
        const project = await dbService.getProjects().then(p => p.find(proj => proj.id === projectId));
        if (project) { project.storyboard = updatedStoryboard; await dbService.updateProject(project); }
    }
    setEditingImage(null);
  };

  const resetState = () => {
    setCurrentStep('setup'); setStoryboard([]); setSelectedAvatarId(''); setSelectedProductId('');
    setContentAngle(UGC_ANGLES[0]); setCustomAngle(''); setLanguageStyle(LANGUAGE_STYLES[0]);
    setHookStyle('sesuaikan gaya promosi'); setCustomHook('');
    setCta('Cek Keranjang Kiri Bawah'); setCustomCta(''); setError(null); setSeoContent(null); setProjectId(null);
  };

  const downloadAsset = (url: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = url; link.download = fileName;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
  };

  const handleCopyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPromptId(id);
    setTimeout(() => setCopiedPromptId(null), 2000);
  };
  
  const handleCopyScript = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedScriptIndex(index);
    setTimeout(() => setCopiedScriptIndex(null), 2000);
  };

  const handleGenerateVoiceover = async () => {
    const finalStyle = selectedTtsStyle === 'isi sendiri' ? customTtsStyle : selectedTtsStyle;
    const prompt = finalStyle ? `Speak with a ${finalStyle} tone: ${fullScript}` : fullScript;

    setIsTtsLoading(true); setTtsError(null); setTtsAudioUrl(null); setTtsSaveStatus('');
    try {
        const audioBase64 = await ttsService.generateSpeech(prompt, selectedTtsVoice, 1.0);
        await dbService.addTTSHistoryItem({ text: fullScript, voice: selectedTtsVoice, style: finalStyle, audioBase64, createdAt: new Date().toISOString(), speakingRate: 1.0 });
        const pcmData = decode(audioBase64);
        const wavBlob = createWavBlob(pcmData);
        const url = URL.createObjectURL(wavBlob);
        setTtsAudioUrl(url);
        setTtsSaveStatus('Audio berhasil disimpan ke Riwayat Suara!');
        setTimeout(() => setTtsSaveStatus(''), 4000);
    } catch (err: any) {
        setTtsError(err.message || 'Gagal membuat suara.');
    } finally {
        setIsTtsLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {isLoading && <LoadingOverlay text={loadingText} onCancel={() => isCancelledRef.current = true} />}
      <header className="text-center space-y-2">
            <h1 className="text-4xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-500 to-pink-500">Iklan Produk Umum (UGC)</h1>
            <p className="text-gray-400">Buat konten iklan gaya TikTok yang organik & konversi tinggi.</p>
      </header>
      
      {currentStep === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <Card className="p-6 lg:col-span-3 space-y-8">
                <div>
                    <h3 className="text-lg font-black uppercase text-indigo-400 mb-4 flex items-center gap-2">
                        <SparklesIcon className="w-5 h-5" />
                        1. Pilih Tipe Konten
                    </h3>
                    <div className="grid grid-cols-2 gap-4 bg-gray-900/50 p-1.5 rounded-xl border border-gray-800">
                        <button onClick={() => setUgcMode('avatar')} className={`flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all ${ugcMode === 'avatar' ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-500 hover:bg-gray-800'}`}>
                            <UserCircleIcon className="w-5 h-5"/> Kreator (Avatar)
                        </button>
                        <button onClick={() => setUgcMode('faceless')} className={`flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all ${ugcMode === 'faceless' ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-500 hover:bg-gray-800'}`}>
                            <ArchiveBoxIcon className="w-5 h-5"/> Tanpa Wajah (POV)
                        </button>
                    </div>
                </div>

                {ugcMode === 'avatar' ? (
                    <AssetSelector title="Pilih Kreator (Avatar)" items={avatars} selectedId={selectedAvatarId} onSelect={setSelectedAvatarId} onAddNew={() => setCurrentPage('asset')} renderItem={(item: Avatar) => (<><img src={`data:image/jpeg;base64,${item.imageBase64}`} alt={item.name} className="aspect-square w-full object-cover rounded-md" /><p className="text-[10px] font-medium truncate text-center mt-1">{item.name}</p></>)} />
                ) : (
                    <div className="animate-fadeIn">
                         <h3 className="text-lg font-bold text-gray-200 mb-3">Fokus Visual Utama</h3>
                         <select value={visualFocus} onChange={(e) => setVisualFocus(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3.5 text-white focus:ring-2 focus:ring-indigo-500 outline-none">
                             {VISUAL_FOCUS_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                         </select>
                         <p className="text-[10px] text-gray-500 mt-2 italic">*AI akan secara otomatis fokus ke bagian tubuh ini tanpa memperlihatkan wajah.</p>
                    </div>
                )}

                <AssetSelector title="Pilih Produk Jagoan" items={products} selectedId={selectedProductId} onSelect={setSelectedProductId} onAddNew={() => setCurrentPage('asset')} renderItem={(item: Product) => (<><div className="aspect-square w-full rounded-md bg-gray-900 flex items-center justify-center"><img src={`data:image/jpeg;base64,${item.imageBase64}`} alt={item.name} className="max-h-full max-w-full" /></div><p className="text-[10px] font-medium truncate text-center mt-1">{item.name}</p></>)} />
            </Card>

            <Card className="p-6 lg:col-span-2 flex flex-col justify-between"><div className="space-y-6">
                <h3 className="text-xl font-black text-indigo-400 uppercase">2. Strategi Iklan</h3>
                <div className="space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Angle Konten</label>
                        <select value={contentAngle} onChange={e => setContentAngle(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-indigo-500">
                            {UGC_ANGLES.map(a => (<option key={a} value={a}>{a}</option>))}
                        </select>
                        {contentAngle === 'Lainnya...' && (
                            <input type="text" value={customAngle} onChange={e => setCustomAngle(e.target.value)} placeholder="Tulis angle kustom..." className="mt-2 w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white" />
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Gaya Bahasa (Tone)</label>
                        <select value={languageStyle} onChange={e => setLanguageStyle(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-indigo-500">
                            {LANGUAGE_STYLES.map(s => (<option key={s} value={s}>{s}</option>))}
                        </select>
                    </div>
                    
                    {ugcMode === 'avatar' && (
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Gaya Voice Over</label>
                            <select value={voiceOverStyle} onChange={e => setVoiceOverStyle(e.target.value as VoiceOverStyle)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:ring-2 focus:ring-indigo-500">
                                <option value="lypsing">Lipsync (Kreator Bicara)</option>
                                <option value="narasi">Narasi (Suara Latar)</option>
                            </select>
                        </div>
                    )}
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Model Hook</label>
                            <select value={hookStyle} onChange={e => setHookStyle(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-sm text-white"><option value="sesuaikan gaya promosi">Otomatis</option><option value="isi sendiri">Kustom</option></select>
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Jumlah Scene</label>
                            <select value={sceneCount} onChange={e => setSceneCount(parseInt(e.target.value))} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-sm text-white">{[3,4,5,6,7].map(n => (<option key={n} value={n}>{n} Adegan</option>))}</select>
                        </div>
                    </div>
                    {hookStyle === 'isi sendiri' && <input type="text" value={customHook} onChange={e => setCustomHook(e.target.value)} placeholder="Tulis hook pembuka..." className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3" />}
                    
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 ml-1">Call to Action (CTA)</label>
                        <select value={cta} onChange={e => setCta(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white">
                            <option>Cek Keranjang Kuning</option>
                            <option>Cek Link di Profil</option>
                            <option value="Isi Sendiri...">Isi Sendiri...</option>
                        </select>
                        {cta === 'Isi Sendiri...' && (
                            <input type="text" value={customCta} onChange={e => setCustomCta(e.target.value)} placeholder="Tulis CTA kustom..." className="mt-2 w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white" />
                        )}
                    </div>
                </div>
            </div>
            <div className="pt-6 border-t border-gray-800 mt-6">
                <button onClick={handleGenerateStoryboard} disabled={isLoading || (!selectedAvatarId && ugcMode === 'avatar') || !selectedProductId} className="w-full btn-primary font-black py-4 rounded-xl text-xl shadow-2xl hover:scale-[1.02] active:scale-95 transition-all">
                    🚀 Buat Blueprint Iklan
                </button>
            </div></Card>
        </div>
      )}

      {error && <p className="text-red-400 text-center p-5 bg-red-900/20 border border-red-500/30 rounded-xl font-bold animate-bounce mt-10">⚠️ {error}</p>}

      {(currentStep === 'storyboard' || currentStep === 'final') && storyboard.length > 0 && (
        <div className="space-y-10 animate-fadeIn">
            <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-gray-900/40 p-4 rounded-2xl border border-gray-800">
                <div className="px-2">
                    <h2 className="text-xl font-black text-indigo-400 uppercase tracking-tight">Review Storyboard UGC</h2>
                    <p className="text-xs text-gray-500 italic mt-0.5">{ugcMode === 'faceless' ? `Faceless: ${visualFocus}` : 'Kreator Led'}</p>
                </div>
                <div className="flex gap-2 w-full md:w-auto">
                     <button onClick={resetState} className="flex-1 md:flex-none bg-gray-800 hover:bg-gray-700 text-gray-300 px-6 py-2.5 rounded-xl text-sm font-bold border border-gray-700 transition-colors">Ulang Dari Awal</button>
                     {currentStep === 'storyboard' && <button onClick={handleGenerateFinalAssets} disabled={isLoading} className="flex-1 md:flex-none bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-indigo-500/20 transition-colors">Konfirmasi & Simpan</button>}
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">{storyboard.map((scene, index) => {
                const activeTab = activeTabs[index] || 'image'; const handleTabClick = (tab: SceneTab) => setActiveTabs(prev => ({ ...prev, [index]: tab })); const isGeneratingAnyVideo = scene.isGeneratingVideo1 || scene.isGeneratingVideo2;
                return (
                <Card key={index} className="flex flex-col overflow-hidden bg-gray-950/40 border-gray-800 group hover:border-indigo-500/50 transition-all duration-500"><div className="relative w-full aspect-[9/16] bg-gray-900 rounded-lg overflow-hidden">
                    <div className="absolute top-3 left-3 z-10 flex gap-1 bg-black/50 backdrop-blur-md p-1 rounded-lg border border-white/5">
                        <button onClick={() => handleTabClick('image')} className={`text-[10px] px-2.5 py-1 rounded-md font-bold ${activeTab === 'image' ? 'bg-indigo-600 text-white' : 'bg-transparent text-gray-400 hover:text-gray-200'}`}>Visual</button>
                        <button onClick={() => handleTabClick('video1')} className={`text-[10px] px-2.5 py-1 rounded-md font-bold ${activeTab === 'video1' ? 'bg-indigo-600 text-white' : 'bg-transparent text-gray-400 hover:text-gray-200'}`}>V1</button>
                        <button onClick={() => handleTabClick('video2')} className={`text-[10px] px-2.5 py-1 rounded-md font-bold ${activeTab === 'video2' ? 'bg-indigo-600 text-white' : 'bg-transparent text-gray-400 hover:text-gray-200'}`}>V2</button>
                    </div>
                    {activeTab === 'image' && <img src={scene.image} alt="" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />}
                    {activeTab === 'video1' && <div className="w-full h-full flex items-center justify-center bg-black">{scene.isGeneratingVideo1 ? <Loader text={scene.video1Error || 'Membuat...'} /> : scene.video1Url ? <video src={scene.video1Url} controls loop autoPlay muted className="w-full h-full object-contain" /> : <p className="text-gray-600 text-xs font-bold uppercase tracking-widest">Video 1 Belum Ada</p>}</div>}
                    {activeTab === 'video2' && <div className="w-full h-full flex items-center justify-center bg-black">{scene.isGeneratingVideo2 ? <Loader text={scene.video2Error || 'Membuat...'} /> : scene.video2Url ? <video src={scene.video2Url} controls loop autoPlay muted className="w-full h-full object-contain" /> : <p className="text-gray-600 text-xs font-bold uppercase tracking-widest">Video 2 Belum Ada</p>}</div>}
                    {scene.isRegenerating && <div className="absolute inset-0 bg-black/80 flex items-center justify-center backdrop-blur-sm"><Loader text="Repainting..."/></div>}
                    
                    {currentStep === 'storyboard' && activeTab === 'image' && (
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3">
                             <button onClick={() => setEditingImage({ image: scene.image, index: index })} className="bg-white text-black px-6 py-2 rounded-xl font-black text-xs shadow-xl active:scale-95 transition-all">Edit Gambar</button>
                             <button onClick={() => handleGenerateSceneVideos(index)} disabled={isGeneratingAnyVideo} className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-black text-xs shadow-xl active:scale-95 transition-all">Buat Video (Chutes)</button>
                             <button onClick={() => handleRegenerateScene(index)} disabled={!!storyboard.find(s=>s.isRegenerating)} className="bg-gray-700 text-white px-6 py-2 rounded-xl font-black text-xs shadow-xl active:scale-95 transition-all border border-gray-600">Regenerate AI</button>
                        </div>
                    )}
                </div>
                <div className="p-6 flex-grow space-y-5">
                    <div className="flex justify-between items-center">
                        <h3 className="font-black text-lg text-indigo-400 uppercase tracking-tighter">Adegan {scene.sceneNumber}</h3>
                        <div className="text-[10px] font-bold text-gray-500 bg-gray-800/50 px-2 py-0.5 rounded-full border border-gray-700">SCENE {scene.sceneNumber}</div>
                    </div>
                {currentStep === 'storyboard' && <>
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-1.5 ml-0.5"><div className="w-1.5 h-1.5 rounded-full bg-pink-500"></div> Prompt Visual</label>
                        <textarea 
                            rows={3} 
                            className="w-full bg-gray-900 border border-gray-800 rounded-xl p-3 text-gray-300 text-xs leading-relaxed focus:ring-1 focus:ring-indigo-500 outline-none" 
                            value={scene.description} 
                            onChange={(e) => handleDescriptionChange(index, e.target.value)} 
                        />
                    </div>
                    <div className="space-y-1.5">
                        <div className="flex justify-between items-center px-0.5">
                            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-1.5"><div className="w-1.5 h-1.5 rounded-full bg-teal-500"></div> Naskah Script</label>
                            <button onClick={() => handleCopyScript(scene.script, index)} className="text-[9px] font-black text-indigo-400 uppercase hover:text-indigo-300">{copiedScriptIndex === index ? 'Sukes!' : 'Salin'}</button>
                        </div>
                        <textarea 
                            rows={3} 
                            className="w-full bg-gray-900 border border-gray-800 rounded-xl p-3 text-white text-sm font-semibold italic leading-relaxed focus:ring-1 focus:ring-indigo-500 outline-none" 
                            value={scene.script} 
                            onChange={(e) => handleScriptChange(index, e.target.value)} 
                        />
                    </div>
                </>}
                {currentStep === 'final' && <>
                    <div className="space-y-3">
                        {isGeneratingAnyVideo ? (
                            <button onClick={() => isGenerationCancelledRef.current = true} className="w-full bg-red-600/20 border border-red-500/30 text-red-400 font-black py-2.5 rounded-xl text-xs uppercase tracking-widest">Hentikan Video</button>
                        ) : (
                            <button onClick={() => handleGenerateSceneVideos(index)} className="w-full btn-primary font-black py-2.5 rounded-xl text-xs uppercase tracking-widest shadow-indigo-500/20 shadow-lg">
                                {(scene.video1Error || scene.video2Error) ? 'Coba Ulang Video' : 'Produksi Video'}
                            </button>
                        )}
                        
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-800/50">
                            <button onClick={() => downloadAsset(scene.image, `sc_${index+1}.jpg`)} className="flex flex-col items-center gap-1 p-2 bg-gray-800/50 rounded-lg hover:bg-gray-800 transition-colors">
                                <DownloadIcon className="w-3.5 h-3.5 text-indigo-400"/>
                                <span className="text-[8px] font-black text-gray-500 uppercase">Gambar</span>
                            </button>
                            <button onClick={() => downloadAsset(scene.video1Url!, `v1_sc_${index+1}.mp4`)} disabled={!scene.video1Url} className="flex items-center justify-center gap-1 p-2 bg-gray-800/50 rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-30">
                                <VideoCameraIcon className="w-3.5 h-3.5 text-teal-400"/>
                                <span className="text-[8px] font-black text-gray-500 uppercase">V1</span>
                            </button>
                            <button onClick={() => downloadAsset(scene.video2Url!, `v2_sc_${index+1}.mp4`)} disabled={!scene.video2Url} className="flex items-center justify-center gap-1 p-2 bg-gray-800/50 rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-30">
                                <VideoCameraIcon className="w-3.5 h-3.5 text-teal-400"/>
                                <span className="text-[8px] font-black text-gray-500 uppercase">V2</span>
                            </button>
                        </div>
                    </div>
                    
                    {scene.veoPrompts && (
                        <div className="space-y-2 pt-4 border-t border-gray-800/50">
                            <div className="border border-gray-800 rounded-xl overflow-hidden shadow-inner">
                                <div className="flex justify-between items-center p-2.5 bg-gray-900/80">
                                    <button onClick={() => setOpenVeoAccordion(openVeoAccordion === `${index}-A` ? null : `${index}-A`)} className="flex-grow flex items-center justify-between text-left focus:outline-none">
                                        <h4 className="font-black text-gray-400 text-[10px] uppercase tracking-widest">Blueprint VEO 1</h4>
                                        <svg className={`w-3.5 h-3.5 transform transition-transform ${openVeoAccordion === `${index}-A` ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" /></svg>
                                    </button>
                                    <button onClick={(e) => { e.stopPropagation(); handleCopyToClipboard(scene.veoPrompts!.promptA, `${projectId}-${index}-A`); }} className="ml-2 bg-indigo-600/20 p-1.5 rounded-lg text-indigo-400 hover:bg-indigo-600/30">
                                        {copiedPromptId === `${projectId}-${index}-A` ? <CheckIcon className="w-3 h-3" /> : <ClipboardIcon className="w-3 h-3" />}
                                    </button>
                                </div>
                                {openVeoAccordion === `${index}-A` && <div className="p-3 bg-black/40"><p className="text-gray-400 text-[9px] whitespace-pre-wrap leading-relaxed font-mono">{scene.veoPrompts.promptA}</p></div>}
                            </div>
                            <div className="border border-gray-800 rounded-xl overflow-hidden shadow-inner">
                                <div className="flex justify-between items-center p-2.5 bg-gray-900/80">
                                    <button onClick={() => setOpenVeoAccordion(openVeoAccordion === `${index}-B` ? null : `${index}-B`)} className="flex-grow flex items-center justify-between text-left focus:outline-none">
                                        <h4 className="font-black text-gray-400 text-[10px] uppercase tracking-widest">Blueprint VEO 2</h4>
                                        <svg className={`w-3.5 h-3.5 transform transition-transform ${openVeoAccordion === `${index}-B` ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" /></svg>
                                    </button>
                                    <button onClick={(e) => { e.stopPropagation(); handleCopyToClipboard(scene.veoPrompts!.promptB, `${projectId}-${index}-B`); }} className="ml-2 bg-indigo-600/20 p-1.5 rounded-lg text-indigo-400 hover:bg-indigo-600/30">
                                        {copiedPromptId === `${projectId}-${index}-B` ? <CheckIcon className="w-3 h-3" /> : <ClipboardIcon className="w-3 h-3" />}
                                    </button>
                                </div>
                                {openVeoAccordion === `${index}-B` && <div className="p-3 bg-black/40"><p className="text-gray-400 text-[9px] whitespace-pre-wrap leading-relaxed font-mono">{scene.veoPrompts.promptB}</p></div>}
                            </div>
                        </div>
                    )}
                </>}
                </div></Card>
                )})}</div>

            {currentStep === 'final' && (
                <div className="space-y-8 pb-20 animate-fadeIn">
                    <div className="flex justify-center gap-4">
                        <a href="https://labs.google/fx/tools/flow" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 btn-primary font-black py-3 px-6 rounded-xl shadow-xl hover:scale-[1.05] transition-all">
                            <ExternalLinkIcon className="w-5 h-5"/> Produksi Di Flow AI
                        </a>
                        <a href="https://gemini.google.com/?hl=id" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 bg-gray-800 border border-gray-700 font-black py-3 px-6 rounded-xl text-white hover:bg-gray-700 transition-all">
                            <ExternalLinkIcon className="w-5 h-5"/> Diskusi Di Gemini
                        </a>
                    </div>
                    
                    <Card className="p-8 bg-gray-900/60 border-indigo-500/20 shadow-2xl">
                        <h3 className="text-2xl font-black text-indigo-400 mb-6 flex items-center gap-3">
                            <SpeakerWaveIcon className="w-8 h-8" />
                            Studio Suara & Naskah
                        </h3>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                            <div className="space-y-3">
                                <div className="flex justify-between items-center px-1">
                                    <label className="text-xs font-black text-gray-500 uppercase tracking-widest">Naskah Lengkap</label>
                                    <button onClick={() => { navigator.clipboard.writeText(fullScript); alert("Naskah disalin!"); }} className="text-[10px] font-black text-indigo-400 uppercase hover:underline">Salin Semua</button>
                                </div>
                                <textarea value={fullScript} onChange={e => setFullScript(e.target.value)} rows={10} className="w-full bg-black/40 border border-gray-800 rounded-2xl p-5 text-gray-300 text-sm leading-relaxed focus:ring-1 focus:ring-indigo-500 shadow-inner" />
                            </div>
                            <div className="space-y-6">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Gender Suara</label>
                                        <div className="flex gap-2 bg-gray-950 p-1 rounded-xl border border-gray-800">
                                            <button onClick={() => setSelectedTtsGender('Wanita')} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${selectedTtsGender === 'Wanita' ? 'bg-indigo-600 text-white' : 'text-gray-500'}`}>Wanita</button>
                                            <button onClick={() => setSelectedTtsGender('Pria')} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${selectedTtsGender === 'Pria' ? 'bg-indigo-600 text-white' : 'text-gray-500'}`}>Pria</button>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Model Suara</label>
                                        <select value={selectedTtsVoice} onChange={e => setSelectedTtsVoice(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-2.5 text-xs font-bold text-white outline-none focus:ring-1 focus:ring-indigo-500">
                                            {(selectedTtsGender === 'Wanita' ? FEMALE_VOICES : MALE_VOICES).map(v => <option key={v.name} value={v.name}>{v.name}</option>)}
                                        </select>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest ml-1">Ekspresi / Gaya Bicara</label>
                                    <select value={selectedTtsStyle} onChange={e => setSelectedTtsStyle(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-sm font-bold text-white outline-none focus:ring-1 focus:ring-indigo-500">
                                        {TTS_STYLES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                                    </select>
                                </div>
                                {selectedTtsStyle === 'isi sendiri' && <input type="text" value={customTtsStyle} onChange={e => setCustomTtsStyle(e.target.value)} placeholder="Tulis instruksi gaya (Inggris), misal: 'Excited and fast'" className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-sm text-white"/>}
                                
                                <button onClick={handleGenerateVoiceover} disabled={isTtsLoading} className="w-full btn-primary font-black py-4 rounded-xl text-base shadow-xl flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-95 transition-all">
                                    {isTtsLoading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <SpeakerWaveIcon className="w-6 h-6" />}
                                    {isTtsLoading ? 'Sedang Meracik Suara...' : 'Hasilkan Suara AI'}
                                </button>

                                {ttsSaveStatus && <p className="text-green-400 text-center text-xs font-black uppercase tracking-widest animate-pulse">{ttsSaveStatus}</p>}
                                {ttsError && <p className="text-red-400 text-center text-xs font-bold">{ttsError}</p>}
                                {ttsAudioUrl && !isTtsLoading && (
                                    <div className="bg-black/40 p-4 rounded-2xl border border-indigo-500/20 animate-slideUp">
                                        <audio controls src={ttsAudioUrl} className="w-full h-10 accent-indigo-500" />
                                        <div className="text-center mt-3">
                                            <a href={ttsAudioUrl} download="UGC_Voiceover.wav" className="text-[10px] font-black text-indigo-400 uppercase tracking-widest hover:underline flex items-center justify-center gap-1.5">
                                                <DownloadIcon className="w-3 h-3"/> Simpan Hasil ke Folder Download
                                            </a>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </Card>

                    {seoContent && <SeoDisplay content={seoContent} />}
                </div>
            )}
        </div>
      ))}

       {editingImage && (
        <ImageEditor 
            src={editingImage.image} 
            onSave={handleImageEditSave} 
            onClose={() => setEditingImage(null)} 
        />
       )}
    </div>
  );
};

export default GeneralProductManager;
