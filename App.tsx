
import React, { useState, useEffect, createContext, useContext, ReactNode, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Home from './components/Home';
import AssetManager from './components/AssetManager';
import History from './components/History';
import FashionManager from './components/FashionManager';
// FIX: Changed to a named import to resolve a potential circular dependency error.
import { GeneralProductManager } from './components/GeneralProductManager';
import PropertyManager from './components/PropertyManager';
import ServiceManager from './components/ServiceManager';
import UgcXManager from './components/UgcXManager';
import Header from './components/Header';
import BottomNav from './components/BottomNav';
import SettingsModal from './components/SettingsModal';
import { Page } from './types';
import { KlikSaktiIcon } from './components/icons/Icons';

// --- Start of Auth Logic ---
export interface AuthContextType {
  token: string | null;
  setToken: (token: string) => void;
  clearToken: () => void;
  refreshToken: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [token, setTokenState] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    const storedToken = localStorage.getItem('authToken');
    if (storedToken) {
      setTokenState(storedToken);
    }
    setIsInitialized(true);
  }, []);

  const setToken = (newToken: string) => {
    const trimmedToken = newToken.trim();
    localStorage.setItem('authToken', trimmedToken);
    setTokenState(trimmedToken);
  };

  const clearToken = () => {
    localStorage.removeItem('authToken');
    setTokenState(null);
  };

  const refreshToken = async () => {
    const maxRetries = 3;
    const delay = 2000;
    // The key is public as per current app requirement for shared access
    const tokenUrl = "https://firestore.googleapis.com/v1/projects/tekno-335f8/databases/(default)/documents/artifacts/default-app-id/public/data/public_tokens?orderBy=createdAt%20desc&pageSize=1&key=AIzaSyCirtabCZOy3XMnNLUc-iKIYGegZJbPqhw";
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await fetch(tokenUrl);
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Failed to fetch new token: ${response.status} ${errorText}`);
        }
        const data = await response.json();
        
        // Robust check for various Firestore response formats
        let newToken = null;
        if (data.documents && data.documents.length > 0) {
           newToken = data.documents[0].fields?.token?.stringValue;
        } else if (data.fields?.token?.stringValue) {
           newToken = data.fields.token.stringValue;
        }
        
        if (!newToken || !newToken.trim()) {
            console.error("Firestore Response Data:", data);
            throw new Error('Fetched token is empty or not found in Firestore response structure.');
        }
        
        setToken(newToken.trim());
        return; // Success
      } catch (e) {
          console.error(`Refresh token attempt ${attempt} failed:`, e);
          if (attempt === maxRetries) {
              throw e; // Re-throw the last error
          }
          await new Promise(res => setTimeout(res, delay));
      }
    }
  };

  const value = { token, setToken, clearToken, refreshToken };

  if (!isInitialized) {
    return (
        <div className="min-h-screen flex items-center justify-center text-white text-center p-4">
            <div className="loader-container">
                <div className="ring"></div>
                <div className="ring"></div>
                <div className="ring"></div>
            </div>
        </div>
    );
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
// --- End of Auth Logic ---


const AppContent: React.FC = () => {
  const [isEmbedded, setIsEmbedded] = useState(false);
  const [isCheckingEmbed, setIsCheckingEmbed] = useState(true);

  const [currentPage, setCurrentPage] = useState<Page>('home');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  
  const { token, setToken, refreshToken } = useAuth();
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [inputToken, setInputToken] = useState('');

  // Auth Error Handling State
  const authRetryCountRef = useRef(0);
  const [showContactAdmin, setShowContactAdmin] = useState(false);

  useEffect(() => {
    const checkToken = async () => {
        const storedToken = localStorage.getItem('authToken');
        if (!storedToken) {
            try {
                await refreshToken();
            } catch (err) {
                console.error("Initial token refresh failed", err);
                setShowTokenModal(true);
            }
        }
    };
    checkToken();
  }, [refreshToken]);

  useEffect(() => {
    const handleAuthError = async () => {
      console.warn(`Authentication error detected. Retry count: ${authRetryCountRef.current}`);
      
      if (authRetryCountRef.current < 5) {
          authRetryCountRef.current += 1;
          console.log(`Attempting auto-refresh token (${authRetryCountRef.current}/5)...`);
          try {
              await refreshToken();
              console.log("Token auto-refreshed successfully.");
          } catch (e) {
              console.error("Auto-refresh failed:", e);
          }
      } else {
          console.error("Max auth retries reached. Showing Admin Contact modal.");
          setShowTokenModal(false);
          setShowContactAdmin(true);
      }
    };
    window.addEventListener('auth-error', handleAuthError);
    return () => window.removeEventListener('auth-error', handleAuthError);
  }, [refreshToken]);

  const handleCloseContactAdmin = () => {
      setShowContactAdmin(false);
      authRetryCountRef.current = 0;
  };

  const handleTokenSubmit = async () => {
    if (inputToken.trim()) {
      setToken(inputToken.trim());
      setShowTokenModal(false);
      setInputToken('');
      authRetryCountRef.current = 0; // Reset on manual entry
    }
  };


  useEffect(() => {
    try {
        const embedded = window.self !== window.top;
        setIsEmbedded(embedded);
    } catch (e) {
        setIsEmbedded(true);
    }
    setIsCheckingEmbed(false);
  }, []);


  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      document.documentElement.style.setProperty('--global-mouse-x', `${e.clientX}px`);
      document.documentElement.style.setProperty('--global-mouse-y', `${e.clientY}px`);
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
    };
  }, []);

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return <Home setCurrentPage={setCurrentPage} />;
      case 'general-product':
        return <GeneralProductManager setCurrentPage={setCurrentPage} />;
      case 'ugc-x':
        return <UgcXManager setCurrentPage={setCurrentPage} />;
      case 'property':
        return <PropertyManager setCurrentPage={setCurrentPage} />;
      case 'service':
        return <ServiceManager setCurrentPage={setCurrentPage} />;
      case 'asset':
        return <AssetManager />;
      case 'fashion':
        return <FashionManager />;
      case 'history':
        return <History setCurrentPage={setCurrentPage} />;
      default:
        return <Home setCurrentPage={setCurrentPage} />;
    }
  };

  if (isCheckingEmbed) {
    return null;
  }

  if (!isEmbedded) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white text-center p-4">
        <div className="fashion-card card-glow p-8 md:p-12 max-w-md w-full">
          <KlikSaktiIcon className="w-16 h-16 mx-auto mb-6" />
          <h1 className="text-3xl font-bold text-red-500 mb-4">Akses Ditolak</h1>
          <p className="text-gray-300 text-lg">
            Aplikasi ini hanya bisa dibuka jika anda berlangganan resmi.
          </p>
          <p className="text-gray-400 mt-2 text-sm">
            Silahkan daftar dan beli aksesnya di <a href="https://gudangbot.com" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">gudangbot.com</a>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="text-white min-h-screen flex"
    >
      {showTokenModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[1000]">
            <div className="fashion-card p-6 max-w-md w-full text-center">
                <h2 className="text-2xl font-bold text-red-500 mb-4">Token Diperlukan</h2>
                <p className="text-gray-300 mb-4">Token otorisasi tidak valid atau tidak ditemukan. Silakan masukkan token yang valid atau coba segarkan.</p>
                <input 
                    type="password" 
                    value={inputToken}
                    onChange={e => setInputToken(e.target.value)}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 text-white mb-4"
                    placeholder="Masukkan Bearer Token"
                />
                <div className="flex flex-col sm:flex-row gap-4">
                  <button onClick={refreshToken} className="w-full bg-gray-600 hover:bg-gray-500 text-white font-bold py-2 px-6 rounded-lg">Segarkan Otomatis</button>
                  <button onClick={handleTokenSubmit} className="w-full btn-primary font-bold py-2 px-8 rounded-lg">Simpan Token</button>
                </div>
            </div>
        </div>
    )}

    {showContactAdmin && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[1000]">
            <div className="fashion-card p-6 max-w-md w-full text-center relative border border-red-500/30">
                <button 
                    onClick={handleCloseContactAdmin}
                    className="absolute top-3 right-3 text-gray-400 hover:text-red-500 transition-colors bg-gray-800/50 rounded-full p-1"
                >
                    <KlikSaktiIcon className="h-6 w-6" />
                </button>
                
                <div className="flex justify-center mb-4 mt-2">
                    <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center ring-1 ring-red-500/50">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                </div>

                <h2 className="text-2xl font-bold text-red-500 mb-2">Gagal Otorisasi</h2>
                <p className="text-gray-300 mb-6 text-sm leading-relaxed">
                    Sistem telah mencoba menyegarkan token sebanyak 5 kali namun tetap gagal. Kemungkinan token langganan Anda telah kedaluwarsa atau tidak valid.
                </p>
                
                <a 
                    href="https://gudangbot.com" 
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full bg-gradient-to-r from-green-600 to-green-700 hover:from-green-500 hover:to-green-600 text-white font-bold py-3 px-6 rounded-lg transition-all shadow-lg"
                >
                    Hubungi Admin
                </a>
            </div>
        </div>
    )}

      <Sidebar 
        currentPage={currentPage} 
        setCurrentPage={setCurrentPage}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onSettingsClick={() => setIsSettingsOpen(true)}
      />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      <div className="flex flex-col flex-1 md:ml-64">
        <Header 
          onMenuClick={() => setIsSidebarOpen(true)} 
          onSettingsClick={() => setIsSettingsOpen(true)}
        />
        <main key={currentPage} className="flex-1 p-4 sm:p-6 lg:p-10 overflow-y-auto pb-24 md:pb-10 page-fade-in">
          {renderPage()}
        </main>
        <BottomNav 
          currentPage={currentPage} 
          setCurrentPage={setCurrentPage}
        />
      </div>
    </div>
  );
};

const App: React.FC = () => {
    return (
        <AppContent />
    )
}

export default App;
