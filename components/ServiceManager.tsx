import React, { useState, useEffect, useCallback, useRef } from 'react';
import { dbService } from '../services/db';
import * as storyboardService from '../services/gemini/storyboardService';
import * as seoService from '../services/gemini/seoService';
import * as veo3Service from '../services/gemini/veo3Service';
import { uploadImage } from '../services/gemini/imageProcessor';
import { Avatar, Service, Scene, Project, Page, Location, SeoContent, ImageGenerationAuthError } from '../types';
import LoadingOverlay from './LoadingOverlay';
import Card from './Card';
import { DownloadIcon, ClipboardIcon, CheckIcon, SparklesIcon, ExternalLinkIcon, VideoCameraIcon, SpeakerWaveIcon } from './icons/Icons';
import ImageCropper from './ImageCropper';
import SeoDisplay from './SeoDisplay';
import ImageEditor from './ImageEditor';
import Loader from './Loader';
import { useAuth } from '../App';
import { AuthError as Veo3AuthError } from '../services/gemini/veo3Service';


type Step = 'setup' | 'storyboard' | 'final';
type VoiceOverStyle = 'narasi' | 'lypsing';
type SceneTab = 'image' | 'video1' | 'video2' | 'veo3';

interface ServiceManagerProps {
    setCurrentPage: (page: Page) => void;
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
        // Exponential backoff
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

const ServiceManager: React.FC<ServiceManagerProps> = ({ setCurrentPage }) => {
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const { token } = useAuth();
  
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [sceneCount, setSceneCount] = useState<number>(3);
  const [language, setLanguage] = useState<string>('Bahasa Indonesia');
  const [customLanguage, setCustomLanguage] = useState<string>('');
  const [promotionStyle, setPromotionStyle] = useState<string>('Soft Selling ( model curhat manfaatkan cerita yang mengandung problem dan produk jadi solusi)');
  const [hookStyle, setHookStyle] = useState<string>('sesuaikan gaya promosi');
  const [customHook, setCustomHook] = useState<string>('');
  const [cta, setCta] = useState<string>('Cek Link di Profil');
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
  const [croppingImage, setCroppingImage] = useState<{ image: string; index: number } | null>(null);
  const [editingImage, setEditingImage] = useState<{ image: string; index: number } | null>(null);
  const [openVeoAccordion, setOpenVeoAccordion] = useState<string | null>(null);
  const isCancelledRef = useRef(false);
  const [activeTabs, setActiveTabs] = useState<Record<number, SceneTab>>({});
  
  const [fullScript, setFullScript] = useState('');
  const [isScriptCopied, setIsScriptCopied] = useState(false);
  const isGenerationCancelledRef = useRef(false);
  const [isGeneratingAllVeo3, setIsGeneratingAllVeo3] = useState(false);
  const [isGeneratingAllSilent, setIsGeneratingAllSilent] = useState(false);
  const [regeneratingVeo3Scene, setRegeneratingVeo3Scene] = useState<number | null>(null);


  const fetchData = useCallback(async () => {
    try {
      const [avatarsData, servicesData, locationsData] = await Promise.all([
        dbService.getAvatars(),
        dbService.getServices(),
        dbService.getLocations(),
      ]);
      setAvatars(avatarsData);
      setServices(servicesData);
      setLocations(locationsData);
    } catch (err) {
      console.error("Failed to fetch data:", err);
      setError("Gagal memuat data dari database.");
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleGenerateStoryboard = async () => {
    const finalLanguage = language === 'Isi Sendiri' ? customLanguage : language;
    const finalCta = cta === 'Isi Sendiri...' ? customCta : cta;
    const finalHook = hookStyle === 'isi sendiri' ? customHook : hookStyle;

    if (!selectedAvatarId || !selectedServiceId || !promotionStyle || !finalLanguage || !finalCta || !finalHook.trim()) {
      setError("Silakan lengkapi semua pilihan konsep iklan terlebih dahulu.");
      return;
    }
    if (!token) { setError("Token otentikasi tidak ditemukan."); return; }
    setError(null);
    setIsLoading(true);
    setStoryboard([]);
    isCancelledRef.current = false;
    
    try {
      const avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
      const service = services.find(s => s.id === parseInt(selectedServiceId));
      const location = locations.find(l => l.id === parseInt(selectedLocationId));
      if (!avatar || !service) throw new Error("Aset tidak ditemukan.");
      
      setLoadingText("Membuat konsep storyboard...");
      const generatedStoryboardText = await cancellableRetry(
        () => storyboardService.generateServiceStoryboard(service, avatar, sceneCount, finalLanguage, promotionStyle, finalHook),
        {
          onRetry: (attempt) => setLoadingText(`Gagal membuat storyboard. Mencoba lagi... (${attempt}/5)`),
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
        setLoadingText(`Membuat gambar untuk adegan ${i + 1}/${sceneCount}...`);
        const sceneText = generatedStoryboardText[i];
        
        const sceneImage = await cancellableRetry(
          () => storyboardService.composeServiceSceneImage(`data:image/jpeg;base64,${avatar.imageBase64}`, service, sceneText.description, finalLanguage, token, location ? `data:image/jpeg;base64,${location.imageBase64}` : undefined),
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
        setError("Terjadi kesalahan saat membuat storyboard. Coba lagi.");
      }
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleRegenerateScene = async (index: number) => {
    const sceneToRegen = storyboard[index];
    if (!sceneToRegen || sceneToRegen.isRegenerating) return;

    // Set loading state for the specific scene
    setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isRegenerating: true } : s));
    setError(null);
    if (!token) { setError("Token otentikasi tidak ditemukan."); return; }
    
    try {
        const avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
        const service = services.find(s => s.id === parseInt(selectedServiceId));
        const location = locations.find(l => l.id === parseInt(selectedLocationId));
        const finalLanguage = language === 'Isi Sendiri' ? customLanguage : language;

        if (!avatar || !service) {
            throw new Error("Aset yang dipilih tidak valid untuk membuat ulang gambar.");
        }

        const newImageBase64 = await storyboardService.composeServiceSceneImage(
            `data:image/jpeg;base64,${avatar.imageBase64}`,
            service,
            sceneToRegen.description,
            finalLanguage,
            token,
            location ? `data:image/jpeg;base64,${location.imageBase64}` : undefined
        );
        
        const newImage = `data:image/jpeg;base64,${newImageBase64}`;

        // Update the specific scene with the new image and remove loading state
        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, image: newImage, isRegenerating: false } : s));

    } catch (err) {
        console.error("Gagal membuat ulang adegan:", err);
        setError(`Gagal membuat ulang gambar untuk Adegan ${index + 1}.`);
        // Remove loading state on error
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

  const handleVeoPromptChange = (index: number, promptType: 'promptA' | 'promptB', value: string) => {
    setStoryboard(prev => prev.map((scene, i) => {
        if (i === index && scene.veoPrompts) {
            return {
                ...scene,
                veoPrompts: {
                    ...scene.veoPrompts,
                    [promptType]: value
                }
            };
        }
        return scene;
    }));
  };

  const autoSaveProject = async (storyboardToSave: Scene[], seoToSave: SeoContent | null): Promise<number> => {
      const avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
      const service = services.find(s => s.id === parseInt(selectedServiceId));
  
      if (!avatar || !service) {
        console.error("Auto-save failed: assets not found.");
        throw new Error("Aset tidak ditemukan untuk menyimpan proyek.");
      }
  
      const project: Project = {
        avatarId: avatar.id!,
        productId: service.id!,
        avatarName: avatar.name,
        productName: service.name,
        storyboard: storyboardToSave,
        createdAt: new Date().toISOString(),
        seoContent: seoToSave || undefined
      };
  
      const newId = await dbService.addProject(project);
      console.log("Project auto-saved successfully with ID:", newId);
      return newId;
  };
  
  const handleGenerateFinalPrompts = async () => {
    const avatar = avatars.find(a => a.id === parseInt(selectedAvatarId));
    const service = services.find(s => s.id === parseInt(selectedServiceId));

    if (!avatar || !avatar.gender) {
        setError("Avatar yang dipilih tidak memiliki informasi jenis kelamin.");
        return;
    }
    if (!service) {
        setError("Jasa tidak ditemukan.");
        return;
    }

    setIsLoading(true);
    setError(null);
    isCancelledRef.current = false;
    const finalLanguage = language === 'Isi Sendiri' ? customLanguage : language;
    try {
        setLoadingText("Membuat prompt VEO final...");
        const prompts = await cancellableRetry(
          async () => {
            const generatedPrompts = await storyboardService.generateVeoPrompts(storyboard, finalLanguage, voiceOverStyle, avatar.gender!);
            if (!generatedPrompts || generatedPrompts.length !== storyboard.length) {
                throw new Error(`AI mengembalikan jumlah prompt VEO yang salah. Diharapkan ${storyboard.length}, diterima ${generatedPrompts?.length || 0}. Silakan coba lagi.`);
            }
            return generatedPrompts;
          },
          {
            onRetry: (attempt, error) => {
                let message = `Gagal membuat prompt. Mencoba lagi... (${attempt}/5)`;
                if (error.message.includes("diterima")) {
                    message = `Hasil VEO prompt tidak sesuai. Mencoba lagi... (${attempt}/5)`;
                }
                setLoadingText(message);
            },
            isCancelled: () => isCancelledRef.current,
          }
        );

        const finalStoryboard = storyboard.map((scene, index) => ({
            ...scene,
            veoPrompts: prompts[index]
        }));
        setStoryboard(finalStoryboard);

        if (isCancelledRef.current) throw new Error("Operation cancelled by user.");

        setLoadingText("Membuat konten SEO...");
        const context = `Iklan untuk jasa '${service.name}' (${service.description}). Naskah iklan: ${finalStoryboard.map(s => s.script).join(' ')}`;
        const generatedSeo = await seoService.generateSeoContent(context);
        setSeoContent(generatedSeo);
        
        if (isCancelledRef.current) throw new Error("Operation cancelled by user.");

        setLoadingText("Menyimpan proyek...");
        const newProjectId = await autoSaveProject(finalStoryboard, generatedSeo);
        setProjectId(newProjectId);
        const initialFullScript = finalStoryboard.map(s => s.script).join('\n\n');
        setFullScript(initialFullScript);
        setCurrentStep('final');

    } catch (err: any) {
      console.error(err);
       if (err.message.includes("cancelled")) {
        setError("Proses dihentikan oleh pengguna.");
      } else {
        setError(err.message || "Gagal membuat hasil akhir. Coba lagi.");
      }
    } finally {
      setIsLoading(false);
    }
  };

    const handleGenerateSceneVideos = async (index: number) => {
        isGenerationCancelledRef.current = false;
        const scene = storyboard[index];
        if (!scene || !scene.image) return;
    
        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVideo1: true, isGeneratingVideo2: true, video1Error: 'Mengoptimalkan...', video2Error: undefined, video1Url: undefined, video2Url: undefined } : s));
        setActiveTabs(prev => ({ ...prev, [index]: 'video1' }));
    
        try {
            const optimizedPrompts = await storyboardService.optimizeScenesForVideo(scene.description);
            if (isGenerationCancelledRef.current) throw new Error("Dibatalkan");
            if (optimizedPrompts.length < 2) throw new Error("Gagal mendapatkan dua variasi prompt.");
    
            const [prompt1, prompt2] = optimizedPrompts;
    
            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, video1Error: 'Membuat Video 1...', video2Error: 'Membuat Video 2...' } : s));
            
            const [result1, result2] = await Promise.all([
                cancellableRetry(
                    () => storyboardService.generateVideoFromImage(scene.image.split(',')[1], prompt1),
                    { onRetry: (attempt, error) => { /* Handle retry for video 1 if needed */ }, isCancelled: () => isGenerationCancelledRef.current }
                ).then(value => ({ status: 'fulfilled' as const, value })).catch(reason => ({ status: 'rejected' as const, reason })),
                cancellableRetry(
                    () => storyboardService.generateVideoFromImage(scene.image.split(',')[1], prompt2),
                    { onRetry: (attempt, error) => { /* Handle retry for video 2 if needed */ }, isCancelled: () => isGenerationCancelledRef.current }
                ).then(value => ({ status: 'fulfilled' as const, value })).catch(reason => ({ status: 'rejected' as const, reason })),
            ]);
    
            if (isGenerationCancelledRef.current) throw new Error("Dibatalkan");
            
            // FIX: Replaced ternary operators with if/else blocks to ensure proper type narrowing for promise results.
            let videoUrl1: string | undefined;
            let videoError1: string | undefined;
            if (result1.status === 'fulfilled') {
                videoUrl1 = URL.createObjectURL(result1.value);
            } else {
                videoError1 = (result1.reason as Error)?.message || "Gagal membuat video 1.";
            }

            let videoUrl2: string | undefined;
            let videoError2: string | undefined;
            if (result2.status === 'fulfilled') {
                videoUrl2 = URL.createObjectURL(result2.value);
            } else {
                videoError2 = (result2.reason as Error)?.message || "Gagal membuat video 2.";
            }
    
            setStoryboard(prev => {
                // FIX: Correctly map local variables to state properties instead of using shorthand.
                const newStoryboard = prev.map((s, i) => i === index ? { ...s, isGeneratingVideo1: false, isGeneratingVideo2: false, video1Url: videoUrl1, video1Error: videoError1, video2Url: videoUrl2, video2Error: videoError2 } : s);
                if (projectId) {
                    dbService.getProjects().then(projects => {
                        const project = projects.find(p => p.id === projectId);
                        if (project) dbService.updateProject({ ...project, storyboard: newStoryboard });
                    });
                }
                return newStoryboard;
            });
    
        } catch (err: any) {
            const errorMessage = err.message.includes("Dibatalkan") ? "Proses dibatalkan." : (err.message || "Gagal membuat video.");
            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVideo1: false, isGeneratingVideo2: false, video1Error: errorMessage, video2Error: errorMessage } : s));
        }
    };
      const handleGenerateVEO3SceneVideo = async (index: number, isRetry = false) => {
        isGenerationCancelledRef.current = false;
        setRegeneratingVeo3Scene(index);
        const scene = storyboard[index];
        if (!scene || !scene.image || !projectId || !token || !scene.veoPrompts?.promptA) {
            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, veo3VideoError: "Aset tidak lengkap untuk membuat video." } : s));
            setRegeneratingVeo3Scene(null);
            return;
        }

        setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVeo3Video: true, veo3VideoError: 'Mengunggah gambar...', veo3VideoUrl: undefined } : s));
        setActiveTabs(prev => ({ ...prev, [index]: 'veo3' }));

        try {
            const mediaId = await uploadImage(scene.image, token, isRetry);
            if (isGenerationCancelledRef.current) throw new Error("Dibatalkan");

            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, veo3VideoError: 'Memulai pembuatan video (bisa memakan waktu beberapa menit)...' } : s));
            
            const videoResult = await veo3Service.generateVideoFromImage({
                prompt: scene.veoPrompts.promptA,
                aspectRatio: '9:16',
                seed: String(Math.floor(Math.random() * 100000)),
                mediaId: mediaId,
                sourceImageData: scene.image,
                bearerToken: token
            });

            if (isGenerationCancelledRef.current) throw new Error("Dibatalkan");

            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVeo3Video: false, veo3VideoUrl: videoResult.videoUrl, veo3VideoError: undefined } : s));

        } catch (err: any) {
             if (!isRetry && err.message && (err.message.includes("not found") || err.message.includes("INVALID_ARGUMENT"))) {
                console.warn("Cached mediaId might be invalid. Forcing re-upload.");
                handleGenerateVEO3SceneVideo(index, true);
                return; 
            }
            let errorMessage = "Gagal membuat video VEO 3.";
            if (err instanceof Veo3AuthError || err instanceof ImageGenerationAuthError) {
                 errorMessage = "Otentikasi gagal. Coba perbarui token di Pengaturan.";
            } else if (err.message.includes("Dibatalkan")) {
                errorMessage = "Proses dibatalkan.";
            } else if (err.message) {
                errorMessage = `Gagal: ${err.message}`;
            }
            
            console.error("VEO 3 Error:", err);
            setStoryboard(prev => prev.map((s, i) => i === index ? { ...s, isGeneratingVeo3Video: false, veo3VideoError: errorMessage } : s));
        } finally {
            setRegeneratingVeo3Scene(null);
        }
    };

    const handleGenerateAllVeo3Videos = async () => {
        isGenerationCancelledRef.current = false;
        setIsGeneratingAllVeo3(true);

        for (let i = 0; i < storyboard.length; i++) {
            if (isGenerationCancelledRef.current) {
                setError("Pembuatan semua video VEO 3 dibatalkan.");
                break;
            }
            await handleGenerateVEO3SceneVideo(i);
        }

        setIsGeneratingAllVeo3(false);
    };

    const handleGenerateAllSilentVideos = async () => {
        isGenerationCancelledRef.current = false;
        setIsGeneratingAllSilent(true);
        
        for (let i = 0; i < storyboard.length; i++) {
            if (isGenerationCancelledRef.current) {
                setError("Pembuatan video bisu dibatalkan.");
                break;
            }
            await handleGenerateSceneVideos(i);
        }
    
        setIsGeneratingAllSilent(false);
      };

  
  const handleCropComplete = (croppedImageUrl: string) => {
    if (croppingImage === null) return;
    const updatedStoryboard = [...storyboard];
    updatedStoryboard[croppingImage.index].image = croppedImageUrl;
    setStoryboard(updatedStoryboard);
    setCroppingImage(null);
  };
  
  const handleImageEditSave = async (newImage: string) => {
    if (editingImage === null) return;

    const updatedStoryboard = [...storyboard];
    updatedStoryboard[editingImage.index].image = newImage;
    setStoryboard(updatedStoryboard);

    if (projectId) {
        const project = await dbService.getProjects().then(p => p.find(proj => proj.id === projectId));
        if (project) {
            project.storyboard = updatedStoryboard;
            await dbService.updateProject(project);
        }
    }
    
    setEditingImage(null);
  };

  const resetState = () => {
    setCurrentStep('setup');
    setStoryboard([]);
    setSelectedAvatarId('');
    setSelectedServiceId('');
    setSelectedLocationId('');
    setPromotionStyle('Hard Selling (langsung jual penekanan ke produk dengan scarcity dan penekanan kalau gak beli rugi)');
    setHookStyle('sesuaikan gaya promosi');
    setCustomHook('');
    setCta('Cek Link di Profil');
    setCustomCta('');
    setVoiceOverStyle('lypsing');
    setError(null);
    setSeoContent(null);
    setProjectId(null);
  };

  const downloadAsset = (url: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // FIX: Implement missing functions and add JSX return to make this a valid component.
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

  const handleCopyFullScript = () => {
    navigator.clipboard.writeText(fullScript);
    setIsScriptCopied(true);
    setTimeout(() => setIsScriptCopied(false), 2000);
  };

  const renderStep = (stepNum: number, title: string, children: React.ReactNode) => (
    <Card className="p-6">
        <div className="flex items-start gap-4">
            <div className="flex-shrink-0 w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center text-xl font-bold">
                {stepNum}
            </div>
            <div className="flex-1">
                <h2 className="text-2xl font-bold mb-4">{title}</h2>
                {children}
            </div>
        </div>
    </Card>
  );
  
  const finalLang = language === 'Isi Sendiri' ? customLanguage : language;
  const finalCta = cta === 'Isi Sendiri...' ? customCta : cta;
  const isSetupComplete = selectedAvatarId && selectedServiceId && promotionStyle && finalLang && finalCta && voiceOverStyle;

  return (
    <div className="space-y-8">
      {isLoading && <LoadingOverlay text={loadingText} onCancel={() => isCancelledRef.current = true} />}
      <h1 className="text-4xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-500 to-pink-500">Iklan Jasa & Brand</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
        <Card className="p-6 md:col-span-3">
            <div className="space-y-6">
                <AssetSelector 
                    title="1. Pilih Avatar Host"
                    items={avatars}
                    selectedId={selectedAvatarId}
                    onSelect={setSelectedAvatarId}
                    onAddNew={() => setCurrentPage('asset')}
                    renderItem={(item: Avatar) => (
                        <>
                            <img src={`data:image/jpeg;base64,${item.imageBase64}`} alt={item.name} className="aspect-square w-full object-cover rounded-md" />
                            <p className="text-[10px] font-medium truncate text-center mt-1 whitespace-nowrap">{item.name}</p>
                        </>
                    )}
                />
                <AssetSelector 
                    title="2. Pilih Jasa/Brand"
                    items={services}
                    selectedId={selectedServiceId}
                    onSelect={setSelectedServiceId}
                    onAddNew={() => setCurrentPage('asset')}
                    renderItem={(item: Service) => (
                         <>
                            <div className="aspect-square w-full object-cover rounded-md bg-gray-900 flex items-center justify-center text-indigo-400 font-bold text-xl">
                                {item.logoImageBase64 ? (
                                    <img src={`data:image/png;base64,${item.logoImageBase64}`} alt={item.name} className="h-full w-full object-contain p-1" />
                                ) : (
                                    <span>{item.name.charAt(0)}</span>
                                )}
                            </div>
                            <p className="text-[10px] font-medium truncate text-center mt-1 whitespace-nowrap">{item.name}</p>
                        </>
                    )}
                />
                <AssetSelector 
                    title="3. Pilih Lokasi (Opsional)"
                    items={locations}
                    selectedId={selectedLocationId}
                    onSelect={(id) => setSelectedLocationId(id === selectedLocationId ? '' : id)}
                    onAddNew={() => setCurrentPage('asset')}
                    renderItem={(item: Location) => (
                        <>
                            <img src={`data:image/jpeg;base64,${item.imageBase64}`} alt={item.name} className="aspect-square w-full object-cover rounded-md" />
                            <p className="text-[10px] font-medium truncate text-center mt-1 whitespace-nowrap">{item.name}</p>
                        </>
                    )}
                />
            </div>
        </Card>
        
        <Card className="p-6 md:col-span-2 flex flex-col">
            <div className="flex-grow">
                <h3 className="text-xl font-bold text-gray-200 mb-4">4. Atur Konsep Iklan</h3>
                <div className="space-y-4">
                     <div>
                        <label htmlFor="promotionStyle" className="block text-sm font-medium text-gray-300 mb-2">Gaya Promosi</label>
                        <select id="promotionStyle" value={promotionStyle} onChange={e => setPromotionStyle(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500">
                            <option value="Soft Selling ( model curhat manfaatkan cerita yang mengandung problem dan produk jadi solusi)">Soft Selling (Cerita & Solusi)</option>
                            <option value="Hard Selling (langsung jual penekanan ke produk dengan scarcity dan penekanan kalau gak beli rugi)">Hard Selling (Langsung & Mendesak)</option>
                            <option value="Model Drama ( menarik dan buat orang penasaran, vibe seperti drama korea)">Model Drama (Vibe K-Drama)</option>
                            <option value="Lucu & Humoris ( lucu dengan humor khas orang indonesia)">Lucu & Humoris (Humor Indonesia)</option>
                            <option value="Model Presenter Berita ( profesional seperti presenter berita di tv)">Model Presenter Berita (Profesional)</option>
                        </select>
                    </div>
                    <div>
                        <label htmlFor="hookStyle" className="block text-sm font-medium text-gray-300 mb-2">Model Hook</label>
                        <select id="hookStyle" value={hookStyle} onChange={e => setHookStyle(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500">
                            <option value="sesuaikan gaya promosi">Sesuaikan Gaya Promosi</option>
                            <option value="kenapa ya">"Kenapa ya..."</option>
                            <option value="kalian tahu gak">"Kalian tahu gak..."</option>
                            <option value="sumpah, nyesel baru tahu">"Sumpah, nyesel baru tahu..."</option>
                            <option value="isi sendiri">Isi Sendiri...</option>
                        </select>
                    </div>
                    {hookStyle === 'isi sendiri' && (
                        <div>
                            <label htmlFor="customHook" className="block text-sm font-medium text-gray-300 mb-2">Masukkan Hook Kustom</label>
                            <input type="text" id="customHook" value={customHook} onChange={e => setCustomHook(e.target.value)} placeholder="Tulis hook pembuka Anda..." className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500" />
                        </div>
                    )}
                     <div>
                        <label htmlFor="cta" className="block text-sm font-medium text-gray-300 mb-2">CTA / Ajakan Bertindak</label>
                        <select id="cta" value={cta} onChange={e => setCta(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500">
                            <option>Cek Link di Profil</option>
                            <option>Hubungi kami sekarang</option>
                            <option>Daftar sekarang juga</option>
                            <option>Isi Sendiri...</option>
                        </select>
                    </div>
                    {cta === 'Isi Sendiri...' && (
                        <div>
                            <label htmlFor="customCta" className="block text-sm font-medium text-gray-300 mb-2">Masukkan CTA Kustom</label>
                            <input type="text" id="customCta" value={customCta} onChange={e => setCustomCta(e.target.value)} placeholder="Contoh: Hubungi kami segera!" className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500" />
                        </div>
                    )}
                    <div>
                        <label htmlFor="scenes" className="block text-sm font-medium text-gray-300 mb-2">Jumlah Adegan</label>
                        <select id="scenes" value={sceneCount} onChange={e => setSceneCount(parseInt(e.target.value))} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500">
                            {Array.from({ length: 8 }, (_, i) => i + 3).map(num => (
                                <option key={num} value={num}>{num}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="language" className="block text-sm font-medium text-gray-300 mb-2">Bahasa Naskah</label>
                        <select id="language" value={language} onChange={e => setLanguage(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500">
                            <option>Bahasa Indonesia</option>
                            <option>English</option>
                            <option>Isi Sendiri</option>
                        </select>
                    </div>
                    {language === 'Isi Sendiri' && (
                         <div>
                            <label htmlFor="customLanguage" className="block text-sm font-medium text-gray-300 mb-2">Masukkan Bahasa</label>
                            <input type="text" id="customLanguage" value={customLanguage} onChange={e => setCustomLanguage(e.target.value)} placeholder="Contoh: Bahasa Jawa, Sunda..." className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500" />
                        </div>
                    )}
                     <div>
                        <label htmlFor="voiceOverStyle" className="block text-sm font-medium text-gray-300 mb-2">Gaya Voice Over</label>
                        <select id="voiceOverStyle" value={voiceOverStyle} onChange={e => setVoiceOverStyle(e.target.value as VoiceOverStyle)} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white focus:ring-indigo-500 focus:border-indigo-500">
                            <option value="lypsing">Lypsing (Host terlihat bicara)</option>
                            <option value="narasi">Narasi (Host tidak terlihat bicara)</option>
                        </select>
                    </div>
                </div>
            </div>

            <div className="mt-auto pt-6 border-t border-gray-700">
                <button
                    onClick={handleGenerateStoryboard}
                    disabled={isLoading || !isSetupComplete}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-colors text-lg"
                    >
                    Buat Storyboard Iklan
                </button>
            </div>
        </Card>
      </div>
      
      {error && <p className="text-red-400 text-center p-4 bg-red-900/50 rounded-lg">{error}</p>}
      
      {(currentStep === 'storyboard' || currentStep === 'final') && storyboard.length > 0 && renderStep(2, currentStep === 'final' ? "Hasil Akhir: Gambar & Video Iklan" : "Review & Edit Storyboard", (
        <div className="space-y-6">
            {currentStep === 'final' && (
                <>
                    <div className="space-y-4 my-6">
                        <button onClick={handleGenerateAllVeo3Videos} disabled={isLoading || isGeneratingAllVeo3 || isGeneratingAllSilent || regeneratingVeo3Scene !== null} className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-800 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg text-lg flex items-center justify-center gap-2">
                           {isGeneratingAllVeo3 ? 'Sedang Membuat...' : 'Buat Semua Video (VEO 3)'}
                        </button>
                         <button onClick={handleGenerateAllSilentVideos} disabled={isLoading || isGeneratingAllVeo3 || isGeneratingAllSilent || regeneratingVeo3Scene !== null} className="w-full btn-primary font-bold py-3 px-4 rounded-lg text-lg flex items-center justify-center gap-2">
                           {isGeneratingAllSilent ? 'Sedang Membuat...' : 'Buat Semua Video Bisu'}
                        </button>
                    </div>
                    <Card className="p-4 bg-yellow-900/30 border border-yellow-600 text-center">
                        <p className="font-semibold text-yellow-300">Penting:</p>
                        <p className="text-sm text-yellow-400">Video yang dibuat dengan VEO 3 tidak disimpan dalam riwayat. Harap unduh video Anda segera setelah selesai dibuat. VEO 3 tidak bisa membuat konten yang menampilkan anak-anak, konten sensual/vulgar, atau tokoh terkenal.</p>
                        <p className="text-sm text-yellow-400 mt-2">Untuk mengunduh video, klik ikon titik tiga (⋮) pada pemutar video lalu pilih "Download".</p>
                    </Card>
                </>
            )}

             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {storyboard.map((scene, index) => {
                    const activeTab = activeTabs[index] || 'image';
                    const handleTabClick = (tab: SceneTab) => setActiveTabs(prev => ({ ...prev, [index]: tab }));
                    
                    return (
                    <Card key={index} className="p-3 flex flex-col bg-gray-900/50">
                        <div className="relative w-full aspect-[9/16] bg-black rounded-lg overflow-hidden">
                           <div className="absolute top-2 left-2 z-10 flex gap-1 bg-black/50 p-1 rounded-lg">
                                <button onClick={() => handleTabClick('image')} className={`text-[10px] px-2 py-0.5 rounded ${activeTab === 'image' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}>Gambar</button>
                                <button onClick={() => handleTabClick('video1')} className={`text-[10px] px-2 py-0.5 rounded ${activeTab === 'video1' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}>Video 1</button>
                                <button onClick={() => handleTabClick('video2')} className={`text-[10px] px-2 py-0.5 rounded ${activeTab === 'video2' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}>Video 2</button>
                                <button onClick={() => handleTabClick('veo3')} className={`text-[10px] px-2 py-0.5 rounded ${activeTab === 'veo3' ? 'bg-purple-600 text-white' : 'bg-gray-700 text-gray-300'}`}>VEO 3</button>
                            </div>

                            {activeTab === 'image' && <img src={scene.image} alt={`Scene ${scene.sceneNumber}`} className="w-full h-full object-cover" />}
                            {activeTab === 'video1' && (
                                <div className="w-full h-full flex items-center justify-center">
                                    {scene.isGeneratingVideo1 && <Loader text={scene.video1Error || 'Membuat Video 1...'} />}
                                    {scene.video1Url && !scene.isGeneratingVideo1 && <video src={scene.video1Url} controls loop autoPlay muted className="w-full h-full object-contain" />}
                                    {!scene.isGeneratingVideo1 && !scene.video1Url && !scene.video1Error && <p className="text-gray-500 text-sm">Video 1 akan muncul di sini</p>}
                                    {scene.video1Error && !scene.isGeneratingVideo1 && <p className="text-red-400 text-xs p-2 text-center">{scene.video1Error}</p>}
                                </div>
                            )}
                            {activeTab === 'video2' && (
                                <div className="w-full h-full flex items-center justify-center">
                                    {scene.isGeneratingVideo2 && <Loader text={scene.video2Error || 'Membuat Video 2...'} />}
                                    {scene.video2Url && !scene.isGeneratingVideo2 && <video src={scene.video2Url} controls loop autoPlay muted className="w-full h-full object-contain" />}
                                    {!scene.isGeneratingVideo2 && !scene.video2Url && !scene.video2Error && <p className="text-gray-500 text-sm">Video 2 akan muncul di sini</p>}
                                    {scene.video2Error && !scene.isGeneratingVideo2 && <p className="text-red-400 text-xs p-2 text-center">{scene.video2Error}</p>}
                                </div>
                            )}
                            {activeTab === 'veo3' && (
                                <div className="w-full h-full flex items-center justify-center">
                                    {scene.isGeneratingVeo3Video && <Loader text={scene.veo3VideoError || 'Membuat Video VEO 3...'} />}
                                    {scene.veo3VideoUrl && !scene.isGeneratingVeo3Video && <video src={scene.veo3VideoUrl} controls loop autoPlay muted className="w-full h-full object-contain" />}
                                    {!scene.isGeneratingVeo3Video && !scene.veo3VideoUrl && !scene.veo3VideoError && <p className="text-gray-500 text-sm">Video VEO 3 akan muncul di sini</p>}
                                    {scene.veo3VideoError && !scene.isGeneratingVeo3Video && <p className="text-red-400 text-xs p-2 text-center">{scene.veo3VideoError}</p>}
                                </div>
                            )}
                            
                            {scene.isRegenerating && (
                                <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center rounded-lg">
                                    <div className="w-8 h-8 border-4 border-dashed rounded-full animate-spin border-indigo-400"></div>
                                    <p className="text-sm mt-2 text-white">Membuat ulang...</p>
                                </div>
                            )}
                        </div>
                        
                        {currentStep === 'storyboard' && (
                            <div className="py-2 flex justify-center gap-2 flex-wrap">
                                <button onClick={() => downloadAsset(scene.image, `scene_${scene.sceneNumber}.jpg`)} className="flex items-center gap-1 text-xs bg-gray-700 hover:bg-indigo-600 text-white font-semibold py-1.5 px-3 rounded-md transition-colors" title="Unduh Gambar"><DownloadIcon className="w-4 h-4"/><span>Unduh</span></button>
                                <button onClick={() => setEditingImage({ image: scene.image, index: index })} className="flex items-center gap-1 text-xs bg-gray-700 hover:bg-purple-600 text-white font-semibold py-1.5 px-3 rounded-md transition-colors" title="Edit dengan AI"><SparklesIcon className="w-4 h-4"/><span>Edit</span></button>
                                <button onClick={() => handleRegenerateScene(index)} disabled={!!storyboard.find(s=>s.isRegenerating)} className="flex items-center gap-1 text-xs bg-gray-700 hover:bg-teal-600 text-white font-semibold py-1.5 px-3 rounded-md transition-colors disabled:bg-gray-800 disabled:cursor-not-allowed" title="Buat Ulang Gambar"><svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 110 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd" /></svg><span>Ulang</span></button>
                            </div>
                        )}
                        
                        <div className="flex-1 space-y-3 pt-2 border-t border-gray-700">
                            <h3 className="font-bold text-lg text-indigo-400">Adegan {scene.sceneNumber}</h3>
                            {currentStep === 'storyboard' && (
                                <>
                                <div>
                                    <label htmlFor={`description-${index}`} className="block text-sm font-medium text-gray-300">Prompt Adegan Visual (Bisa diedit)</label>
                                    <textarea id={`description-${index}`} rows={4} className="mt-1 w-full bg-gray-700 border border-gray-600 rounded-lg p-2 text-white text-sm" value={scene.description} onChange={(e) => handleDescriptionChange(index, e.target.value)} />
                                </div>
                                <div>
                                    <div className="flex justify-between items-center"><label htmlFor={`script-${index}`} className="block text-sm font-medium text-gray-300">Naskah (Bisa diedit)</label><button onClick={() => handleCopyScript(scene.script, index)} className="flex items-center gap-1 text-xs bg-gray-600 hover:bg-gray-500 px-2 py-1 rounded">{copiedScriptIndex === index ? <CheckIcon className="w-3 h-3 text-green-400" /> : <ClipboardIcon className="w-3 h-3" />}{copiedScriptIndex === index ? 'Disalin' : 'Salin'}</button></div>
                                    <textarea id={`script-${index}`} rows={4} className="mt-1 w-full bg-gray-700 border border-gray-600 rounded-lg p-2 text-white text-sm" value={scene.script} onChange={(e) => handleScriptChange(index, e.target.value)} />
                                </div>
                                </>
                            )}
                            
                            {currentStep === 'final' && (
                                <>
                                <div className="py-2 space-y-2 text-center border-t border-gray-700">
                                    <h4 className="text-sm font-semibold text-gray-300">Download File</h4>
                                    <div className="flex justify-center gap-2 flex-wrap">
                                        <button onClick={() => downloadAsset(scene.image, `scene_${scene.sceneNumber}.jpg`)} className="flex items-center gap-1 text-xs bg-gray-700 hover:bg-indigo-600 text-white font-semibold py-1.5 px-3 rounded-md transition-colors" title="Unduh Gambar"><DownloadIcon className="w-4 h-4"/><span>Gambar</span></button>
                                        <button onClick={() => downloadAsset(scene.video1Url!, `video1_scene_${scene.sceneNumber}.mp4`)} disabled={!scene.video1Url} className="flex items-center gap-1 text-xs bg-teal-600 hover:bg-teal-700 text-white font-semibold py-1.5 px-3 rounded-md transition-colors disabled:bg-gray-800 disabled:cursor-not-allowed" title="Unduh Video 1"><VideoCameraIcon className="w-4 h-4"/><span>Video 1</span></button>
                                        <button onClick={() => downloadAsset(scene.video2Url!, `video2_scene_${scene.sceneNumber}.mp4`)} disabled={!scene.video2Url} className="flex items-center gap-1 text-xs bg-teal-600 hover:bg-teal-700 text-white font-semibold py-1.5 px-3 rounded-md transition-colors disabled:bg-gray-800 disabled:cursor-not-allowed" title="Unduh Video 2"><VideoCameraIcon className="w-4 h-4"/><span>Video 2</span></button>
                                    </div>
                                </div>
                                {(!isGeneratingAllVeo3 && storyboard.some(s => s.veo3VideoUrl || s.veo3VideoError)) && (
                                    <div className="pt-2 border-t border-gray-700 mt-2">
                                        <button
                                            onClick={() => handleGenerateVEO3SceneVideo(index)}
                                            disabled={regeneratingVeo3Scene !== null && regeneratingVeo3Scene !== index}
                                            className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 rounded-lg text-sm disabled:bg-gray-800 disabled:cursor-not-allowed"
                                        >
                                            {scene.isGeneratingVeo3Video ? 'Membuat...' : 'Ulang VEO 3'}
                                        </button>
                                    </div>
                                )}
                                 {scene.veoPrompts && (
                                    <div className="space-y-2 pt-2 border-t border-gray-700">
                                        <div className="border border-gray-700 rounded-lg overflow-hidden">
                                            <div className="flex justify-between items-center p-2 bg-gray-800 hover:bg-gray-700">
                                                <button onClick={() => setOpenVeoAccordion(openVeoAccordion === `${index}-A` ? null : `${index}-A`)} className="flex-grow flex items-center justify-between text-left focus:outline-none"><h4 className="font-semibold text-gray-300 text-xs">VEO (Cinematic)</h4><svg className={`w-4 h-4 transform transition-transform ${openVeoAccordion === `${index}-A` ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg></button>
                                                <button onClick={(e) => { e.stopPropagation(); handleCopyToClipboard(scene.veoPrompts!.promptA, `${projectId}-${scene.sceneNumber}-A`); }} className="ml-2 flex items-center gap-1 text-xs bg-gray-600 hover:bg-gray-500 px-2 py-1 rounded shrink-0">{copiedPromptId === `${projectId}-${scene.sceneNumber}-A` ? <CheckIcon className="w-3 h-3 text-green-400" /> : <ClipboardIcon className="w-3 h-3" />} {copiedPromptId === `${projectId}-${scene.sceneNumber}-A` ? 'Ok' : ''}</button>
                                            </div>
                                            {openVeoAccordion === `${index}-A` && (
                                                <div className="p-2 bg-gray-900/50">
                                                    <textarea 
                                                        value={scene.veoPrompts.promptA}
                                                        onChange={(e) => handleVeoPromptChange(index, 'promptA', e.target.value)}
                                                        className="w-full bg-gray-800 border border-gray-700 rounded-lg p-2 text-[10px] text-gray-300 leading-tight"
                                                        rows={10}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                        <div className="border border-gray-700 rounded-lg overflow-hidden">
                                            <div className="flex justify-between items-center p-2 bg-gray-800 hover:bg-gray-700">
                                                <button onClick={() => setOpenVeoAccordion(openVeoAccordion === `${index}-B` ? null : `${index}-B`)} className="flex-grow flex items-center justify-between text-left focus:outline-none"><h4 className="font-semibold text-gray-300 text-xs">VEO (Viral)</h4><svg className={`w-4 h-4 transform transition-transform ${openVeoAccordion === `${index}-B` ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg></button>
                                                <button onClick={(e) => { e.stopPropagation(); handleCopyToClipboard(scene.veoPrompts!.promptB, `${projectId}-${scene.sceneNumber}-B`); }} className="ml-2 flex items-center gap-1 text-xs bg-gray-600 hover:bg-gray-500 px-2 py-1 rounded shrink-0">{copiedPromptId === `${projectId}-${scene.sceneNumber}-B` ? <CheckIcon className="w-3 h-3 text-green-400" /> : <ClipboardIcon className="w-3 h-3" />} {copiedPromptId === `${projectId}-${scene.sceneNumber}-B` ? 'Ok' : ''}</button>
                                            </div>
                                            {openVeoAccordion === `${index}-B` && (
                                                <div className="p-2 bg-gray-900/50">
                                                    <textarea 
                                                        value={scene.veoPrompts.promptB}
                                                        onChange={(e) => handleVeoPromptChange(index, 'promptB', e.target.value)}
                                                        className="w-full bg-gray-800 border border-gray-700 rounded-lg p-2 text-[10px] text-gray-300 leading-tight"
                                                        rows={10}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                                </>
                            )}
                        </div>
                    </Card>
                );})}
            </div>
            {currentStep === 'storyboard' && (
                <div className="text-center">
                    <button onClick={handleGenerateFinalPrompts} disabled={isLoading} className="btn-primary font-bold py-3 px-8 rounded-full">
                        Lanjut ke Tahap Akhir
                    </button>
                </div>
            )}
             {currentStep === 'final' && (
                <>
                    <div className="flex justify-center gap-4 my-6">
                        <a href="https://labs.google/fx/tools/flow" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 btn-primary font-semibold py-2 px-4 rounded-lg">
                            <ExternalLinkIcon className="w-5 h-5"/>
                            Buat Di Flow AI
                        </a>
                        <a href="https://gemini.google.com/?hl=id" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 btn-primary font-semibold py-2 px-4 rounded-lg">
                            <ExternalLinkIcon className="w-5 h-5"/>
                            Buat Di Gemini
                        </a>
                    </div>
                    <Card className="p-4 sm:p-6 bg-gray-900/50">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-xl font-bold text-purple-400">Naskah Lengkap (Bisa diedit)</h3>
                             <button onClick={handleCopyFullScript} className="flex items-center gap-1 text-xs bg-gray-600 hover:bg-gray-500 px-3 py-1.5 rounded-lg transition-colors">
                                {isScriptCopied ? <CheckIcon className="w-4 h-4 text-green-400" /> : <ClipboardIcon className="w-4 h-4" />}
                                {isScriptCopied ? 'Disalin!' : 'Salin Naskah'}
                            </button>
                        </div>
                        <textarea value={fullScript} onChange={e => setFullScript(e.target.value)} rows={8} className="w-full bg-gray-800 border border-gray-700 rounded-lg p-3 text-sm text-gray-300 mb-4" />
                        
                        <a href="https://gemini.google.com/share/8851661b6e0f" target="_blank" rel="noopener noreferrer" className="w-full btn-primary font-bold py-3 px-4 rounded-lg flex items-center justify-center gap-2 hover:scale-105 transition-transform">
                            <SpeakerWaveIcon className="w-6 h-6" />
                            Buat Suara Natural (Gratis)
                        </a>
                    </Card>

                    {seoContent && <SeoDisplay content={seoContent} />}

                    <div className="text-center space-x-4 mt-6">
                         <button onClick={resetState} className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-3 px-8 rounded-full">
                            Buat Baru
                        </button>
                    </div>
                </>
            )}
        </div>
      ))}
      
      {croppingImage && (
        <ImageCropper
            src={croppingImage.image}
            onCrop={handleCropComplete}
            onClose={() => setCroppingImage(null)}
        />
       )}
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

export default ServiceManager;
