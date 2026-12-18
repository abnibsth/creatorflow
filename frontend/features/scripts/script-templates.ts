"use client";

import type {
  ContentFormat,
  Platform,
  ScriptSceneInput,
  ScriptStatus,
} from "@/lib/api/types";

export interface ScriptTemplateScene {
  title: string;
  duration_seconds: number;
  visual: string;
  narration: string;
  sfx_notes: string;
}

export interface ScriptTemplate {
  id: string;
  name: string;
  format: ContentFormat;
  recommendedPlatforms: Platform[];
  summary: string;
  estimatedLengthLabel: string;
  hook: string;
  body: string;
  cta: string;
  scenes: ScriptTemplateScene[];
}

export const SCRIPT_TEMPLATES: ReadonlyArray<ScriptTemplate> = [
  {
    id: "stickman_animation",
    name: "Animasi Stickman",
    format: "stickman_animation",
    recommendedPlatforms: ["tiktok", "youtube_shorts", "instagram_reels"],
    summary: "Struktur visual-cepat untuk cerita atau fakta singkat bergaya karakter stickman.",
    estimatedLengthLabel: "40–60 dtk",
    hook: "[Tulis pertanyaan atau situasi relatable dalam 1 kalimat singkat untuk 3 detik pertama]",
    body: "[Situasi awal — jelaskan masalah yang dialami karakter stickman]\n\n[Konflik / kesalahpahaman umum — tunjukkan kenapa cara biasa sering gagal]\n\n[Solusi atau fakta utama — jelaskan dalam 2–3 kalimat padat dan konkret]",
    cta: "[Ajakan singkat, misal: Simpan video ini atau tulis topik berikutnya di komentar]",
    scenes: [
      {
        title: "Hook Visual",
        duration_seconds: 5,
        visual: "Karakter stickman menampilkan ekspresi kaget/bingung menghadap layar + teks besar 3–5 kata.",
        narration: "[Kalimat pembuka pemicu rasa penasaran]",
        sfx_notes: "Pop singkat + whoosh masuk",
      },
      {
        title: "Masalah Utama",
        duration_seconds: 12,
        visual: "Stickman mencoba cara lama dan kewalahan; tampilkan ikon/diagram sederhana.",
        narration: "[Jelaskan kesalahan yang sering terjadi di kehidupan sehari-hari]",
        sfx_notes: "Efek suara kertas / ketikan ringan",
      },
      {
        title: "Inti Solusi",
        duration_seconds: 20,
        visual: "Transisi papan tulis bersih: stickman menunjuk 2–3 poin kunci secara bertahap.",
        narration: "[Sampaikan inti penjelasan atau langkah praktis dengan bahasa percakapan]",
        sfx_notes: "Ting lembut di tiap poin baru",
      },
      {
        title: "Penutup & CTA",
        duration_seconds: 8,
        visual: "Stickman tersenyum + ringkasan 1 kalimat di layar dan panah ke tombol simpan.",
        narration: "[Kesimpulan singkat + ajakan simpan/komentar]",
        sfx_notes: "Chime penutup halus",
      },
    ],
  },
  {
    id: "education",
    name: "Video Edukasi",
    format: "education",
    recommendedPlatforms: ["tiktok", "youtube_shorts", "instagram_reels"],
    summary: "Alur hook masalah → 3 poin inti → rangkuman agar materi mudah dicerna.",
    estimatedLengthLabel: "45–75 dtk",
    hook: "[Sebutkan mitos, angka nyata, atau pertanyaan spesifik yang ingin dijawab]",
    body: "Poin 1 — [Konsep pertama + contoh singkat sehari-hari]\n\nPoin 2 — [Alasan atau mekanisme di balik konsep tersebut]\n\nPoin 3 — [Langkah praktis yang bisa langsung dicoba penonton hari ini]",
    cta: "[Ajak penonton menyimpan video sebagai catatan atau membagikan ke teman]",
    scenes: [
      {
        title: "Hook & Konteks",
        duration_seconds: 6,
        visual: "Shot pembicara / slide judul kontras tinggi dengan kata kunci inti.",
        narration: "[Hook pembuka yang langsung menjanjikan nilai dari video]",
        sfx_notes: "Whoosh lembut",
      },
      {
        title: "Poin 1",
        duration_seconds: 15,
        visual: "Tampilkan label '1.' + visual contoh atau ilustrasi sederhana.",
        narration: "[Uraikan poin pertama dengan satu contoh konkret]",
        sfx_notes: "Pop saat teks poin muncul",
      },
      {
        title: "Poin 2",
        duration_seconds: 15,
        visual: "Tampilkan label '2.' + perbandingan sebelum/sesudah atau grafik ringkas.",
        narration: "[Uraikan poin kedua secara lugas]",
        sfx_notes: "Pop saat teks poin muncul",
      },
      {
        title: "Poin 3 & CTA",
        duration_seconds: 14,
        visual: "Tampilkan label '3.' lalu kartu rangkuman singkat di akhir.",
        narration: "[Langkah aksi utama + kalimat penutup & CTA]",
        sfx_notes: "Musik latar fade out rapi",
      },
    ],
  },
  {
    id: "storytelling",
    name: "Storytelling",
    format: "storytelling",
    recommendedPlatforms: ["tiktok", "instagram_reels", "youtube_shorts"],
    summary: "Narasi berirama: pembuka momen krusial, konflik, titik balik, dan pelajaran.",
    estimatedLengthLabel: "60–90 dtk",
    hook: "[Mulai langsung di tengah momen paling menarik — hindari perkenalan panjang]",
    body: "[Latar singkat — siapa, di mana, dan apa yang sedang dipertaruhkan]\n\n[Konflik meningkat — hambatan atau kesalahan yang terjadi]\n\n[Titik balik — keputusan atau temuan yang mengubah hasil]\n\n[Refleksi singkat yang relevan untuk penonton]",
    cta: "[Tanyakan pengalaman serupa penonton di kolom komentar]",
    scenes: [
      {
        title: "Momen Pembuka",
        duration_seconds: 8,
        visual: "Visual atmosfer atau adegan puncak singkat untuk memancing emosi.",
        narration: "[Kalimat pembuka langsung masuk ke inti kejadian]",
        sfx_notes: "Ambience halus sesuai suasana",
      },
      {
        title: "Bangun Konflik",
        duration_seconds: 20,
        visual: "Potongan adegan progresif yang menunjukkan tekanan atau kendala.",
        narration: "[Ceritakan tantangan utama dengan detail sensorik singkat]",
        sfx_notes: "Beat ritme pelan membangun tensi",
      },
      {
        title: "Titik Balik",
        duration_seconds: 22,
        visual: "Perubahan sudut pandang / pencahayaan lebih terang saat solusi ditemukan.",
        narration: "[Jelaskan keputusan kunci dan dampaknya]",
        sfx_notes: "Jeda 0.5 detik sebelum kalimat kunci",
      },
      {
        title: "Refleksi & CTA",
        duration_seconds: 12,
        visual: "Frame tenang dengan kutipan pelajaran utama di layar.",
        narration: "[Pelajaran inti + pertanyaan terbuka untuk komentar]",
        sfx_notes: "Musik penutup lembut",
      },
    ],
  },
  {
    id: "faceless",
    name: "Faceless Content",
    format: "short_video",
    recommendedPlatforms: ["tiktok", "youtube_shorts", "instagram_reels"],
    summary: "Berbasis voice-over padat, potongan B-roll cepat tiap 3–5 detik, dan teks layar.",
    estimatedLengthLabel: "35–55 dtk",
    hook: "[Pernyataan tegas atau fakta singkat yang kuat saat dibaca sekaligus didengar]",
    body: "[Klip B-roll 1 — pengantar topik dalam 2 kalimat pendek]\n\n[Klip B-roll 2 — bukti, contoh, atau rincian utama]\n\n[Klip B-roll 3 — kesimpulan cepat yang mudah diingat]",
    cta: "[Teks akhir singkat + ajakan follow/simpan untuk seri berikutnya]",
    scenes: [
      {
        title: "B-Roll Hook",
        duration_seconds: 5,
        visual: "Klip visual paling kontras dengan teks judul besar di tengah-atas.",
        narration: "[Kalimat pembuka bertempo cepat tanpa jeda kosong]",
        sfx_notes: "Riser pendek + hit ringan",
      },
      {
        title: "Montase Poin Inti",
        duration_seconds: 18,
        visual: "Ganti klip B-roll tiap 3–4 detik; subtitle dinamis maksimal 4 kata per baris.",
        narration: "[Narasi inti dengan kalimat pendek dan ritme konsisten]",
        sfx_notes: "Musik instrumental pelan (-18 dB)",
      },
      {
        title: "Bukti / Contoh",
        duration_seconds: 14,
        visual: "Cuplikan layar, dokumentasi, atau visual pembanding yang relevan.",
        narration: "[Contoh nyata yang memperkuat argumen]",
        sfx_notes: "Click / whoosh transisi halus",
      },
      {
        title: "End Card",
        duration_seconds: 6,
        visual: "Visual bersih dengan kalimat rangkuman & ajakan simpan.",
        narration: "[Kalimat penutup ringkas]",
        sfx_notes: "Fade out rapi",
      },
    ],
  },
  {
    id: "tutorial",
    name: "Tutorial",
    format: "education",
    recommendedPlatforms: ["youtube_shorts", "tiktok", "instagram_reels"],
    summary: "Tunjukkan hasil akhir di awal, lanjut langkah terurut, tutup dengan tips praktis.",
    estimatedLengthLabel: "45–75 dtk",
    hook: "[Tunjukkan hasil akhirnya dulu: 'Begini cara menyelesaikan X dalam 3 langkah']",
    body: "Langkah 1: [Aksi pertama yang paling menentukan]\n\nLangkah 2: [Aksi inti + pengaturan/detail penting yang sering terlewat]\n\nLangkah 3: [Finalisasi dan cara mengecek hasilnya]",
    cta: "[Ajak penonton simpan untuk dipraktikkan nanti atau tanyakan kendala di komentar]",
    scenes: [
      {
        title: "Preview Hasil Akhir",
        duration_seconds: 6,
        visual: "Tampilkan hasil jadi terlebih dahulu (before/after atau demo singkat).",
        narration: "[Sebutkan hasil akhir dan waktu/langkah yang dibutuhkan]",
        sfx_notes: "Pop pembuka",
      },
      {
        title: "Langkah 1",
        duration_seconds: 14,
        visual: "Rekaman layar / close-up area kerja dengan sorotan (zoom) pada langkah 1.",
        narration: "[Instruksi langkah pertama secara langsung dan spesifik]",
        sfx_notes: "Click UI lembut",
      },
      {
        title: "Langkah 2",
        duration_seconds: 16,
        visual: "Close-up langkah kedua + teks pengingat kesalahan umum yang harus dihindari.",
        narration: "[Instruksi langkah kedua + catatan penting]",
        sfx_notes: "Whoosh transisi",
      },
      {
        title: "Langkah 3 & Cek Hasil",
        duration_seconds: 14,
        visual: "Tunjukkan verifikasi hasil akhir + teks CTA simpan tutorial.",
        narration: "[Langkah akhir, hasil jadi, dan CTA]",
        sfx_notes: "Chime selesai",
      },
    ],
  },
  {
    id: "product_review",
    name: "Review Produk",
    format: "other",
    recommendedPlatforms: ["tiktok", "instagram_reels", "youtube_shorts"],
    summary: "Ulasan jujur dan objektif: kesan awal, demo pemakaian, plus-minus, dan rekomendasi.",
    estimatedLengthLabel: "45–75 dtk",
    hook: "[Kesan paling jujur setelah pemakaian nyata — langsung sebut siapa yang cocok/tidak]",
    body: "Yang paling terasa saat dipakai:\n- [Poin pengalaman nyata 1]\n- [Poin pengalaman nyata 2]\n\nKelebihan: [Sebutkan keunggulan konkret berdasarkan uji pakai]\nKekurangan: [Sebutkan keterbatasan secara transparan]\n\nKesimpulan: [Cocok untuk siapa dan alternatif bila tidak cocok]",
    cta: "[Tanyakan produk apa lagi yang ingin diuji secara jujur di komentar]",
    scenes: [
      {
        title: "Kesan Awal 3 Detik",
        duration_seconds: 6,
        visual: "Close-up produk sedang dipakai langsung (bukan sekadar kotak tertutup).",
        narration: "[Kalimat kesan utama setelah penggunaan nyata]",
        sfx_notes: "Suara asli produk (natural Foley)",
      },
      {
        title: "Demo Fitur Utama",
        duration_seconds: 20,
        visual: "Tunjukkan 2–3 detail penggunaan nyata dari dekat dengan teks fitur singkat.",
        narration: "[Jelaskan performa saat dipakai di skenario nyata]",
        sfx_notes: "Transisi ringan antar sudut kamera",
      },
      {
        title: "Plus & Minus",
        duration_seconds: 18,
        visual: "Layar terbagi atau daftar singkat 'Suka' vs 'Catatan'.",
        narration: "[Sampaikan kelebihan dan kekurangan secara berimbang]",
        sfx_notes: "Pop halus di tiap poin",
      },
      {
        title: "Kesimpulan & CTA",
        duration_seconds: 10,
        visual: "Shot produk + teks ringkas 'Cocok untuk...'.",
        narration: "[Rekomendasi jujur + ajakan diskusi di komentar]",
        sfx_notes: "Musik latar fade out",
      },
    ],
  },
];

export function templateToSceneInputs(
  template: ScriptTemplate,
): ScriptSceneInput[] {
  return template.scenes.map((scene) => ({
    title: scene.title,
    narration: scene.narration,
    visual: scene.visual,
    sfx_notes: scene.sfx_notes,
    duration_seconds: scene.duration_seconds,
    asset_id: null,
  }));
}

export const SCRIPT_STATUS_LABELS: Record<ScriptStatus, string> = {
  empty: "Belum ditulis",
  drafting: "Draf naskah",
  in_production: "Masuk produksi",
  ready: "Siap / Selesai",
};

export const SCRIPT_STATUS_STYLES: Record<ScriptStatus, string> = {
  empty: "border-border bg-canvas text-muted",
  drafting: "border-app-accent/25 bg-app-accent/10 text-app-accent",
  in_production: "border-warning/30 bg-warning/10 text-warning",
  ready: "border-success/25 bg-success/10 text-success",
};

export const READING_SPEED_PRESETS: ReadonlyArray<{
  wpm: number;
  label: string;
}> = [
  { wpm: 100, label: "100 kata/mnt (Santai)" },
  { wpm: 130, label: "130 kata/mnt (Normal)" },
  { wpm: 150, label: "150 kata/mnt (Cepat)" },
  { wpm: 170, label: "170 kata/mnt (Padat)" },
];

export function countWords(...parts: Array<string | null | undefined>): number {
  let total = 0;
  for (const part of parts) {
    if (!part) continue;
    const trimmed = part.trim();
    if (!trimmed) continue;
    total += trimmed.split(/\s+/).length;
  }
  return total;
}

export function estimateReadingSeconds(wordCount: number, wpm: number): number {
  if (wordCount <= 0 || wpm <= 0) {
    return 0;
  }
  return Math.max(1, Math.round((wordCount / wpm) * 60));
}

export function formatDurationCompact(seconds: number): string {
  if (seconds <= 0) {
    return "0 dtk";
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins === 0) {
    return `${rem} dtk`;
  }
  return rem === 0 ? `${mins} mnt` : `${mins} mnt ${rem} dtk`;
}

// Per-user persisted reading speed (WPM) via useSyncExternalStore
const WPM_CHANGE_EVENT = "creatorflow:script-wpm-change";

export function wpmStorageKey(userId: string): string {
  return `creatorflow:script-wpm:${userId || "anon"}`;
}

export function subscribeReadingWpm(
  key: string,
  callback: () => void,
): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(WPM_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(WPM_CHANGE_EVENT, callback);
  };
}

export function readReadingWpm(key: string): number {
  if (typeof window === "undefined") {
    return 130;
  }
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number.parseInt(raw, 10) : NaN;
    if (Number.isFinite(parsed) && parsed >= 80 && parsed <= 240) {
      return parsed;
    }
    return 130;
  } catch {
    return 130;
  }
}

export function writeReadingWpm(key: string, wpm: number): void {
  if (typeof window === "undefined") {
    return;
  }
  const clamped = Math.min(240, Math.max(80, Math.round(wpm)));
  try {
    window.localStorage.setItem(key, String(clamped));
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new Event(WPM_CHANGE_EVENT));
}

export function getServerReadingWpm(): number {
  return 130;
}

export interface ExportScriptInput {
  title: string;
  hook: string;
  body: string;
  cta: string;
  notes: string;
  referenceUrl: string;
  scenes: Array<{
    title: string;
    durationSeconds: number | null;
    visual: string;
    narration: string;
    sfxNotes: string;
  }>;
}

export function buildPlainTextScript(input: ExportScriptInput): string {
  const lines: string[] = [];
  lines.push(input.title.trim() || "Naskah Tanpa Judul");
  lines.push("=".repeat(Math.min(60, Math.max(12, lines[0].length))));
  lines.push("");

  if (input.hook.trim()) {
    lines.push("[HOOK]");
    lines.push(input.hook.trim());
    lines.push("");
  }
  if (input.body.trim()) {
    lines.push("[NARASI UTAMA]");
    lines.push(input.body.trim());
    lines.push("");
  }
  if (input.cta.trim()) {
    lines.push("[CALL TO ACTION]");
    lines.push(input.cta.trim());
    lines.push("");
  }

  if (input.scenes.length > 0) {
    lines.push("[STORYBOARD]");
    input.scenes.forEach((scene, idx) => {
      const heading = scene.title.trim()
        ? `Scene ${idx + 1}: ${scene.title.trim()}`
        : `Scene ${idx + 1}`;
      const dur =
        scene.durationSeconds !== null ? ` (${scene.durationSeconds} dtk)` : "";
      lines.push(`${heading}${dur}`);
      if (scene.visual.trim()) lines.push(`  Visual : ${scene.visual.trim()}`);
      if (scene.narration.trim()) lines.push(`  Narasi : ${scene.narration.trim()}`);
      if (scene.sfxNotes.trim()) lines.push(`  SFX    : ${scene.sfxNotes.trim()}`);
      lines.push("");
    });
  }

  if (input.notes.trim() || input.referenceUrl.trim()) {
    lines.push("[CATATAN & REFERENSI]");
    if (input.notes.trim()) lines.push(input.notes.trim());
    if (input.referenceUrl.trim()) lines.push(`Referensi: ${input.referenceUrl.trim()}`);
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function buildMarkdownScript(input: ExportScriptInput): string {
  const lines: string[] = [];
  lines.push(`# ${input.title.trim() || "Naskah Tanpa Judul"}`);
  lines.push("");

  if (input.hook.trim()) {
    lines.push("## Hook");
    lines.push(input.hook.trim());
    lines.push("");
  }
  if (input.body.trim()) {
    lines.push("## Narasi Utama");
    lines.push(input.body.trim());
    lines.push("");
  }
  if (input.cta.trim()) {
    lines.push("## Call to Action");
    lines.push(input.cta.trim());
    lines.push("");
  }

  if (input.scenes.length > 0) {
    lines.push("## Storyboard");
    lines.push("");
    input.scenes.forEach((scene, idx) => {
      const heading = scene.title.trim()
        ? `### Scene ${idx + 1} — ${scene.title.trim()}`
        : `### Scene ${idx + 1}`;
      const dur =
        scene.durationSeconds !== null ? ` (${scene.durationSeconds} detik)` : "";
      lines.push(`${heading}${dur}`);
      if (scene.visual.trim()) lines.push(`- **Visual:** ${scene.visual.trim()}`);
      if (scene.narration.trim()) lines.push(`- **Narasi:** ${scene.narration.trim()}`);
      if (scene.sfxNotes.trim()) lines.push(`- **SFX:** ${scene.sfxNotes.trim()}`);
      lines.push("");
    });
  }

  if (input.notes.trim() || input.referenceUrl.trim()) {
    lines.push("## Catatan & Referensi");
    if (input.notes.trim()) {
      lines.push(input.notes.trim());
      lines.push("");
    }
    if (input.referenceUrl.trim()) {
      lines.push(`- Tautan referensi: ${input.referenceUrl.trim()}`);
      lines.push("");
    }
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sanitizeExportFilename(title: string, ext: "txt" | "md"): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return `${slug || "naskah-creatorflow"}.${ext}`;
}
