
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { dbService } from '../services/db';
import * as avatarService from '../services/gemini/avatarService';
import * as locationService from '../services/gemini/locationService';
import * as productService from '../services/gemini/productService';
import * as serviceService from '../services/gemini/serviceService';
import { uploadImage } from '../services/gemini/imageProcessor';
import { Avatar, Product, Location, Service, Place } from '../types';
import Loader from './Loader';
import Card from './Card';
import { SparklesIcon, DownloadIcon, PencilIcon, TrashIcon, BuildingOfficeIcon } from './icons/Icons';
import ImageCropper from './ImageCropper';
import ImageEditor from './ImageEditor';
// FIX: Import useAuth to get the authentication token for API calls.
import { useAuth } from '../App';
import LoadingOverlay from './LoadingOverlay';

type Tab = 'avatar' | 'product' | 'service' | 'place' | 'location';
type AvatarMode = 'generate' | 'upload';
type LocationMode = 'upload' | 'generate';

const POLICY_ERROR_MSG = "Gagal menyimpan: Gambar ini mungkin melanggar kebijakan Google (misal: tokoh terkenal, konten eksplisit/tidak bermoral, atau membahayakan anak). Silakan ganti gambar lain atau coba edit dulu dengan Nano Banana (fitur 'Edit AI').";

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
        onRetry(attempt, error);
        const delay = delayMs * Math.pow(2, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
};

const AssetManager: React.FC = () => {
    const [activeTab, setActiveTab] = useState<Tab>('avatar');
    // FIX: Get authentication token using useAuth hook.
    const { token } = useAuth();

    // Generic states
    const [editingAsset, setEditingAsset] = useState<{ type: Tab, id: number } | null>(null);
    const [editedName, setEditedName] = useState('');
    const [editedDesc, setEditedDesc] = useState('');
    const [editingAssetImage, setEditingAssetImage] = useState<{ image: string; type: Tab; id: number; fieldName?: string } | null>(null);
    const [isSaving, setIsSaving] = useState(false); // Global saving state for overlays

    // Avatar State
    const [avatarMode, setAvatarMode] = useState<AvatarMode>('generate');
    const [generatePrompt, setGeneratePrompt] = useState<string>('A beautiful Indonesian woman, 25 years old, smiling warmly');
    const [avatarName, setAvatarName] = useState<string>('');
    const [avatarGender, setAvatarGender] = useState<'Pria' | 'Wanita'>('Wanita');
    const [editedAvatarGender, setEditedAvatarGender] = useState<'Pria' | 'Wanita'>('Wanita');
    const [generatedImage, setGeneratedImage] = useState<string | null>(null);
    const [avatarImageDataUrl, setAvatarImageDataUrl] = useState<string | null>(null); // Store full data URL for upload
    const [isAvatarLoading, setIsAvatarLoading] = useState<boolean>(false);
    const [avatarError, setAvatarError] = useState<string | null>(null);
    const [avatars, setAvatars] = useState<Avatar[]>([]);
    const [croppingModelImage, setCroppingModelImage] = useState<string | null>(null);
    const isAvatarCancelledRef = useRef(false);

    // Product State
    const [productName, setProductName] = useState('');
    const [productDesc, setProductDesc] = useState('');
    const [productImage, setProductImage] = useState<string | null>(null);
    const [productError, setProductError] = useState<string | null>(null);
    const [products, setProducts] = useState<Product[]>([]);
    const [isProductDragging, setIsProductDragging] = useState(false);
    const [croppingProductImage, setCroppingProductImage] = useState<string | null>(null);
    const [isOptimizingDesc, setIsOptimizingDesc] = useState(false);

    // Service State
    const [serviceName, setServiceName] = useState('');
    const [serviceDesc, setServiceDesc] = useState('');
    const [serviceLogo, setServiceLogo] = useState<string | null>(null);
    const [serviceError, setServiceError] = useState<string | null>(null);
    const [services, setServices] = useState<Service[]>([]);
    const [isServiceDragging, setIsServiceDragging] = useState(false);
    const [isOptimizingServiceDesc, setIsOptimizingServiceDesc] = useState(false);

    // Place State (New)
    const [placeName, setPlaceName] = useState('');
    const [placeDesc, setPlaceDesc] = useState('');
    const [placeImgExterior, setPlaceImgExterior] = useState<string | null>(null);
    const [placeImgInterior, setPlaceImgInterior] = useState<string | null>(null);
    const [placeImgBest, setPlaceImgBest] = useState<string | null>(null);
    const [placeError, setPlaceError] = useState<string | null>(null);
    const [places, setPlaces] = useState<Place[]>([]);
    const [croppingPlaceImage, setCroppingPlaceImage] = useState<{ image: string, type: 'exterior' | 'interior' | 'best' } | null>(null);

    // Location State
    const [locationMode, setLocationMode] = useState<LocationMode>('upload');
    const [locationName, setLocationName] = useState('');
    const [locationImage, setLocationImage] = useState<string | null>(null); // For upload flow
    const [locationError, setLocationError] = useState<string | null>(null);
    const [locations, setLocations] = useState<Location[]>([]);
    const [croppingLocationImage, setCroppingLocationImage] = useState<string | null>(null);
    const [isLocationLoading, setIsLocationLoading] = useState(false);
    const [locationGeneratePrompt, setLocationGeneratePrompt] = useState<string>('A modern, minimalist living room with a large window and natural light');
    const [generatedLocationImage, setGeneratedLocationImage] = useState<string | null>(null);
    const [generatedLocationDataUrl, setGeneratedLocationDataUrl] = useState<string | null>(null);
    const isLocationCancelledRef = useRef(false);


    // --- Data Fetching ---
    const fetchAllAssets = useCallback(async () => {
        try {
            const [savedAvatars, savedProducts, savedLocations, savedServices, savedPlaces] = await Promise.all([
                dbService.getAvatars(),
                dbService.getProducts(),
                dbService.getLocations(),
                dbService.getServices(),
                dbService.getPlaces()
            ]);
            setAvatars(savedAvatars);
            setProducts(savedProducts);
            setLocations(savedLocations);
            setServices(savedServices);
            setPlaces(savedPlaces);
        } catch (err) {
            console.error("Failed to fetch assets:", err);
            setAvatarError("Gagal memuat aset dari database.");
        }
    }, []);

    useEffect(() => {
        fetchAllAssets();
    }, [fetchAllAssets]);
    
    // --- Generic Functions ---
    const handleStartEdit = (item: Avatar | Product | Location | Service | Place, type: Tab) => {
        setEditingAsset({ type, id: item.id! });
        setEditedName(item.name);
        if ('description' in item) {
            setEditedDesc(item.description);
        }
        if (type === 'avatar' && 'gender' in item) {
            setEditedAvatarGender(item.gender || 'Wanita');
        }
    };

    const handleCancelEdit = () => {
        setEditingAsset(null);
        setEditedName('');
        setEditedDesc('');
    };

    const handleSaveEdit = async () => {
        if (!editingAsset) return;

        try {
            switch (editingAsset.type) {
                case 'avatar':
                    const avatarToUpdate = avatars.find(a => a.id === editingAsset.id);
                    if (avatarToUpdate) {
                        await dbService.updateAvatar({ ...avatarToUpdate, name: editedName, gender: editedAvatarGender });
                    }
                    break;
                case 'product':
                    const productToUpdate = products.find(p => p.id === editingAsset.id);
                    if (productToUpdate) {
                        await dbService.updateProduct({ ...productToUpdate, name: editedName, description: editedDesc });
                    }
                    break;
                case 'service':
                    const serviceToUpdate = services.find(s => s.id === editingAsset.id);
                    if (serviceToUpdate) {
                        await dbService.updateService({ ...serviceToUpdate, name: editedName, description: editedDesc });
                    }
                    break;
                 case 'place':
                    const placeToUpdate = places.find(p => p.id === editingAsset.id);
                    if (placeToUpdate) {
                        await dbService.updatePlace({ ...placeToUpdate, name: editedName, description: editedDesc });
                    }
                    break;
                case 'location':
                    const locationToUpdate = locations.find(l => l.id === editingAsset.id);
                    if (locationToUpdate) {
                        await dbService.updateLocation({ ...locationToUpdate, name: editedName });
                    }
                    break;
            }
            await fetchAllAssets();
            handleCancelEdit();
        } catch (err) {
            console.error("Failed to save asset:", err);
        }
    };
    
    const handleImageEditSave = async (newImage: string) => {
        if (!editingAssetImage) return;

        const base64 = newImage.split(',')[1];

        try {
            if (editingAssetImage.type === 'avatar') {
                const avatarToUpdate = avatars.find(a => a.id === editingAssetImage.id);
                if (avatarToUpdate) {
                    await dbService.updateAvatar({ ...avatarToUpdate, imageBase64: base64 });
                }
            } else if (editingAssetImage.type === 'location') {
                const locationToUpdate = locations.find(l => l.id === editingAssetImage.id);
                if (locationToUpdate) {
                    await dbService.updateLocation({ ...locationToUpdate, imageBase64: base64 });
                }
            } else if (editingAssetImage.type === 'place' && editingAssetImage.fieldName) {
                 const placeToUpdate = places.find(p => p.id === editingAssetImage.id);
                 if (placeToUpdate) {
                     await dbService.updatePlace({ ...placeToUpdate, [editingAssetImage.fieldName]: base64 });
                 }
            }
            await fetchAllAssets(); // Re-fetch to update UI
            setEditingAssetImage(null);
        } catch (err) {
            const errorSetter = editingAssetImage.type === 'avatar' ? setAvatarError : (editingAssetImage.type === 'place' ? setPlaceError : setLocationError);
            errorSetter("Gagal menyimpan gambar yang telah diedit.");
        }
    };
    
    const downloadImage = (base64Image: string, fileName: string) => {
        const link = document.createElement('a');
        link.href = `data:image/jpeg;base64,${base64Image}`;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // --- Avatar Logic ---
    const handleDeleteAvatar = async (id: number) => {
        try {
            await dbService.deleteAvatar(id);
            setAvatars(prev => prev.filter(a => a.id !== id));
        } catch (err) {
            setAvatarError("Gagal menghapus avatar.");
        }
    };
    const handleGenerateAvatar = async () => {
        if (!generatePrompt) { setAvatarError('Prompt tidak boleh kosong.'); return; }
        if (!token) { setAvatarError('Token otentikasi tidak ditemukan.'); return; }
        setIsAvatarLoading(true); setAvatarError(null); setGeneratedImage(null); setAvatarImageDataUrl(null);
        isAvatarCancelledRef.current = false;

        try {
            const imageBase64 = await cancellableRetry(
                () => avatarService.generateAvatarImage(generatePrompt, token),
                {
                    onRetry: (attempt) => setAvatarError(`Gagal, mencoba lagi... (${attempt}/5)`),
                    isCancelled: () => isAvatarCancelledRef.current
                }
            );
            setGeneratedImage(imageBase64);
            setAvatarImageDataUrl(`data:image/jpeg;base64,${imageBase64}`);
        } catch (err: any) { 
            console.error(err); 
            if (err.message.includes("cancelled")) {
                 setAvatarError('Proses dihentikan.');
            } else {
                setAvatarError('Gagal membuat avatar. Silakan coba lagi.'); 
            }
        } 
        finally { setIsAvatarLoading(false); }
    };
    
    const handleModelImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && (file.type === "image/png" || file.type === "image/jpeg")) {
            setAvatarError(null);
            const reader = new FileReader();
            reader.onloadend = () => {
                const res = reader.result as string;
                setAvatarImageDataUrl(res);
                setGeneratedImage(res.split(',')[1]);
            };
            reader.readAsDataURL(file);
        }
    };
    
    const handleModelCropComplete = (croppedImageUrl: string) => {
        setAvatarImageDataUrl(croppedImageUrl);
        setGeneratedImage(croppedImageUrl.split(',')[1]);
        setCroppingModelImage(null);
    };

    const handleSaveAvatar = async () => {
        if (!generatedImage || !avatarName || !avatarImageDataUrl) { setAvatarError('Nama avatar dan gambar harus ada untuk menyimpan.'); return; }
        if (!token) { setAvatarError('Token otentikasi tidak ditemukan.'); return; }
        
        setIsSaving(true);
        try {
            // Validate by attempting upload first
            await uploadImage(avatarImageDataUrl, token);

            const newAvatar: Avatar = { name: avatarName, imageBase64: generatedImage, gender: avatarGender };
            await dbService.addAvatar(newAvatar);
            setGeneratedImage(null);
            setAvatarImageDataUrl(null);
            setAvatarName('');
            setGeneratePrompt('A handsome man from Europe, 30s, professional look');
            setAvatarGender('Wanita');
            fetchAllAssets();
        } catch (err: any) { 
            console.error(err); 
             if (err.message === "POLICY_VIOLATION") {
                setAvatarError(POLICY_ERROR_MSG);
            } else {
                setAvatarError('Gagal menyimpan avatar. Periksa koneksi atau coba lagi.');
            }
        } finally {
            setIsSaving(false);
        }
    };

    // --- Product Logic ---
    const handleOptimizeDesc = async () => {
        if (!productName) {
            setProductError("Nama produk harus diisi terlebih dahulu.");
            return;
        }
        setProductError(null);
        setIsOptimizingDesc(true);
        try {
            const optimizedDesc = await productService.optimizeDescription(productName, productDesc);
            setProductDesc(optimizedDesc);
        } catch (err) {
            console.error("Failed to optimize description:", err);
            setProductError("Gagal mengoptimalkan deskripsi.");
        } finally {
            setIsOptimizingDesc(false);
        }
    };
    const handleDeleteProduct = async (id: number) => {
        try {
            await dbService.deleteProduct(id);
            setProducts(prev => prev.filter(p => p.id !== id));
        } catch (err) {
            setProductError("Gagal menghapus produk.");
        }
    };
    const processProductFile = (file: File) => {
        if (file && (file.type === "image/png" || file.type === "image/jpeg")) {
            setProductError(null);
            const reader = new FileReader();
            reader.onloadend = async () => {
                setProductImage(reader.result as string);
            };
            reader.readAsDataURL(file);
        } else { setProductError("Silakan unggah file PNG atau JPG."); }
    };

    const handleProductCropComplete = (croppedImageUrl: string) => {
        setProductImage(croppedImageUrl);
        setCroppingProductImage(null);
    };

    const handleProductImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0]) processProductFile(e.target.files[0]); };
    const handleProductDrop = (e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault(); e.stopPropagation(); setIsProductDragging(false);
        if (e.dataTransfer.files?.[0]) processProductFile(e.dataTransfer.files[0]);
    };
    const handleSaveProduct = async () => {
        if (!productName || !productImage) { setProductError('Nama produk dan gambar harus diisi.'); return; }
        if (!token) { setProductError('Token otentikasi tidak ditemukan.'); return; }

        setIsSaving(true);
        setProductError(null);
        try {
             // Validate by attempting upload first
            await uploadImage(productImage, token);

            const newProduct: Product = { name: productName, description: productDesc, imageBase64: productImage.split(',')[1] };
            await dbService.addProduct(newProduct);
            setProductName(''); setProductDesc(''); setProductImage(null);
            fetchAllAssets();
        } catch (err: any) { 
            console.error(err); 
            if (err.message === "POLICY_VIOLATION") {
                setProductError(POLICY_ERROR_MSG);
            } else {
                setProductError('Gagal menyimpan produk.'); 
            }
        } finally {
            setIsSaving(false);
        }
    };

    // --- Service Logic ---
    const handleOptimizeServiceDesc = async () => {
        if (!serviceName) {
            setServiceError("Nama jasa/brand harus diisi terlebih dahulu.");
            return;
        }
        setServiceError(null);
        setIsOptimizingServiceDesc(true);
        try {
            const optimizedDesc = await serviceService.optimizeServiceDescription(serviceName, serviceDesc);
            setServiceDesc(optimizedDesc);
        } catch (err) {
            console.error("Failed to optimize service description:", err);
            setServiceError("Gagal mengoptimalkan deskripsi.");
        } finally {
            setIsOptimizingServiceDesc(false);
        }
    };
    const handleDeleteService = async (id: number) => {
        try {
            await dbService.deleteService(id);
            setServices(prev => prev.filter(s => s.id !== id));
        } catch (err) {
            setServiceError("Gagal menghapus jasa.");
        }
    };
    const processServiceFile = (file: File) => {
        if (file && (file.type === "image/png" || file.type === "image/jpeg")) {
            setServiceError(null);
            const reader = new FileReader();
            reader.onloadend = () => setServiceLogo(reader.result as string);
            reader.readAsDataURL(file);
        } else { setServiceError("Silakan unggah file PNG atau JPG."); }
    };
    const handleServiceImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0]) processServiceFile(e.target.files[0]); };
    const handleServiceDrop = (e: React.DragEvent<HTMLLabelElement>) => {
        e.preventDefault(); e.stopPropagation(); setIsServiceDragging(false);
        if (e.dataTransfer.files?.[0]) processServiceFile(e.dataTransfer.files[0]);
    };
    const handleSaveService = async () => {
        if (!serviceName || !serviceDesc) { setServiceError('Nama dan deskripsi jasa harus diisi.'); return; }
        if (!token) { setServiceError('Token otentikasi tidak ditemukan.'); return; }

        setIsSaving(true);
        setServiceError(null);
        try {
             if (serviceLogo) {
                 // Validate logo if present
                 await uploadImage(serviceLogo, token);
             }

            const newService: Omit<Service, 'id'> = { 
                name: serviceName, 
                description: serviceDesc, 
                logoImageBase64: serviceLogo ? serviceLogo.split(',')[1] : undefined,
                createdAt: new Date().toISOString()
            };
            await dbService.addService(newService);
            setServiceName(''); setServiceDesc(''); setServiceLogo(null);
            fetchAllAssets();
        } catch (err: any) { 
            console.error(err); 
            if (err.message === "POLICY_VIOLATION") {
                setServiceError(POLICY_ERROR_MSG);
            } else {
                setServiceError('Gagal menyimpan jasa.'); 
            }
        } finally {
            setIsSaving(false);
        }
    };

    // --- Place Logic ---
    const handleDeletePlace = async (id: number) => {
        try {
            await dbService.deletePlace(id);
            setPlaces(prev => prev.filter(p => p.id !== id));
        } catch (err) {
            setPlaceError("Gagal menghapus tempat.");
        }
    };
    const handlePlaceImageUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'exterior' | 'interior' | 'best') => {
         const file = e.target.files?.[0];
         if (file && (file.type === "image/png" || file.type === "image/jpeg")) {
             setPlaceError(null);
             const reader = new FileReader();
             reader.onloadend = () => {
                 const res = reader.result as string;
                 if (type === 'exterior') setPlaceImgExterior(res);
                 else if (type === 'interior') setPlaceImgInterior(res);
                 else setPlaceImgBest(res);
             };
             reader.readAsDataURL(file);
         }
    };
    const handleSavePlace = async () => {
        if (!placeName || !placeDesc || !placeImgExterior || !placeImgInterior || !placeImgBest) {
            setPlaceError('Semua field (nama, deskripsi, 3 gambar) wajib diisi.');
            return;
        }
        if (!token) { setPlaceError('Token otentikasi tidak ditemukan.'); return; }

        setIsSaving(true);
        setPlaceError(null);
        try {
            // Validate all 3 images
            await Promise.all([
                uploadImage(placeImgExterior, token),
                uploadImage(placeImgInterior, token),
                uploadImage(placeImgBest, token)
            ]);

            const newPlace: Place = {
                name: placeName,
                description: placeDesc,
                imageExterior: placeImgExterior.split(',')[1],
                imageInterior: placeImgInterior.split(',')[1],
                imageBest: placeImgBest.split(',')[1],
            };
            await dbService.addPlace(newPlace);
            setPlaceName(''); setPlaceDesc('');
            setPlaceImgExterior(null); setPlaceImgInterior(null); setPlaceImgBest(null);
            fetchAllAssets();
        } catch (err: any) { 
            console.error(err); 
            if (err.message === "POLICY_VIOLATION") {
                setPlaceError(POLICY_ERROR_MSG);
            } else {
                setPlaceError('Gagal menyimpan tempat.'); 
            }
        } finally {
            setIsSaving(false);
        }
    };


    // --- Location Logic ---
    const handleDeleteLocation = async (id: number) => {
        try {
            await dbService.deleteLocation(id);
            setLocations(prev => prev.filter(l => l.id !== id));
        } catch (err) {
            setLocationError("Gagal menghapus lokasi.");
        }
    };
    const handleLocationImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && (file.type === "image/png" || file.type === "image/jpeg")) {
            setLocationError(null);
            const reader = new FileReader();
            reader.onloadend = () => {
                setLocationImage(reader.result as string);
            };
            reader.readAsDataURL(file);
        } else {
            setLocationError("Silakan unggah file PNG atau JPG.");
        }
    };

    const handleLocationCropComplete = (croppedImageUrl: string) => {
        setLocationImage(croppedImageUrl);
        setCroppingLocationImage(null);
    };

    const handleSaveLocation = async () => {
        if (!locationName || !locationImage) { setLocationError('Nama dan gambar lokasi harus diisi.'); return; }
        if (!token) { setLocationError('Token otentikasi tidak ditemukan.'); return; }

        setIsSaving(true);
        setLocationError(null);
        try {
             // Validate by attempting upload
            await uploadImage(locationImage, token);

            const newLocation: Location = { name: locationName, imageBase64: locationImage.split(',')[1] };
            await dbService.addLocation(newLocation);
            setLocationName(''); setLocationImage(null);
            fetchAllAssets();
        } catch (err: any) { 
            console.error(err); 
            if (err.message === "POLICY_VIOLATION") {
                setLocationError(POLICY_ERROR_MSG);
            } else {
                setLocationError('Gagal menyimpan lokasi.'); 
            }
        } finally {
            setIsSaving(false);
        }
    };
    
    const handleGenerateLocation = async () => {
        if (!locationGeneratePrompt) { setLocationError('Prompt tidak boleh kosong.'); return; }
        if (!token) { setLocationError('Token otentikasi tidak ditemukan.'); return; }
        setIsLocationLoading(true); setLocationError(null); setGeneratedLocationImage(null); setGeneratedLocationDataUrl(null);
        isLocationCancelledRef.current = false;

        try {
            const imageBase64 = await cancellableRetry(
                () => locationService.generateLocationImage(locationGeneratePrompt, token),
                {
                    onRetry: (attempt) => setLocationError(`Gagal, mencoba lagi... (${attempt}/5)`),
                    isCancelled: () => isLocationCancelledRef.current
                }
            );
            setGeneratedLocationImage(imageBase64);
            setGeneratedLocationDataUrl(`data:image/jpeg;base64,${imageBase64}`);
        } catch (err: any) { 
            console.error(err); 
            if (err.message.includes("cancelled")) {
                 setLocationError('Proses dihentikan.');
            } else {
                setLocationError('Gagal membuat lokasi. Silakan coba lagi.'); 
            }
        } 
        finally { setIsLocationLoading(false); }
    };

    const handleSaveGeneratedLocation = async () => {
        if (!generatedLocationImage || !locationName || !generatedLocationDataUrl) { setLocationError('Nama lokasi dan gambar harus ada untuk menyimpan.'); return; }
        if (!token) { setLocationError('Token otentikasi tidak ditemukan.'); return; }

        setIsSaving(true);
        try {
            // Validate by attempting upload
            await uploadImage(generatedLocationDataUrl, token);

            const newLocation: Location = { name: locationName, imageBase64: generatedLocationImage };
            await dbService.addLocation(newLocation);
            setGeneratedLocationImage(null);
            setGeneratedLocationDataUrl(null);
            setLocationName('');
            fetchAllAssets();
        } catch (err: any) { 
            console.error(err); 
             if (err.message === "POLICY_VIOLATION") {
                setLocationError(POLICY_ERROR_MSG);
            } else {
                setLocationError('Gagal menyimpan lokasi.'); 
            }
        } finally {
            setIsSaving(false);
        }
    };
    
    const renderAvatarTab = () => (
        <div className="space-y-8">
            <Card className="p-6">
                <div className="flex justify-center mb-4 border border-gray-600 rounded-lg p-1 w-full max-w-sm mx-auto">
                    <button onClick={() => { setAvatarMode('generate'); setGeneratedImage(null); setAvatarError(null); }} className={`w-1/2 py-2 rounded-md text-sm font-semibold transition-colors ${avatarMode === 'generate' ? 'bg-indigo-600' : 'hover:bg-gray-700'}`}>Generate AI</button>
                    <button onClick={() => { setAvatarMode('upload'); setGeneratedImage(null); setAvatarError(null); }} className={`w-1/2 py-2 rounded-md text-sm font-semibold transition-colors ${avatarMode === 'upload' ? 'bg-indigo-600' : 'hover:bg-gray-700'}`}>Upload Model</button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {avatarMode === 'generate' ? (
                        <div className="space-y-4">
                            <h2 className="text-xl font-semibold text-indigo-400">Generate Avatar Baru</h2>
                            <div>
                                <label htmlFor="prompt" className="block mb-2 text-sm font-medium text-gray-300">Deskripsi Avatar (Prompt)</label>
                                <textarea id="prompt" rows={4} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={generatePrompt} onChange={(e) => setGeneratePrompt(e.target.value)} />
                            </div>
                            <button onClick={handleGenerateAvatar} disabled={isAvatarLoading} className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-900 text-white font-bold py-3 px-4 rounded-lg">
                                {isAvatarLoading ? 'Membuat...' : 'Buat Gambar Avatar'}
                            </button>
                        </div>
                    ) : (
                         <div className="space-y-4">
                            <h2 className="text-xl font-semibold text-indigo-400">Upload Foto Model</h2>
                            <p className="text-sm text-gray-400">Unggah foto model Anda (PNG/JPG).</p>
                            <div>
                                <label className="block mb-2 text-sm font-medium text-gray-300">File Gambar</label>
                                <div className="flex items-center justify-center w-full">
                                    <label htmlFor="model-upload" className="flex flex-col items-center justify-center w-full h-32 border-2 border-gray-600 border-dashed rounded-lg cursor-pointer bg-gray-700/50 hover:bg-gray-700">
                                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                            <p className="text-sm text-gray-400">Klik atau seret file</p>
                                        </div>
                                        <input id="model-upload" type="file" className="hidden" accept="image/png, image/jpeg" onChange={handleModelImageUpload} />
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex flex-col items-center justify-center bg-gray-700/50 rounded-lg p-4 min-h-[250px]">
                        {isAvatarLoading && <Loader text="AI sedang bekerja..." onCancel={() => isAvatarCancelledRef.current = true} />}
                        {avatarError && !isAvatarLoading && <p className="text-red-400 text-sm text-center">{avatarError}</p>}
                        {generatedImage && (
                            <div className="text-center space-y-4 w-full">
                                 <img src={`data:image/jpeg;base64,${generatedImage}`} alt="Generated Avatar" className="rounded-lg max-w-xs mx-auto shadow-lg" />
                                <div>
                                    <label htmlFor="avatarName" className="block mb-2 text-sm font-medium text-gray-300">Nama Avatar/Model</label>
                                    <input type="text" id="avatarName" className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={avatarName} onChange={(e) => setAvatarName(e.target.value)} placeholder="e.g., Model Pria Profesional" />
                                </div>
                                <div>
                                    <label className="block mb-2 text-sm font-medium text-gray-300">Jenis Kelamin</label>
                                    <div className="flex justify-center gap-6 bg-gray-700 border border-gray-600 rounded-lg p-2">
                                        <label className="flex items-center cursor-pointer">
                                            <input type="radio" name="gender" value="Wanita" checked={avatarGender === 'Wanita'} onChange={() => setAvatarGender('Wanita')} className="w-4 h-4 text-indigo-600 bg-gray-900 border-gray-500 focus:ring-indigo-600 ring-offset-gray-800 focus:ring-2"/>
                                            <span className="ml-2 text-sm font-medium text-gray-300">Wanita</span>
                                        </label>
                                        <label className="flex items-center cursor-pointer">
                                            <input type="radio" name="gender" value="Pria" checked={avatarGender === 'Pria'} onChange={() => setAvatarGender('Pria')} className="w-4 h-4 text-indigo-600 bg-gray-900 border-gray-500 focus:ring-indigo-600 ring-offset-gray-800 focus:ring-2"/>
                                            <span className="ml-2 text-sm font-medium text-gray-300">Pria</span>
                                        </label>
                                    </div>
                                </div>
                                <button onClick={handleSaveAvatar} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-4 rounded-lg">Simpan Avatar</button>
                            </div>
                        )}
                        {!isAvatarLoading && !generatedImage && <p className="text-gray-400">Hasil akan muncul di sini.</p>}
                    </div>
                </div>
            </Card>
            <div className="space-y-4">
                <h2 className="text-2xl font-semibold">Avatar Tersimpan</h2>
                {avatars.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                        {avatars.map((avatar) => (
                             (editingAsset && editingAsset.type === 'avatar' && editingAsset.id === avatar.id) ? (
                                <Card key={avatar.id} className="p-2 space-y-2 flex flex-col justify-between">
                                    <input type="text" value={editedName} onChange={(e) => setEditedName(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded p-1 text-xs" />
                                    <div className="flex justify-around gap-1 bg-gray-700 border border-gray-600 rounded p-1">
                                        <label className="flex items-center cursor-pointer text-xs">
                                            <input type="radio" name={`gender-edit-${avatar.id}`} value="Wanita" checked={editedAvatarGender === 'Wanita'} onChange={() => setEditedAvatarGender('Wanita')} className="w-3 h-3 text-indigo-600 bg-gray-900 border-gray-500 focus:ring-indigo-600"/>
                                            <span className="ml-1">W</span>
                                        </label>
                                        <label className="flex items-center cursor-pointer text-xs">
                                            <input type="radio" name={`gender-edit-${avatar.id}`} value="Pria" checked={editedAvatarGender === 'Pria'} onChange={() => setEditedAvatarGender('Pria')} className="w-3 h-3 text-indigo-600 bg-gray-900 border-gray-500 focus:ring-indigo-600"/>
                                            <span className="ml-1">P</span>
                                        </label>
                                    </div>
                                    <div className="flex gap-2 mt-1">
                                        <button onClick={handleSaveEdit} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-1 px-2 rounded text-xs">Simpan</button>
                                        <button onClick={handleCancelEdit} className="w-full bg-gray-600 hover:bg-gray-500 text-white font-bold py-1 px-2 rounded text-xs">Batal</button>
                                    </div>
                                </Card>
                             ) : (
                                <Card key={avatar.id} className="p-2 text-center flex flex-col">
                                    <div className="relative aspect-square w-full overflow-hidden rounded-md bg-gray-900">
                                        <img src={`data:image/jpeg;base64,${avatar.imageBase64}`} alt="" className="absolute inset-0 h-full w-full object-cover blur-md scale-110" aria-hidden="true" />
                                        <img src={`data:image/jpeg;base64,${avatar.imageBase64}`} alt={avatar.name} className="relative h-full w-full object-contain" />
                                    </div>
                                    <div className="flex-grow flex flex-col justify-between">
                                        <p className="text-sm font-medium truncate mt-2">{avatar.name}</p>
                                        <div className="grid grid-cols-2 gap-1.5 mt-2">
                                            <button onClick={() => downloadImage(avatar.imageBase64, `${avatar.name.replace(/\s+/g, '_')}.jpg`)} className="flex items-center justify-center gap-1 text-xs bg-gray-700 hover:bg-green-600 text-white font-semibold py-1.5 px-2 rounded-md transition-colors">
                                                <DownloadIcon className="w-3 h-3" />
                                                <span>Unduh</span>
                                            </button>
                                            <button onClick={() => handleStartEdit(avatar, 'avatar')} className="flex items-center justify-center gap-1 text-xs bg-gray-700 hover:bg-blue-600 text-white font-semibold py-1.5 px-2 rounded-md transition-colors">
                                                <PencilIcon className="w-3 h-3" />
                                                <span>Edit</span>
                                            </button>
                                            <button onClick={() => setEditingAssetImage({ image: `data:image/jpeg;base64,${avatar.imageBase64}`, type: 'avatar', id: avatar.id! })} className="flex items-center justify-center gap-1 text-xs bg-gray-700 hover:bg-purple-600 text-white font-semibold py-1.5 px-2 rounded-md transition-colors">
                                                <SparklesIcon className="w-3 h-3" />
                                                <span>Ulang (AI)</span>
                                            </button>
                                            <button onClick={() => handleDeleteAvatar(avatar.id!)} className="flex items-center justify-center gap-1 text-xs bg-gray-700 hover:bg-red-600 text-white font-semibold py-1.5 px-2 rounded-md transition-colors">
                                                <TrashIcon className="w-3 h-3" />
                                                <span>Hapus</span>
                                            </button>
                                        </div>
                                    </div>
                                </Card>
                            )
                        ))}
                    </div>
                ) : <p className="text-gray-400">Belum ada avatar yang disimpan.</p>}
            </div>
        </div>
    );
    
    const renderProductTab = () => (
         <div className="space-y-8">
            <Card className="p-6">
                <h2 className="text-2xl font-semibold text-indigo-400 mb-4">Tambah Produk Baru</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                    <div><label htmlFor="productName" className="block mb-2 text-sm font-medium text-gray-300">Nama Produk</label><input type="text" id="productName" className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={productName} onChange={(e) => setProductName(e.target.value)} /></div>
                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <label htmlFor="productDesc" className="block text-sm font-medium text-gray-300">Deskripsi Singkat (Opsional)</label>
                            <button onClick={handleOptimizeDesc} disabled={isOptimizingDesc || !productName} className="text-xs bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white font-semibold py-1 px-2 rounded-md transition-colors flex items-center gap-1">
                                {isOptimizingDesc ? <div className="w-3 h-3 border-2 border-dashed rounded-full animate-spin border-white"></div> : '✨'}
                                Optimasi AI
                            </button>
                        </div>
                        <textarea id="productDesc" rows={4} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={productDesc} onChange={(e) => setProductDesc(e.target.value)} />
                    </div>
                </div>
                <div className="space-y-4">
                    <label className="block text-sm font-medium text-gray-300">Gambar Produk</label>
                    <div className="flex items-center justify-center w-full">
                    <label htmlFor="product-dropzone" className={`flex flex-col items-center justify-center w-full h-64 border-2 border-gray-600 border-dashed rounded-lg cursor-pointer bg-gray-700/50 hover:bg-gray-700 ${isProductDragging ? 'border-indigo-500' : ''}`} onDragEnter={(e) => {e.preventDefault(); e.stopPropagation(); setIsProductDragging(true);}} onDragOver={(e) => {e.preventDefault(); e.stopPropagation();}} onDragLeave={(e) => {e.preventDefault(); e.stopPropagation(); setIsProductDragging(false);}} onDrop={handleProductDrop}>
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                            {productImage ? <img src={productImage} alt="Preview" className="max-h-56 rounded-lg"/> : <p className="text-sm text-gray-400">Klik atau seret file</p>}
                        </div>
                        <input id="product-dropzone" type="file" className="hidden" accept="image/png, image/jpeg" onChange={handleProductImageUpload} />
                    </label>
                    </div>
                </div>
                </div>
                {productError && <p className="text-red-400 mt-4 text-center text-sm">{productError}</p>}
                <button onClick={handleSaveProduct} className="mt-6 w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 text-white font-bold py-3 px-4 rounded-lg">Simpan Produk</button>
            </Card>
            <div className="space-y-4">
                <h2 className="text-2xl font-semibold">Produk Tersimpan</h2>
                {products.length > 0 ? <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">{products.map((p) => (
                    (editingAsset && editingAsset.type === 'product' && editingAsset.id === p.id) ? (
                        <Card key={p.id} className="p-2 space-y-2 flex flex-col justify-between">
                            <input type="text" value={editedName} onChange={(e) => setEditedName(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded p-1 text-xs" placeholder="Nama Produk" />
                            <textarea value={editedDesc} onChange={(e) => setEditedDesc(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded p-1 text-xs" rows={3} placeholder="Deskripsi"></textarea>
                            <div className="flex gap-2 mt-1">
                                <button onClick={handleSaveEdit} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-1 px-2 rounded text-xs">Simpan</button>
                                <button onClick={handleCancelEdit} className="w-full bg-gray-600 hover:bg-gray-500 text-white font-bold py-1 px-2 rounded text-xs">Batal</button>
                            </div>
                        </Card>
                    ) : (
                    <Card key={p.id} className="p-2 text-center group relative">
                         <div className="absolute top-2 right-2 z-10 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleDeleteProduct(p.id!)} className="bg-red-600/80 p-1 rounded-full text-white hover:bg-red-700" title="Hapus">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                            <button onClick={() => handleStartEdit(p, 'product')} className="bg-blue-600/80 p-1 rounded-full text-white hover:bg-blue-700" title="Edit">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg>
                            </button>
                        </div>
                        <div className="relative aspect-square w-full overflow-hidden rounded-md bg-gray-900">
                            <img src={`data:image/jpeg;base64,${p.imageBase64}`} alt="" className="absolute inset-0 h-full w-full object-cover blur-md scale-110" aria-hidden="true" />
                            <img src={`data:image/jpeg;base64,${p.imageBase64}`} alt={p.name} className="relative h-full w-full object-contain" />
                        </div>
                        <p className="text-sm font-medium truncate mt-2">{p.name}</p>
                    </Card>
                    )
                ))}</div> : <p className="text-gray-400">Belum ada produk.</p>}
            </div>
        </div>
    );

    const renderServiceTab = () => (
         <div className="space-y-8">
            <Card className="p-6">
                <h2 className="text-2xl font-semibold text-indigo-400 mb-4">Tambah Jasa/Brand Baru</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <div><label htmlFor="serviceName" className="block mb-2 text-sm font-medium text-gray-300">Nama Jasa/Brand</label><input type="text" id="serviceName" className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={serviceName} onChange={(e) => setServiceName(e.target.value)} /></div>
                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label htmlFor="serviceDesc" className="block text-sm font-medium text-gray-300">Deskripsi Jasa</label>
                                <button onClick={handleOptimizeServiceDesc} disabled={isOptimizingServiceDesc || !serviceName} className="text-xs bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white font-semibold py-1 px-2 rounded-md transition-colors flex items-center gap-1">
                                    {isOptimizingServiceDesc ? <div className="w-3 h-3 border-2 border-dashed rounded-full animate-spin border-white"></div> : '✨'}
                                    Optimasi AI
                                </button>
                            </div>
                            <textarea id="serviceDesc" rows={4} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={serviceDesc} onChange={(e) => setServiceDesc(e.target.value)} />
                        </div>
                    </div>
                    <div className="space-y-4">
                        <label className="block text-sm font-medium text-gray-300">Logo (Opsional)</label>
                        <div className="flex items-center justify-center w-full">
                        <label htmlFor="service-dropzone" className={`flex flex-col items-center justify-center w-full h-64 border-2 border-gray-600 border-dashed rounded-lg cursor-pointer bg-gray-700/50 hover:bg-gray-700 ${isServiceDragging ? 'border-indigo-500' : ''}`} onDragEnter={(e) => {e.preventDefault(); e.stopPropagation(); setIsServiceDragging(true);}} onDragOver={(e) => {e.preventDefault(); e.stopPropagation();}} onDragLeave={(e) => {e.preventDefault(); e.stopPropagation(); setIsServiceDragging(false);}} onDrop={handleServiceDrop}>
                            <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                {serviceLogo ? <img src={serviceLogo} alt="Preview" className="max-h-56 rounded-lg"/> : <p className="text-sm text-gray-400">Klik atau seret logo</p>}
                            </div>
                            <input id="service-dropzone" type="file" className="hidden" accept="image/png, image/jpeg" onChange={handleServiceImageUpload} />
                        </label>
                        </div>
                    </div>
                </div>
                {serviceError && <p className="text-red-400 mt-4 text-center text-sm">{serviceError}</p>}
                <button onClick={handleSaveService} className="mt-6 w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 text-white font-bold py-3 px-4 rounded-lg">Simpan Jasa/Brand</button>
            </Card>
            <div className="space-y-4">
                <h2 className="text-2xl font-semibold">Jasa Tersimpan</h2>
                {services.length > 0 ? <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">{services.map((s) => (
                    (editingAsset && editingAsset.type === 'service' && editingAsset.id === s.id) ? (
                        <Card key={s.id} className="p-2 space-y-2 flex flex-col justify-between">
                            <input type="text" value={editedName} onChange={(e) => setEditedName(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded p-1 text-xs" placeholder="Nama Jasa" />
                            <textarea value={editedDesc} onChange={(e) => setEditedDesc(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded p-1 text-xs" rows={3} placeholder="Deskripsi"></textarea>
                            <div className="flex gap-2 mt-1">
                                <button onClick={handleSaveEdit} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-1 px-2 rounded text-xs">Simpan</button>
                                <button onClick={handleCancelEdit} className="w-full bg-gray-600 hover:bg-gray-500 text-white font-bold py-1 px-2 rounded text-xs">Batal</button>
                            </div>
                        </Card>
                    ) : (
                    <Card key={s.id} className="p-2 text-center group relative">
                         <div className="absolute top-2 right-2 z-10 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleDeleteService(s.id!)} className="bg-red-600/80 p-1 rounded-full text-white hover:bg-red-700" title="Hapus">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                            <button onClick={() => handleStartEdit(s, 'service')} className="bg-blue-600/80 p-1 rounded-full text-white hover:bg-blue-700" title="Edit">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg>
                            </button>
                        </div>
                        <div className="relative aspect-square w-full overflow-hidden rounded-md bg-gray-900 flex items-center justify-center text-indigo-400 font-bold">
                           {s.logoImageBase64 ? (
                                <img src={`data:image/png;base64,${s.logoImageBase64}`} alt={s.name} className="relative h-full w-full object-contain p-1" />
                           ) : (
                               <span>{s.name.charAt(0)}</span>
                           )}
                        </div>
                        <p className="text-sm font-medium truncate mt-2">{s.name}</p>
                    </Card>
                    )
                ))}</div> : <p className="text-gray-400">Belum ada jasa yang disimpan.</p>}
            </div>
        </div>
    );

    const renderPlaceTab = () => (
        <div className="space-y-8">
            <Card className="p-6">
                <h2 className="text-2xl font-semibold text-indigo-400 mb-4">Tambah Tempat Baru</h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-4">
                         <div>
                            <label htmlFor="placeName" className="block mb-2 text-sm font-medium text-gray-300">Nama Tempat</label>
                            <input type="text" id="placeName" className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={placeName} onChange={(e) => setPlaceName(e.target.value)} placeholder="Contoh: Villa Indah" />
                        </div>
                        <div>
                            <label htmlFor="placeDesc" className="block mb-2 text-sm font-medium text-gray-300">Deskripsi Tempat</label>
                            <textarea id="placeDesc" rows={4} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={placeDesc} onChange={(e) => setPlaceDesc(e.target.value)} placeholder="Jelaskan detail tempat..." />
                        </div>
                    </div>
                    <div className="space-y-4">
                        <p className="text-sm font-medium text-gray-300 mb-2">Foto Tempat (Wajib 3)</p>
                        <div className="grid grid-cols-3 gap-3">
                            {[
                                { type: 'exterior', label: '1. Tampak Luar', img: placeImgExterior },
                                { type: 'interior', label: '2. Tampak Dalam', img: placeImgInterior },
                                { type: 'best', label: '3. Spot Terbaik', img: placeImgBest }
                            ].map(item => (
                                <div key={item.type} className="space-y-2">
                                    <label className="block text-xs text-gray-400 text-center">{item.label}</label>
                                    <label className="flex flex-col items-center justify-center w-full aspect-square border-2 border-gray-600 border-dashed rounded-lg cursor-pointer bg-gray-700/50 hover:bg-gray-700 overflow-hidden">
                                         {item.img ? (
                                            <img src={item.img} alt={item.label} className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="text-center p-2">
                                                <p className="text-xs text-gray-500">Upload</p>
                                            </div>
                                        )}
                                        <input type="file" className="hidden" accept="image/png, image/jpeg" onChange={(e) => handlePlaceImageUpload(e, item.type as any)} />
                                    </label>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                {placeError && <p className="text-red-400 mt-4 text-center text-sm">{placeError}</p>}
                <button onClick={handleSavePlace} className="mt-6 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 px-4 rounded-lg">Simpan Tempat</button>
            </Card>
             <div className="space-y-4">
                <h2 className="text-2xl font-semibold">Tempat Tersimpan</h2>
                 {places.length > 0 ? <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">{places.map((p) => (
                    (editingAsset && editingAsset.type === 'place' && editingAsset.id === p.id) ? (
                         <Card key={p.id} className="p-3 space-y-3 flex flex-col">
                             <input type="text" value={editedName} onChange={(e) => setEditedName(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded p-1 text-sm" placeholder="Nama Tempat" />
                            <textarea value={editedDesc} onChange={(e) => setEditedDesc(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded p-1 text-sm" rows={2} placeholder="Deskripsi"></textarea>
                            <div className="flex gap-2 mt-auto">
                                <button onClick={handleSaveEdit} className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-1.5 rounded text-xs">Simpan</button>
                                <button onClick={handleCancelEdit} className="flex-1 bg-gray-600 hover:bg-gray-500 text-white font-bold py-1.5 rounded text-xs">Batal</button>
                            </div>
                        </Card>
                    ) : (
                    <Card key={p.id} className="p-3 flex flex-col group relative">
                         <div className="absolute top-2 right-2 z-10 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleDeletePlace(p.id!)} className="bg-red-600/80 p-1.5 rounded-full text-white hover:bg-red-700" title="Hapus">
                                <TrashIcon className="h-4 w-4" />
                            </button>
                            <button onClick={() => handleStartEdit(p, 'place')} className="bg-blue-600/80 p-1.5 rounded-full text-white hover:bg-blue-700" title="Edit Teks">
                                <PencilIcon className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1 mb-2">
                            {['imageExterior', 'imageInterior', 'imageBest'].map((field, idx) => (
                                <div key={field} className="relative aspect-square bg-gray-900 rounded overflow-hidden group/img">
                                    <img src={`data:image/jpeg;base64,${(p as any)[field]}`} alt={`View ${idx+1}`} className="w-full h-full object-cover" />
                                    <button onClick={() => setEditingAssetImage({ image: `data:image/jpeg;base64,${(p as any)[field]}`, type: 'place', id: p.id!, fieldName: field })} className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover/img:opacity-100 transition-opacity">
                                        <PencilIcon className="w-4 h-4 text-white" />
                                    </button>
                                </div>
                            ))}
                        </div>
                        <h3 className="font-bold truncate">{p.name}</h3>
                        <p className="text-xs text-gray-400 line-clamp-2">{p.description}</p>
                    </Card>
                    )
                 ))}</div> : <p className="text-gray-400">Belum ada tempat yang disimpan.</p>}
            </div>
        </div>
    );

    const renderLocationTab = () => (
        <div className="space-y-8">
            <Card className="p-6">
                <div className="flex justify-center mb-6 border border-gray-600 rounded-lg p-1 w-full max-w-sm mx-auto">
                    <button onClick={() => { setLocationMode('upload'); setLocationError(null); }} className={`w-1/2 py-2 rounded-md text-sm font-semibold transition-colors ${locationMode === 'upload' ? 'bg-indigo-600' : 'hover:bg-gray-700'}`}>Upload Lokasi</button>
                    <button onClick={() => { setLocationMode('generate'); setLocationError(null); }} className={`w-1/2 py-2 rounded-md text-sm font-semibold transition-colors ${locationMode === 'generate' ? 'bg-indigo-600' : 'hover:bg-gray-700'}`}>Generate AI</button>
                </div>
                {locationMode === 'upload' ? (
                    <div>
                        <h2 className="text-xl font-semibold text-indigo-400 mb-4 text-center">Tambah Lokasi dari File</h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">1. Upload Gambar</label>
                                    <label htmlFor="location-upload" className="flex flex-col items-center justify-center w-full h-48 border-2 border-gray-600 border-dashed rounded-lg cursor-pointer bg-gray-700/50 hover:bg-gray-700">
                                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                            {locationImage ? <img src={locationImage} alt="Preview" className="max-h-40 rounded-lg"/> : <p className="text-sm text-gray-400">Klik atau seret file</p>}
                                        </div>
                                        <input id="location-upload" type="file" className="hidden" accept="image/png, image/jpeg" onChange={handleLocationImageUpload} />
                                    </label>
                                </div>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label htmlFor="locationNameUpload" className="block mb-2 text-sm font-medium text-gray-300">2. Beri Nama Lokasi</label>
                                    <input type="text" id="locationNameUpload" className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={locationName} onChange={(e) => setLocationName(e.target.value)} placeholder="e.g., Kafe Senja"/>
                                </div>
                                <button onClick={handleSaveLocation} disabled={!locationImage || !locationName} className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 text-white font-bold py-3 px-4 rounded-lg">
                                    Simpan Lokasi
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                         <div className="space-y-4">
                            <h2 className="text-xl font-semibold text-indigo-400">Generate Lokasi Baru</h2>
                            <div>
                                <label htmlFor="locationPrompt" className="block mb-2 text-sm font-medium text-gray-300">Deskripsi Lokasi (Prompt)</label>
                                <textarea id="locationPrompt" rows={4} className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={locationGeneratePrompt} onChange={(e) => setLocationGeneratePrompt(e.target.value)} />
                            </div>
                            <button onClick={handleGenerateLocation} disabled={isLocationLoading} className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-900 text-white font-bold py-3 px-4 rounded-lg">
                                {isLocationLoading ? 'Membuat...' : 'Buat Gambar Lokasi'}
                            </button>
                        </div>
                        <div className="flex flex-col items-center justify-center bg-gray-700/50 rounded-lg p-4 min-h-[250px]">
                            {isLocationLoading && <Loader text="AI sedang bekerja..." onCancel={() => isLocationCancelledRef.current = true} />}
                            {generatedLocationImage && (
                                <div className="text-center space-y-4 w-full">
                                    <img src={`data:image/jpeg;base64,${generatedLocationImage}`} alt="Generated Location" className="rounded-lg max-w-xs mx-auto shadow-lg" />
                                    <div>
                                        <label htmlFor="locationName" className="block mb-2 text-sm font-medium text-gray-300">Nama Lokasi</label>
                                        <input type="text" id="locationName" className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white" value={locationName} onChange={(e) => setLocationName(e.target.value)} placeholder="e.g., Ruang Tamu Modern" />
                                    </div>
                                    <button onClick={handleSaveGeneratedLocation} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-4 rounded-lg">Simpan Lokasi</button>
                                </div>
                            )}
                            {!isLocationLoading && !generatedLocationImage && <p className="text-gray-400">Hasil akan muncul di sini.</p>}
                        </div>
                    </div>
                )}
                 {locationError && <p className="text-red-400 text-center mt-4 text-sm">{locationError}</p>}
            </Card>

            <div className="space-y-4">
                <h2 className="text-2xl font-semibold">Lokasi Tersimpan</h2>
                {locations.length > 0 ? <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">{locations.map((l) => (
                    (editingAsset && editingAsset.type === 'location' && editingAsset.id === l.id) ? (
                        <Card key={l.id} className="p-2 space-y-2 flex flex-col justify-between">
                             <input type="text" value={editedName} onChange={(e) => setEditedName(e.target.value)} className="w-full bg-gray-700 border border-gray-600 rounded p-1 text-xs" />
                            <div className="flex gap-2 mt-1">
                                <button onClick={handleSaveEdit} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-1 px-2 rounded text-xs">Simpan</button>
                                <button onClick={handleCancelEdit} className="w-full bg-gray-600 hover:bg-gray-500 text-white font-bold py-1 px-2 rounded text-xs">Batal</button>
                            </div>
                        </Card>
                    ) : (
                     <Card key={l.id} className="p-2 text-center group relative">
                        <div className="absolute top-2 right-2 z-10 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleDeleteLocation(l.id!)} className="bg-red-600/80 p-1 rounded-full text-white hover:bg-red-700" title="Hapus">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                            <button onClick={() => handleStartEdit(l, 'location')} className="bg-blue-600/80 p-1 rounded-full text-white hover:bg-blue-700" title="Edit">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.5L15.232 5.232z" /></svg>
                            </button>
                             <button onClick={() => setEditingAssetImage({ image: `data:image/jpeg;base64,${l.imageBase64}`, type: 'location', id: l.id! })} className="bg-purple-600/80 p-1 rounded-full text-white hover:bg-purple-700" title="Edit dengan AI">
                                <SparklesIcon className="h-3.5 w-3.5" />
                            </button>
                        </div>
                        <div className="relative aspect-square w-full overflow-hidden rounded-md bg-gray-900">
                            <img src={`data:image/jpeg;base64,${l.imageBase64}`} alt="" className="absolute inset-0 h-full w-full object-cover blur-md scale-110" aria-hidden="true" />
                            <img src={`data:image/jpeg;base64,${l.imageBase64}`} alt={l.name} className="relative h-full w-full object-contain" />
                        </div>
                        <p className="text-sm font-medium truncate mt-2">{l.name}</p>
                    </Card>
                    )
                ))}</div> : <p className="text-gray-400">Belum ada lokasi.</p>}
            </div>
        </div>
    );

    return (
        <div className="space-y-8">
            {isSaving && <LoadingOverlay text="Memvalidasi dan menyimpan aset..." />}
            <h1 className="text-4xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-500 to-pink-500">Buat Aset</h1>
            <div className="border-b border-gray-700 overflow-x-auto">
                <nav className="-mb-px flex space-x-4 md:space-x-8" aria-label="Tabs">
                    <button onClick={() => setActiveTab('avatar')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'avatar' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>Avatar</button>
                    <button onClick={() => setActiveTab('product')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'product' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>Produk</button>
                    <button onClick={() => setActiveTab('service')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'service' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>Jasa</button>
                    <button onClick={() => setActiveTab('place')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'place' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>Tempat</button>
                    <button onClick={() => setActiveTab('location')} className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'location' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'}`}>Lokasi</button>
                </nav>
            </div>
            {activeTab === 'avatar' && renderAvatarTab()}
            {activeTab === 'product' && renderProductTab()}
            {activeTab === 'service' && renderServiceTab()}
            {activeTab === 'place' && renderPlaceTab()}
            {activeTab === 'location' && renderLocationTab()}

            {croppingModelImage && (
                <ImageCropper
                    src={croppingModelImage}
                    onCrop={handleModelCropComplete}
                    onClose={() => setCroppingModelImage(null)}
                    aspectRatios={[
                        { label: '3:4', ratio: 3 / 4 },
                        { label: '9:16', ratio: 9 / 16 },
                    ]}
                    defaultAspectRatio={9 / 16}
                />
            )}
             {croppingProductImage && (
                <ImageCropper
                    src={croppingProductImage}
                    onCrop={handleProductCropComplete}
                    onClose={() => setCroppingProductImage(null)}
                />
            )}
             {croppingLocationImage && (
                <ImageCropper
                    src={croppingLocationImage}
                    onCrop={handleLocationCropComplete}
                    onClose={() => setCroppingLocationImage(null)}
                     aspectRatios={[
                        { label: '9:16', ratio: 9 / 16 },
                        { label: 'Bebas', ratio: null },
                    ]}
                    defaultAspectRatio={9 / 16}
                />
            )}
            {editingAssetImage && (
                <ImageEditor
                    src={editingAssetImage.image}
                    onSave={handleImageEditSave}
                    onClose={() => setEditingAssetImage(null)}
                />
            )}
        </div>
    );
};

export default AssetManager;
