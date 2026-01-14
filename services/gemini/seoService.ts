
import { generateJson } from "../textAi";
import { SeoContent } from "../../types";

export const generateSeoContent = async (promptContext: string): Promise<SeoContent> => {
  const systemInstruction = `Anda adalah ahli strategi Pemasaran Media Sosial untuk pasar Indonesia. Tugas Anda adalah membuat paket SEO lengkap dalam format JSON VALID.
Bahasa: BAHASA INDONESIA.
Fokus: Persuasif, urgensi, tonjolkan nilai unik.

HARUS merespons HANYA dengan objek JSON mentah mengikuti struktur TEPAT ini:
{
  "judul_clickbait": "Satu judul menarik untuk semua platform",
  "tiktok": { "deskripsi": "Deskripsi optimasi TikTok", "tagar": "#kumpulan #hashtag #tiktok" },
  "shopee": { "deskripsi": "Deskripsi optimasi Shopee", "tagar": "#kumpulan #hashtag #shopee" },
  "reels_youtube": { "deskripsi": "Deskripsi Reels/Shorts", "tagar": "#hashtag #reels" },
  "facebook_pro": { "deskripsi": "Deskripsi FB Pro", "tagar": "#hashtag #fbpro" },
  "whatsapp": { "deskripsi": "Pesan WA terstruktur dengan *bold* dan _italic_ dan emoji", "tagar": "CTA singkat atau Link saja (bukan hashtag)" }
}

Pastikan SEMUA key di atas ada dan isinya string yang relevan.`;

  return await generateJson<SeoContent>(systemInstruction, `Buat paket SEO untuk ide konten ini: "${promptContext}"`);
};
