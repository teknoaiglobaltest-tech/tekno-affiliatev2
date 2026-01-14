
import React from 'react';
import { Page } from '../types';
import { HomeIcon, ShirtIcon, ClockIcon, CubeTransparentIcon, PresentationChartBarIcon, BuildingOfficeIcon, BriefcaseIcon } from './icons/Icons';

interface BottomNavProps {
  currentPage: Page;
  setCurrentPage: (page: Page) => void;
}

const BottomNav: React.FC<BottomNavProps> = ({ currentPage, setCurrentPage }) => {
  const navItems = [
    { id: 'home', label: 'Beranda', icon: <HomeIcon /> },
    { id: 'asset', label: 'Aset', icon: <CubeTransparentIcon /> },
    { id: 'general-product', label: 'Umum', icon: <PresentationChartBarIcon />},
    { id: 'service', label: 'Jasa', icon: <BriefcaseIcon /> },
    { id: 'fashion', label: 'Fashion', icon: <ShirtIcon /> },
    { id: 'property', label: 'Tempat', icon: <BuildingOfficeIcon /> },
    { id: 'history', label: 'Riwayat', icon: <ClockIcon /> },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-gray-700 z-20">
      <ul className="flex justify-around items-center h-16">
        {navItems.map((item) => (
          <li key={item.id} className="flex-1">
            <button
              onClick={() => setCurrentPage(item.id as Page)}
              className={`w-full h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                currentPage === item.id ? 'text-indigo-400' : 'text-gray-400 hover:text-white'
              }`}
            >
              {React.cloneElement(item.icon, { className: 'w-6 h-6' })}
              <span className="text-xs font-medium">{item.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default BottomNav;
