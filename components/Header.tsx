
import React from 'react';
import { MenuIcon, KlikSaktiIcon, CogIcon } from './icons/Icons';

interface HeaderProps {
  onMenuClick: () => void;
  onSettingsClick?: () => void;
}

const Header: React.FC<HeaderProps> = ({ onMenuClick, onSettingsClick }) => {
  return (
    <header className="md:hidden bg-gray-800/50 backdrop-blur-sm border-b border-gray-700 p-4 flex items-center justify-between sticky top-0 z-10">
      <div className="flex items-center gap-2">
        <button onClick={onMenuClick} className="p-2 rounded-md hover:bg-gray-700 text-gray-200">
          <MenuIcon className="w-6 h-6" />
        </button>
        {onSettingsClick && (
          <button onClick={onSettingsClick} className="p-2 rounded-md hover:bg-gray-700 text-gray-400 hover:text-white transition-colors">
              <CogIcon className="w-6 h-6" />
          </button>
        )}
        <div className="flex items-center gap-2 ml-2">
          <KlikSaktiIcon className="w-7 h-7" />
          <span className="text-xl font-bold tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-500 to-pink-500">KlikSakti</span>
        </div>
      </div>
    </header>
  );
};

export default Header;