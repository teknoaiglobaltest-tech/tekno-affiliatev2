import React, { useState, useEffect, useCallback } from 'react';
import { dbService } from '../services/db';
import { Project, FashionHistoryItem, SeoContent, Avatar, Page } from '../types';
import Card from './Card';
import { DownloadIcon, ClipboardIcon, CheckIcon, SparklesIcon, VideoCameraIcon, SpeakerWaveIcon } from './icons/Icons';
import ImageCropper from './ImageCropper';
import SeoDisplay from './SeoDisplay';
import ImageEditor from './ImageEditor';

type Tab = 'ads' | 'fashion';
type ModalSceneTab = 'image' | 'video1' | 'video2';

interface HistoryProps {
  setCurrentPage: (page: Page) => void;
}

const History: React.FC<HistoryProps> = ({ setCurrentPage }) => {
  const [activeTab, setActiveTab] = useState<Tab>('ads');
  const [projects, setProjects] = useState<Project[]>([]);
  const [fashionHistory, setFashionHistory] = useState<FashionHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [copiedFashionPromptId, setCopiedFashionPromptId] = useState<number | null>(null);
  const [croppingImage, setCroppingImage] = useState<{ image: string; id: number } | null>(null);
  const [editingImage, setEditingImage] = useState<{ image: string; type: 'projectScene' | 'fashion'; id: number; sceneIndex?: number } | null>(null);
  const [openVeoAccordion, setOpenVeoAccordion] = useState<string | null>(null);
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [editableFullScript, setEditableFullScript] = useState('');
  const [activeModalTabs, setActiveModalTabs] = useState<Record<number, ModalSceneTab>>({});
  const [isScriptCopied, setIsScriptCopied] = useState(false);


  // FIX: Define a type for the grouped fashion history items to resolve type errors.
  type FashionHistoryGroup = {
    items: FashionHistoryItem[];
    seoContent: SeoContent | null;
    createdAt: string;
  };


  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [savedProjects, savedFashionHistory, avatarsData] = await Promise.all([
        dbService.getProjects(),
        dbService.getFashionHistoryItems(),
        dbService.getAvatars(),
      ]);
      setProjects(savedProjects.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      setFashionHistory(savedFashionHistory.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      setAvatars(avatarsData);
    } catch (err) {
      console.error("Failed to fetch history:", err);
      setError("Gagal memuat riwayat.");
    } finally {
        setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (selectedProject) {
        const initialScript = selectedProject.storyboard.map(s => s.script).join('\n\n');
        setEditableFullScript(initialScript);
    }
  }, [selectedProject]);


  const handleDeleteProject = async (id: number) => {
    try {
        await dbService.deleteProject(id);
        setProjects(prev => prev.filter(p => p.id !== id));
    } catch (err) {
        console.error("Failed to delete project:", err);
        setError("Gagal menghapus proyek.");
    }
  };

  const handleDeleteFashionItem = async (id: number) => {
    try {
        await dbService.deleteFashionHistoryItem(id);
        setFashionHistory(prev => prev.filter(item => item.id !== id));
    } catch (err) {
        console.error("Failed to delete fashion history item:", err);
        setError("Gagal menghapus item fashion.");
    }
  };

  const downloadAsset = (url: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPromptId(id);
    setTimeout(() => setCopiedPromptId(null), 2000);
  };
  
  const handleCopyFashionPrompt = (text: string, id: number) => {
    navigator.clipboard.writeText(text);
    setCopiedFashionPromptId(id);
    setTimeout(() => setCopiedFashionPromptId(null), 2000);
  };

  const handleCropComplete = (croppedImageUrl: string) => {
    if (!croppingImage) return;
    setFashionHistory(prev => 
        prev.map(item => 
            item.id === croppingImage.id 
                ? { ...item, outputImage: croppedImageUrl } 
                : item
        )
    );
    setCroppingImage(null);
  };
  
  const handleImageEditSave = async (newImage: string) => {
    if (!editingImage) return;

    try {
        if (editingImage.type === 'projectScene') {
            const project = projects.find(p => p.id === editingImage.id);
            if (project && editingImage.sceneIndex !== undefined) {
                const updatedStoryboard = [...project.storyboard];
                updatedStoryboard[editingImage.sceneIndex].image = newImage;
                const updatedProject = { ...project, storyboard: updatedStoryboard };
                await dbService.updateProject(updatedProject);
                // Update local state for immediate feedback
                setProjects(prev => prev.map(p => p.id === editingImage.id ? updatedProject : p));
                if (selectedProject?.id === editingImage.id) {
                    setSelectedProject(updatedProject);
                }
            }
        } else if (editingImage.type === 'fashion') {
            const item = fashionHistory.find(i => i.id === editingImage.id);
            if (item) {
                const updatedItem = { ...item, outputImage: newImage };
                await dbService.updateFashionHistoryItem(updatedItem);
                // Update local state
                setFashionHistory(prev => prev.map(i => i.id === editingImage.id ? updatedItem : i));
            }
        }
        setEditingImage(null);
    } catch (err) {
        setError("Gagal menyimpan gambar yang diedit.");
    }
  };

  const handleVeoPromptChangeInHistory = async (project: Project, sceneIndex: number, promptType: 'promptA' | 'promptB', value: string) => {
    const updatedStoryboard = [...project.storyboard];
    if (updatedStoryboard[sceneIndex] && updatedStoryboard[sceneIndex].veoPrompts) {
        const updatedScene = {
            ...updatedStoryboard[sceneIndex],
            veoPrompts: {
                ...updatedStoryboard[sceneIndex].veoPrompts!,
                [promptType]: value,
            },
        };
        updatedStoryboard[sceneIndex] = updatedScene;

        const updatedProject = { ...project, storyboard: updatedStoryboard };
        
        try {
            await dbService.updateProject(updatedProject);
            setProjects(prevProjects => prevProjects.map(p => 
                p.id === updatedProject.id ? updatedProject : p
            ));
            if (selectedProject && selectedProject.id === updatedProject.id) {
                setSelectedProject(updatedProject);
            }
        } catch (err) {
            console.error("Failed to save VEO prompt changes:", err);
            setError("Gagal menyimpan perubahan prompt VEO.");
        }
    }
  };

  const handleCopyFullScript = () => {
    navigator.clipboard.writeText(editableFullScript);
    setIsScriptCopied(true);
    setTimeout(() => setIsScriptCopied(false), 2000);
  };

  const renderProjectDetailsModal = () => {
    if (!selectedProject) return null;
    
    const handleTabClick = (sceneIndex: number, tab: ModalSceneTab) => {
        setActiveModalTabs(prev => ({ ...prev, [sceneIndex]: tab }));
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50" onClick={() => setSelectedProject(null)}>
            <Card className="w-full max-w-6xl max-h-[90vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-bold text-indigo-400">{selectedProject.productName} Campaign</h2>
                    <button onClick={() => setSelectedProject(null)} className="text-gray-400 hover:text-white text-3xl">&times;</button>
                </div>
                <p className="text-sm text-gray-400 mb-4">Dibuat pada: {new Date(selectedProject.createdAt).toLocaleString()}</p>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {selectedProject.storyboard.map((scene, index) => {
                        const activeTab = activeModalTabs[index] || 'image';
                        return (
                        <Card key={index} className="p-3 flex flex-col bg-gray-900/50">
                             <div className="relative rounded-t-lg overflow-hidden w-full aspect-[9/16] bg-black flex items-center justify-center">
                                <div className="absolute top-2 left-2 z-10 flex gap-1 bg-black/50 p-1 rounded-lg">
                                    <button onClick={() => handleTabClick(index, 'image')} className={`text-[10px] px-2 py-0.5 rounded ${activeTab === 'image' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}>Gambar</button>
                                    {scene.video1Url && <button onClick={() => handleTabClick(index, 'video1')} className={`text-[10px] px-2 py-0.5 rounded ${activeTab === 'video1' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}>Video 1</button>}
                                    {scene.video2Url && <button onClick={() => handleTabClick(index, 'video2')} className={`text-[10px] px-2 py-0.5 rounded ${activeTab === 'video2' ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}>Video 2</button>}
                                </div>
                                {activeTab === 'image' && <img src={scene.image} alt={`Scene ${scene.sceneNumber}`} className="w-full h-full object-cover" />}
                                {activeTab === 'video1' && scene.video1Url && <video src={scene.video1Url} controls loop autoPlay muted className="w-full h-full object-contain" />}
                                {activeTab === 'video2' && scene.video2Url && <video src={scene.video2Url} controls loop autoPlay muted className="w-full h-full object-contain" />}
                            </div>
                            <div className="py-2 flex justify-center gap-2 flex-wrap">
                                <button onClick={() => downloadAsset(scene.image, `scene_${scene.sceneNumber}.jpg`)} className="flex items-center gap-1 text-xs bg-gray-700 hover:bg-indigo-600 text-white font-semibold py-1.5 px-3 rounded-md transition-colors" title="Unduh Gambar"><DownloadIcon className="w-4 h-4"/><span>Unduh Gambar</span></button>
                                <button onClick={() => setEditingImage({ image: scene.image, type: 'projectScene', id: selectedProject.id!, sceneIndex: index })} className="flex items-center gap-1 text-xs bg-gray-700 hover:bg-purple-600 text-white font-semibold py-1.5 px-3 rounded-md transition-colors" title="Edit dengan AI"><SparklesIcon className="w-4 h-4"/><span>Edit</span></button>
                                {scene.video1Url && <button onClick={() => downloadAsset(scene.video1Url!, `video1_scene_${scene.sceneNumber}.mp4`)} className="flex items-center gap-1 text-xs bg-teal-600 hover:bg-teal-700 text-white font-semibold py-1.5 px-3 rounded-md transition-colors" title="Unduh Video 1"><VideoCameraIcon className="w-4 h-4"/><span>Unduh Video 1</span></button>}
                                {scene.video2Url && <button onClick={() => downloadAsset(scene.video2Url!, `video2_scene_${scene.sceneNumber}.mp4`)} className="flex items-center gap-1 text-xs bg-teal-600 hover:bg-teal-700 text-white font-semibold py-1.5 px-3 rounded-md transition-colors" title="Unduh Video 2"><VideoCameraIcon className="w-4 h-4"/><span>Unduh Video 2</span></button>}
                            </div>
                            <div className="flex-1 space-y-3 pt-2 border-t border-gray-700">
                                <h3 className="font-bold text-lg text-indigo-400">Adegan {scene.sceneNumber}</h3>
                                <div>
                                    <h4 className="font-semibold text-gray-300">Naskah</h4>
                                    <p className="text-gray-300 bg-gray-900 p-2 rounded text-sm">{scene.script}</p>
                                </div>
                                {scene.veoPrompts && (
                                    <>
                                        <div className="border border-gray-700 rounded-lg overflow-hidden">
                                            <div className="flex justify-between items-center p-3 bg-gray-800 hover:bg-gray-700">
                                                <button onClick={() => setOpenVeoAccordion(openVeoAccordion === `${index}-A` ? null : `${index}-A`)} className="flex-grow flex items-center justify-between text-left focus:outline-none"><h4 className="font-semibold text-gray-300">Prompt VEO 1 (Cinematic)</h4><svg className={`w-5 h-5 transform transition-transform ${openVeoAccordion === `${index}-A` ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg></button>
                                                <button onClick={(e) => { e.stopPropagation(); handleCopyToClipboard(scene.veoPrompts!.promptA, `${selectedProject.id}-${scene.sceneNumber}-A`); }} className="ml-4 flex items-center gap-1 text-sm bg-gray-600 hover:bg-gray-500 px-2 py-1 rounded shrink-0">{copiedPromptId === `${selectedProject.id}-${scene.sceneNumber}-A` ? <CheckIcon className="w-4 h-4 text-green-400" /> : <ClipboardIcon className="w-4 h-4" />} {copiedPromptId === `${selectedProject.id}-${scene.sceneNumber}-A` ? 'Disalin' : 'Salin'}</button>
                                            </div>
                                            {openVeoAccordion === `${index}-A` && (
                                                <div className="p-4 bg-gray-900/50">
                                                    <textarea 
                                                        value={scene.veoPrompts.promptA}
                                                        onChange={(e) => handleVeoPromptChangeInHistory(selectedProject, index, 'promptA', e.target.value)}
                                                        className="w-full bg-gray-800 border border-gray-700 rounded-lg p-2 text-sm text-gray-300"
                                                        rows={12}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                         <div className="border border-gray-700 rounded-lg overflow-hidden">
                                            <div className="flex justify-between items-center p-3 bg-gray-800 hover:bg-gray-700">
                                                <button onClick={() => setOpenVeoAccordion(openVeoAccordion === `${index}-B` ? null : `${index}-B`)} className="flex-grow flex items-center justify-between text-left focus:outline-none"><h4 className="font-semibold text-gray-300">Prompt VEO 2 (Viral)</h4><svg className={`w-5 h-5 transform transition-transform ${openVeoAccordion === `${index}-B` ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg></button>
                                                <button onClick={(e) => { e.stopPropagation(); handleCopyToClipboard(scene.veoPrompts!.promptB, `${selectedProject.id}-${scene.sceneNumber}-B`); }} className="ml-4 flex items-center gap-1 text-sm bg-gray-600 hover:bg-gray-500 px-2 py-1 rounded shrink-0">{copiedPromptId === `${selectedProject.id}-${scene.sceneNumber}-B` ? <CheckIcon className="w-4 h-4 text-green-400" /> : <ClipboardIcon className="w-4 h-4" />} {copiedPromptId === `${selectedProject.id}-${scene.sceneNumber}-B` ? 'Disalin' : 'Salin'}</button>
                                            </div>
                                            {openVeoAccordion === `${index}-B` && (
                                                <div className="p-4 bg-gray-900/50">
                                                    <textarea 
                                                        value={scene.veoPrompts.promptB}
                                                        onChange={(e) => handleVeoPromptChangeInHistory(selectedProject, index, 'promptB', e.target.value)}
                                                        className="w-full bg-gray-800 border border-gray-700 rounded-lg p-2 text-sm text-gray-300"
                                                        rows={12}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                        </Card>
                    )})}
                </div>
                
                {/* Full Script and Voiceover Section */}
                <Card className="p-4 sm:p-6 mt-6 bg-gray-900/50">
                     <div className="flex justify-between items-center mb-4">
                        <h3 className="text-xl font-bold text-purple-400">Naskah Lengkap (Bisa diedit)</h3>
                        <button onClick={handleCopyFullScript} className="flex items-center gap-1 text-xs bg-gray-600 hover:bg-gray-500 px-3 py-1.5 rounded-lg transition-colors">
                            {isScriptCopied ? <CheckIcon className="w-4 h-4 text-green-400" /> : <ClipboardIcon className="w-4 h-4" />}
                            {isScriptCopied ? 'Disalin!' : 'Salin Naskah'}
                        </button>
                    </div>
                    <textarea value={editableFullScript} onChange={e => setEditableFullScript(e.target.value)} rows={8} className="w-full bg-gray-800 border border-gray-700 rounded-lg p-3 text-sm text-gray-300 mb-4" />
                     <a href="https://gemini.google.com/share/8851661b6e0f" target="_blank" rel="noopener noreferrer" className="w-full btn-primary font-bold py-3 px-4 rounded-lg flex items-center justify-center gap-2 hover:scale-105 transition-transform">
                        <SpeakerWaveIcon className="w-6 h-6" />
                        Buat Suara Natural (Gratis)
                    </a>
                </Card>

                {selectedProject.seoContent && <SeoDisplay content={selectedProject.seoContent} />}
            </Card>
        </div>
    )
  }

  const renderContent = () => {
    if (isLoading) return <p>Memuat riwayat...</p>;
    if (error) return <p className="text-red-400">{error}</p>;

    if (activeTab === 'ads') {
        if (projects.length === 0) return <Card className="p-6 text-center"><p className="text-gray-400">Belum ada proyek iklan yang disimpan.</p></Card>;
        return (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {projects.map((project) => (
                <Card key={project.id} className="p-4 flex flex-col justify-between hover:border-indigo-500 transition-colors group">
                    <button 
                        onClick={() => handleDeleteProject(project.id!)}
                        className="absolute top-3 right-3 z-10 bg-red-600/70 p-1.5 rounded-full text-white hover:bg-red-700 transition-all opacity-0 group-hover:opacity-100"
                        aria-label="Hapus proyek"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                    <div onClick={() => setSelectedProject(project)} className="cursor-pointer h-full flex flex-col flex-grow">
                        <div className="flex-grow">
                            <h2 className="text-xl font-bold truncate">{project.productName}</h2>
                            <p className="text-sm text-gray-400 mb-2">Avatar: {project.avatarName}</p>
                            <p className="text-xs text-gray-500 mb-4">Dibuat pada: {new Date(project.createdAt).toLocaleDateString()}</p>
                            <div className="flex -space-x-4 mb-4">
                                {project.storyboard.slice(0, 4).map((scene, index) => (
                                    <img key={index} src={scene.image} alt={`Scene ${index+1}`} className="w-12 h-12 rounded-full border-2 border-gray-900 object-cover"/>
                                ))}
                                {project.storyboard.length > 4 && <div className="w-12 h-12 rounded-full bg-gray-700 flex items-center justify-center text-xs font-bold border-2 border-gray-900">+{project.storyboard.length - 4}</div>}
                            </div>
                        </div>
                        <div className="w-full text-center mt-auto bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors">
                            Lihat Detail
                        </div>
                    </div>
                </Card>
                ))}
            </div>
        );
    }

    if (activeTab === 'fashion') {
        if (fashionHistory.length === 0) return <Card className="p-6 text-center"><p className="text-gray-400">Belum ada riwayat fashion yang disimpan.</p></Card>;
        
        const groupedItems = fashionHistory.reduce((acc: Record<string, FashionHistoryGroup>, item) => {
            const key = item.batchId || `item-${item.id}`; // Fallback for items without batchId
            if (!acc[key]) {
                acc[key] = { items: [], seoContent: null, createdAt: item.createdAt };
            }
            acc[key].items.push(item);
            if (item.seoContent && !acc[key].seoContent) {
                acc[key].seoContent = item.seoContent;
            }
            return acc;
        }, {} as Record<string, FashionHistoryGroup>);

        const historyGroups = Object.values(groupedItems);
        
        return (
            <div className="space-y-8">
                {historyGroups.map((group: FashionHistoryGroup, groupIndex) => (
                    <Card key={`${group.items[0].id}-${groupIndex}`} className="p-4 space-y-4">
                        <div className="flex justify-between items-center">
                            <h3 className="text-lg font-bold text-indigo-400">
                                {group.items[0].type === 'tryon' ? 'Virtual Try-On' : `Sesi Pose Fashion (${group.items.length} Pose)`}
                            </h3>
                            <p className="text-xs text-gray-500 text-right">Dibuat pada: {new Date(group.createdAt).toLocaleString()}</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {group.items.map(item => (
                                <Card key={item.id} className="p-0 flex flex-col bg-gray-900/50 overflow-hidden">
                                     <div className="relative w-full aspect-[9/16] bg-black">
                                        {item.videoUrl ? (
                                            <video src={item.videoUrl} controls loop autoPlay muted className="w-full h-full object-contain" />
                                        ) : (
                                            <img src={item.outputImage} alt="Hasil" className="w-full h-full object-cover" />
                                        )}
                                        <button onClick={() => handleDeleteFashionItem(item.id!)} className="absolute top-2 right-2 bg-red-600/70 p-2 rounded-full text-white hover:bg-red-700 transition-all" title="Hapus">
                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                            </svg>
                                        </button>
                                     </div>
                                     <div className="p-2 mt-auto space-y-2">
                                        <div className="flex gap-2">
                                            <button onClick={() => downloadAsset(item.outputImage, `fashion_item_${item.id}.jpg`)} className="flex-1 text-xs flex items-center justify-center bg-indigo-600 hover:bg-indigo-700 text-white font-bold p-2 rounded-md transition-all" title="Unduh">
                                                <DownloadIcon className="w-4 h-4 mr-1"/> Unduh
                                            </button>
                                            <button onClick={() => setEditingImage({ image: item.outputImage, type: 'fashion', id: item.id! })} className="flex-1 text-xs flex items-center justify-center bg-purple-600 hover:bg-purple-700 text-white font-bold p-2 rounded-md transition-all" title="Edit dengan AI">
                                                <SparklesIcon className="w-4 h-4 mr-1"/> Edit
                                            </button>
                                        </div>
                                         {item.type === 'pose' && item.veoPrompt && (
                                            <button onClick={() => handleCopyFashionPrompt(item.veoPrompt!, item.id!)} className="w-full text-xs flex items-center justify-center bg-gray-600 hover:bg-gray-500 text-white font-bold py-2 px-2 rounded-md">
                                                {copiedFashionPromptId === item.id ? (
                                                    <><CheckIcon className="w-4 h-4 mr-1 text-green-400"/> Disalin!</>
                                                ) : (
                                                    <><ClipboardIcon className="w-4 h-4 mr-1"/> Salin Prompt VEO</>
                                                )}
                                            </button>
                                        )}
                                     </div>
                                </Card>
                            ))}
                        </div>
                        {group.seoContent && (
                            <div className="pt-4 border-t border-gray-700">
                                <SeoDisplay content={group.seoContent} />
                            </div>
                        )}
                    </Card>
                ))}
            </div>
        );
    }
  };

  return (
    <div className="space-y-8">
      <h1 className="text-4xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-500 to-pink-500">Riwayat Proyek</h1>
      
      <div className="border-b border-gray-700">
        <nav className="-mb-px flex space-x-8" aria-label="Tabs">
            <button onClick={() => setActiveTab('ads')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'ads' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>
                Kampanye Iklan
            </button>
            <button onClick={() => setActiveTab('fashion')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'fashion' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>
                Edit Fashion
            </button>
        </nav>
      </div>

      {renderContent()}
      {renderProjectDetailsModal()}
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

export default History;