
import React from 'react';
import { Page } from '../types';
import Card from './Card';
import { PresentationChartBarIcon, CubeTransparentIcon, CurrencyDollarIcon, VideoCameraIcon, ExternalLinkIcon, SpeakerWaveIcon } from './icons/Icons';

interface HomeProps {
  setCurrentPage: (page: Page) => void;
}

const Home: React.FC<HomeProps> = ({ setCurrentPage }) => {
  const features = [
    { icon: <CubeTransparentIcon className="w-8 h-8 text-indigo-400" />, title: "1. Siapkan Aset", description: "Siapkan semua aset digital Anda: buat avatar AI, unggah foto produk, dan tambahkan lokasi latar." },
    { icon: <PresentationChartBarIcon className="w-8 h-8 text-indigo-400" />, title: "2. Buat Konten Iklan", description: "Gabungkan aset untuk membuat storyboard, gambar adegan, dan prompt video VEO yang siap pakai secara otomatis." },
    { icon: <VideoCameraIcon className="w-8 h-8 text-indigo-400" />, title: "3. Produksi Video", description: "Salin prompt VEO yang dihasilkan dan gunakan di platform video AI untuk membuat video final yang memukau." },
    { icon: <CurrencyDollarIcon className="w-8 h-8 text-indigo-400" />, title: "4. Posting & Cuan!", description: "Unggah video iklan Anda ke media sosial, jalankan kampanye, dan saksikan konversi penjualan Anda meningkat." }
  ];

  const tutorials = [
    { title: "Cara buat akun gemini pro gratis", url: "https://www.youtube.com/watch?v=Ww_Fszg_dI0" },
    { title: "Pengenalan Google Veo AI", url: "https://www.youtube.com/watch?v=s1fB1a-b3-I" }
  ];

  return (
    <div className="space-y-10">
      <div className="text-center">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-500 to-pink-500">
            Cara Mudah Bikin Video Affiliate AI
          </h1>
          <p className="mt-6 text-lg text-gray-300">
            Ubah foto produk Anda menjadi iklan video profesional dengan bantuan avatar AI. Cepat, mudah, dan tanpa perlu syuting.
          </p>
          <div className="mt-8">
            <button 
              onClick={() => setCurrentPage('general-product')} 
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 px-8 rounded-full text-lg transition-transform transform hover:scale-105"
            >
              Mulai Buat Iklan Sekarang
            </button>
          </div>
        </div>

        <div className="max-w-5xl mx-auto mt-16">
          <h2 className="text-3xl font-bold mb-8 flex items-center gap-2 justify-center"><VideoCameraIcon className="w-8 h-8 text-indigo-400"/> Video Tutorial</h2>
           <Card className="p-4 sm:p-6">
            <ul className="divide-y divide-gray-700">
              {tutorials.map((tutorial, index) => (
                <li key={index} className="flex flex-col sm:flex-row items-start sm:items-center justify-between py-4 gap-4">
                  <h3 className="font-semibold text-lg text-gray-200 text-left">{tutorial.title}</h3>
                  <a 
                    href={tutorial.url} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="btn-primary font-semibold py-2 px-5 rounded-lg text-sm inline-flex items-center gap-2 shrink-0"
                  >
                    <ExternalLinkIcon className="w-4 h-4" />
                    Tonton
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        
        <div className="max-w-md mx-auto mt-10">
             <a href="https://gemini.google.com/share/8851661b6e0f" target="_blank" rel="noopener noreferrer" className="w-full btn-primary font-bold py-3 px-4 rounded-lg flex items-center justify-center gap-2 hover:scale-105 transition-transform">
                <SpeakerWaveIcon className="w-6 h-6" />
                Buat Suara Natural (Gratis)
            </a>
        </div>

        <div className="max-w-5xl mx-auto mt-16">
          <h2 className="text-3xl font-bold mb-8">Alur Kerja Sederhana</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <Card key={index} className="p-6 text-left hover:border-indigo-500 transition-colors">
                <div className="mb-4">{feature.icon}</div>
                <h3 className="text-xl font-semibold mb-2">{feature.title}</h3>
                <p className="text-gray-400">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Home;