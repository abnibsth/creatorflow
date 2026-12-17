package actions

import (
	"context"
	"slices"
	"sort"
	"strings"
	"uuid"

	"go.laravel.com/db"

	"app/models"
)

type IdeaRecommendation struct {
	Key               string               `json:"key"`
	Title             string               `json:"title"`
	Category          models.IdeaCategory  `json:"category"`
	CategoryLabel     string               `json:"category_label"`
	Hook              string               `json:"hook"`
	Description       string               `json:"description"`
	Platform          models.Platform      `json:"platform"`
	Format            models.ContentFormat `json:"format"`
	EstimatedDuration string               `json:"estimated_duration"`
	DurationBucket    string               `json:"duration_bucket"`
	Audience          string               `json:"audience"`
	Tags              []string             `json:"tags"`
	SourceType        string               `json:"source_type"`
}

type RecommendationCategoryOption struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

type IdeaRecommendationsResult struct {
	Source         string                         `json:"source"`
	SourceLabel    string                         `json:"source_label"`
	AIEnabled      bool                           `json:"ai_enabled"`
	Categories     []RecommendationCategoryOption `json:"categories"`
	Items          []IdeaRecommendation           `json:"items"`
	TotalAvailable int                            `json:"total_available"`
}

type IdeaRecommendationFilter struct {
	Category       string
	Platform       string
	Style          string
	DurationBucket string
	Topic          string
	Audience       string
	ExcludeKeys    []string
	Limit          int
}

var recommendationCategories = []RecommendationCategoryOption{
	{Value: string(models.CategoryEducation), Label: "Edukasi"},
	{Value: string(models.CategoryProductivity), Label: "Produktivitas"},
	{Value: string(models.CategoryStorytelling), Label: "Storytelling"},
	{Value: string(models.CategoryAnimation), Label: "Animasi"},
	{Value: string(models.CategoryTechnology), Label: "Teknologi"},
	{Value: string(models.CategoryBusiness), Label: "Bisnis"},
	{Value: string(models.CategoryCreativity), Label: "Kreativitas"},
	{Value: string(models.CategoryLifestyle), Label: "Gaya Hidup"},
}

// Curated evergreen Indonesian creator catalog — honest, verified evergreen
// concepts without fake AI or unverified trend claims.
var curatedEvergreenIdeas = []IdeaRecommendation{
	{
		Key:               "edu-hook-3-detik",
		Title:             "3 Kesalahan Pembuka Video yang Bikin Penonton Langsung Scroll",
		Category:          models.CategoryEducation,
		CategoryLabel:     "Edukasi",
		Hook:              "Kalau videomu sepi di 3 detik pertama, biasanya bukan karena topiknya jelek—tapi pembukanya terlalu lambat.",
		Description:       "Bandingkan kalimat pembuka basa-basi dengan pembuka langsung ke konflik atau hasil akhir, lalu beri template singkat yang bisa langsung dipakai.",
		Platform:          models.PlatformTikTok,
		Format:            models.FormatEducation,
		EstimatedDuration: "30–45 detik",
		DurationBucket:    "short",
		Audience:          "Kreator pemula",
		Tags:              []string{"edukasi", "hook", "retensi"},
		SourceType:        "curated",
	},
	{
		Key:               "edu-breakdown-mitos",
		Title:             "Mitos vs Fakta: Belajar 1 Jam Fokus vs 4 Jam Sambil Multitasking",
		Category:          models.CategoryEducation,
		CategoryLabel:     "Edukasi",
		Hook:              "Pernah merasa sudah belajar seharian tapi tidak ada yang menempel? Ini penyebabnya.",
		Description:       "Jelaskan efek context switching dengan contoh sederhana sehari-hari dan tutup dengan metode blok waktu 25 menit yang realistis.",
		Platform:          models.PlatformYouTubeShorts,
		Format:            models.FormatEducation,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Mahasiswa & pelajar",
		Tags:              []string{"edukasi", "belajar", "fokus"},
		SourceType:        "curated",
	},
	{
		Key:               "edu-mini-tutorial-1-menit",
		Title:             "Cara Merapikan Audio Rekaman HP Agar Terdengar Jernih Tanpa Mic Mahal",
		Category:          models.CategoryEducation,
		CategoryLabel:     "Edukasi",
		Hook:              "Rekam suara cuma pakai HP di kamar kos? Coba trik posisi dan peredam sederhana ini sebelum beli mic baru.",
		Description:       "Perlihatkan perbandingan sebelum dan sesudah penempatan jarak mic, arah ruangan, serta pengaturan noise reduction dasar.",
		Platform:          models.PlatformInstagramReels,
		Format:            models.FormatEducation,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Kreator pemula",
		Tags:              []string{"audio", "tutorial", "produksi"},
		SourceType:        "curated",
	},
	{
		Key:               "edu-deep-dive-youtube",
		Title:             "Panduan Lengkap Menulis Naskah Video Edukasi dari Riset hingga CTA",
		Category:          models.CategoryEducation,
		CategoryLabel:     "Edukasi",
		Hook:              "Naskah yang enak ditonton selalu punya satu benang merah sejak kalimat pertama sampai penutup.",
		Description:       "Urai struktur 4 bagian: hook konflik, penjelasan inti bertahap, contoh konkret, dan CTA yang relevan tanpa terasa memaksa.",
		Platform:          models.PlatformYouTube,
		Format:            models.FormatEducation,
		EstimatedDuration: "5–8 menit",
		DurationBucket:    "long",
		Audience:          "Kreator edukasi",
		Tags:              []string{"naskah", "edukasi", "youtube"},
		SourceType:        "curated",
	},
	{
		Key:               "prod-batching-mingguan",
		Title:             "Sistem Batching 2 Jam untuk Menyiapkan 5 Video Pendek Seminggu",
		Category:          models.CategoryProductivity,
		CategoryLabel:     "Produktivitas",
		Hook:              "Bikin konten tiap hari dari nol itu melelahkan. Pisahkan hari riset, hari naskah, dan hari rekaman.",
		Description:       "Tunjukkan alur kerja sederhana membagi produksi menjadi tiga sesi singkat agar konsisten tayang tanpa burnout.",
		Platform:          models.PlatformTikTok,
		Format:            models.FormatShortVideo,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Kreator sibuk & pekerja",
		Tags:              []string{"produktivitas", "batching", "konsistensi"},
		SourceType:        "curated",
	},
	{
		Key:               "prod-aturan-2-menit",
		Title:             "Kenapa Daftar Tugas Panjang Justru Bikin Kita Tidak Mulai Sama Sekali",
		Category:          models.CategoryProductivity,
		CategoryLabel:     "Produktivitas",
		Hook:              "Kalau to-do list kamu berisi 15 hal setiap pagi, kemungkinan besar sore nanti kamu cuma menyelesaikan dua.",
		Description:       "Bahas teknik memilih maksimal 3 prioritas harian dan memecah tugas berat menjadi langkah pertama berdurasi 2 menit.",
		Platform:          models.PlatformInstagramReels,
		Format:            models.FormatShortVideo,
		EstimatedDuration: "35–50 detik",
		DurationBucket:    "short",
		Audience:          "Pekerja & mahasiswa",
		Tags:              []string{"produktivitas", "prioritas", "manajemen-waktu"},
		SourceType:        "curated",
	},
	{
		Key:               "prod-audit-minggu-sore",
		Title:             "Rutinitas Evaluasi 15 Menit di Minggu Sore Biar Senin Tidak Panik",
		Category:          models.CategoryProductivity,
		CategoryLabel:     "Produktivitas",
		Hook:              "Senin yang tenang sebenarnya ditentukan dari 15 menit yang kamu sisihkan di hari Minggu.",
		Description:       "Bagikan 3 pertanyaan refleksi mingguan: apa yang selesai, apa yang tertunda, dan satu target utama minggu depan.",
		Platform:          models.PlatformYouTubeShorts,
		Format:            models.FormatEducation,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Pekerja & kreator solo",
		Tags:              []string{"rutinitas", "evaluasi", "produktivitas"},
		SourceType:        "curated",
	},
	{
		Key:               "prod-sistem-workspace-youtube",
		Title:             "Membangun Alur Kerja Konten Tanpa Pindah-Pindah 5 Aplikasi Berbeda",
		Category:          models.CategoryProductivity,
		CategoryLabel:     "Produktivitas",
		Hook:              "Ide di catatan HP, naskah di dokumen lain, jadwal di chat sendiri—begitu cara tercepat ide bagus menghilang.",
		Description:       "Walkthrough sistem kerja kreator end-to-end dari menangkap ide mentah, menulis naskah, menyiapkan aset, sampai mencatat jadwal tayang.",
		Platform:          models.PlatformYouTube,
		Format:            models.FormatEducation,
		EstimatedDuration: "4–7 menit",
		DurationBucket:    "long",
		Audience:          "Kreator independen",
		Tags:              []string{"workflow", "produktivitas", "sistem"},
		SourceType:        "curated",
	},
	{
		Key:               "story-pelajaran-gagal-pertama",
		Title:             "Cerita di Balik Video Pertama yang Cuma Ditonton 40 Orang",
		Category:          models.CategoryStorytelling,
		CategoryLabel:     "Storytelling",
		Hook:              "Video pertamaku butuh 6 jam edit, tapi sehari penuh cuma ditonton 40 orang—dan itu ternyata titik baliknya.",
		Description:       "Gunakan struktur cerita konflik → refleksi jujur → 2 perbaikan kecil yang mengubah cara membuat konten berikutnya.",
		Platform:          models.PlatformTikTok,
		Format:            models.FormatStorytelling,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Kreator pemula",
		Tags:              []string{"storytelling", "pengalaman", "proses"},
		SourceType:        "curated",
	},
	{
		Key:               "story-di-balik-layar",
		Title:             "Di Balik Layar: Berapa Lama Sebenarnya Bikin 1 Video 45 Detik?",
		Category:          models.CategoryStorytelling,
		CategoryLabel:     "Storytelling",
		Hook:              "Penonton melihatnya selesai dalam 45 detik, padahal di baliknya ada 5 tahap yang jarang kelihatan.",
		Description:       "Rekam potongan singkat proses ideasi, penulisan hook, rekaman suara, editing, dan finalisasi agar audiens makin terhubung dengan karyamu.",
		Platform:          models.PlatformInstagramReels,
		Format:            models.FormatStorytelling,
		EstimatedDuration: "40–55 detik",
		DurationBucket:    "short",
		Audience:          "Pengikut aktif & kreator",
		Tags:              []string{"behind-the-scenes", "storytelling", "proses"},
		SourceType:        "curated",
	},
	{
		Key:               "story-sebelum-sesudah",
		Title:             "Perubahan Kecil yang Baru Terasa Setelah Konsisten 30 Hari",
		Category:          models.CategoryStorytelling,
		CategoryLabel:     "Storytelling",
		Hook:              "Di hari ke-5 semuanya terasa percuma. Baru di hari ke-24 pola hasilnya mulai kelihatan.",
		Description:       "Ceritakan perjalanan kronologis minggu 1 hingga minggu 4 secara jujur tanpa melebih-lebihkan angka, fokus pada pelajaran nyata.",
		Platform:          models.PlatformYouTubeShorts,
		Format:            models.FormatStorytelling,
		EstimatedDuration: "1–2 menit",
		DurationBucket:    "medium",
		Audience:          "Umum & kreator",
		Tags:              []string{"konsistensi", "storytelling", "refleksi"},
		SourceType:        "curated",
	},
	{
		Key:               "story-case-study-youtube",
		Title:             "Bedah Cerita: Bagaimana Satu Konsep Sederhana Bisa Jadi Seri 5 Episode",
		Category:          models.CategoryStorytelling,
		CategoryLabel:     "Storytelling",
		Hook:              "Daripada pusing cari topik baru setiap hari, satu cerita kuat bisa dipecah jadi lima sudut pandang berbeda.",
		Description:       "Tunjukkan teknik memecah satu tema besar menjadi episode pembuka, konflik, praktik, kesalahan umum, dan rangkuman.",
		Platform:          models.PlatformYouTube,
		Format:            models.FormatStorytelling,
		EstimatedDuration: "5–8 menit",
		DurationBucket:    "long",
		Audience:          "Kreator storytelling",
		Tags:              []string{"seri-konten", "storytelling", "strategi"},
		SourceType:        "curated",
	},
	{
		Key:               "anim-stickman-prokrastinasi",
		Title:             "Animasi Stickman: Pertarungan Otak Logis vs Otak Penunda Jam 10 Malam",
		Category:          models.CategoryAnimation,
		CategoryLabel:     "Animasi",
		Hook:              "Niatnya cuma istirahat 5 menit, tau-tau sudah jam 11 malam dan tugas belum disentuh.",
		Description:       "Dialog cepat dua karakter stickman yang relatable dengan punchline jelas dan 1 tips praktis memutus kebiasaan menunda.",
		Platform:          models.PlatformTikTok,
		Format:            models.FormatStickman,
		EstimatedDuration: "35–50 detik",
		DurationBucket:    "short",
		Audience:          "Pelajar, mahasiswa & pekerja",
		Tags:              []string{"stickman", "animasi", "relatable"},
		SourceType:        "curated",
	},
	{
		Key:               "anim-stickman-ekspektasi",
		Title:             "Animasi Stickman: Ekspektasi Bikin Konten vs Realita Saat Rekaman",
		Category:          models.CategoryAnimation,
		CategoryLabel:     "Animasi",
		Hook:              "Di kepala naskahnya lancar sekali. Begitu tombol rekam dipencet, kalimat pertama langsung lupa.",
		Description:       "Sajikan 3 adegan kontras singkat (ekspektasi vs realita) dengan tempo cut cepat dan efek suara minimalis.",
		Platform:          models.PlatformYouTubeShorts,
		Format:            models.FormatStickman,
		EstimatedDuration: "30–45 detik",
		DurationBucket:    "short",
		Audience:          "Kreator & audiens muda",
		Tags:              []string{"stickman", "animasi", "komedi-ringan"},
		SourceType:        "curated",
	},
	{
		Key:               "anim-storyboard-cepat",
		Title:             "Cara Bikin Storyboard 6 Adegan untuk Animasi Pendek dalam 10 Menit",
		Category:          models.CategoryAnimation,
		CategoryLabel:     "Animasi",
		Hook:              "Jangan langsung menggambar detail sebelum urutan adegannya jelas—itu yang bikin animasi sering mandek di tengah.",
		Description:       "Perlihatkan sketsa kasar 6 kotak (hook, setup, konflik, twist, pelajaran, CTA) beserta estimasi detik tiap adegan.",
		Platform:          models.PlatformInstagramReels,
		Format:            models.FormatStickman,
		EstimatedDuration: "1–2 menit",
		DurationBucket:    "medium",
		Audience:          "Kreator animasi pemula",
		Tags:              []string{"storyboard", "animasi", "scene"},
		SourceType:        "curated",
	},
	{
		Key:               "anim-breakdown-youtube",
		Title:             "Proses Lengkap Membuat Animasi Stickman 60 Detik dari Naskah ke Export",
		Category:          models.CategoryAnimation,
		CategoryLabel:     "Animasi",
		Hook:              "Animasi yang enak ditonton tidak selalu butuh gambar rumit—yang penting timing dan ekspresi pose jelas.",
		Description:       "Jelaskan urutan kerja: tulis narasi dulu, rekam voiceover sebagai patokan durasi, gambar pose kunci, lalu tambah transisi sederhana.",
		Platform:          models.PlatformYouTube,
		Format:            models.FormatStickman,
		EstimatedDuration: "6–9 menit",
		DurationBucket:    "long",
		Audience:          "Kreator animasi",
		Tags:              []string{"stickman", "animasi", "tutorial"},
		SourceType:        "curated",
	},
	{
		Key:               "tech-shortcut-editing",
		Title:             "5 Kebiasaan Kecil di Timeline Editing yang Memangkas Waktu Edit 50%",
		Category:          models.CategoryTechnology,
		CategoryLabel:     "Teknologi",
		Hook:              "Kalau edit satu video pendek masih butuh 3 jam, coba cek apakah kamu masih mengulang 5 pekerjaan manual ini.",
		Description:       "Tunjukkan penamaan folder aset, preset subtitle, potong jeda napas lebih dulu, serta template intro/outro yang konsisten.",
		Platform:          models.PlatformTikTok,
		Format:            models.FormatEducation,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Editor & kreator video",
		Tags:              []string{"editing", "teknologi", "efisiensi"},
		SourceType:        "curated",
	},
	{
		Key:               "tech-backup-aset",
		Title:             "Cara Mengatur Folder Aset Video Biar Tidak Pernah Kehilangan File Mentah",
		Category:          models.CategoryTechnology,
		CategoryLabel:     "Teknologi",
		Hook:              "Pernah mau revisi video minggu lalu tapi file audio dan thumbnail-nya hilang entah ke mana?",
		Description:       "Bagikan struktur penamaan tanggal + judul proyek + subfolder naskah, audio, visual, dan final export yang rapi.",
		Platform:          models.PlatformInstagramReels,
		Format:            models.FormatEducation,
		EstimatedDuration: "40–55 detik",
		DurationBucket:    "short",
		Audience:          "Kreator & editor",
		Tags:              []string{"manajemen-file", "teknologi", "aset"},
		SourceType:        "curated",
	},
	{
		Key:               "tech-review-alat-minimalis",
		Title:             "Setup Rekaman Minimalis di Meja Kecil: Apa yang Benar-Benar Kepakai?",
		Category:          models.CategoryTechnology,
		CategoryLabel:     "Teknologi",
		Hook:              "Tidak perlu lampu studio penuh satu kamar—ini 3 perlengkapan yang sebenarnya paling berpengaruh ke kualitas video.",
		Description:       "Ulas secara objektif urutan prioritas upgrade: pencahayaan arah wajah, kejernihan audio, dan stabilisasi kamera HP.",
		Platform:          models.PlatformYouTube,
		Format:            models.FormatOther,
		EstimatedDuration: "4–6 menit",
		DurationBucket:    "long",
		Audience:          "Kreator rumahan",
		Tags:              []string{"setup", "gear", "teknologi"},
		SourceType:        "curated",
	},
	{
		Key:               "biz-konten-umkm",
		Title:             "3 Ide Video Produk UMKM yang Tidak Terasa Seperti Iklan Keras",
		Category:          models.CategoryBusiness,
		CategoryLabel:     "Bisnis",
		Hook:              "Penonton langsung skip kalau detik pertama langsung disuruh beli. Coba ganti ke 3 sudut pandang ini.",
		Description:       "Contohkan 3 format: proses pembuatan pesanan, menjawab pertanyaan paling sering dari pembeli, dan masalah yang diselesaikan produk.",
		Platform:          models.PlatformTikTok,
		Format:            models.FormatEducation,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Pemilik UMKM & pebisnis kecil",
		Tags:              []string{"bisnis", "umkm", "konten-produk"},
		SourceType:        "curated",
	},
	{
		Key:               "biz-personal-branding",
		Title:             "Cara Memilih 3 Pilar Konten Agar Akunmu Mudah Diingat Audiens",
		Category:          models.CategoryBusiness,
		CategoryLabel:     "Bisnis",
		Hook:              "Kalau akunmu membahas semua hal secara acak, orang bingung kenapa harus menekan tombol ikuti.",
		Description:       "Pandu audiens menentukan 1 pilar edukasi inti, 1 pilar proses/cerita pribadi, dan 1 pilar bukti karya atau studi kasus.",
		Platform:          models.PlatformInstagramReels,
		Format:            models.FormatEducation,
		EstimatedDuration: "1–2 menit",
		DurationBucket:    "medium",
		Audience:          "Solopreneur & kreator",
		Tags:              []string{"branding", "strategi", "bisnis"},
		SourceType:        "curated",
	},
	{
		Key:               "biz-validasi-jasa-youtube",
		Title:             "Mengubah Konten Edukasi Menjadi Portofolio Nyata untuk Klien Pertama",
		Category:          models.CategoryBusiness,
		CategoryLabel:     "Bisnis",
		Hook:              "Setiap video bedah kasus yang kamu publikasikan bisa bekerja sebagai portofolio terbuka 24 jam.",
		Description:       "Uraikan cara mendokumentasikan proses kerja secara jujur, menampilkan hasil terukur, dan menyusun CTA konsultasi yang rapi.",
		Platform:          models.PlatformYouTube,
		Format:            models.FormatEducation,
		EstimatedDuration: "5–8 menit",
		DurationBucket:    "long",
		Audience:          "Freelancer & agensi kecil",
		Tags:              []string{"bisnis", "portofolio", "freelance"},
		SourceType:        "curated",
	},
	{
		Key:               "crea-atasi-buntu-ide",
		Title:             "Teknik 1 Topik Jadi 4 Sudut Pandang Saat Kehabisan Ide Konten",
		Category:          models.CategoryCreativity,
		CategoryLabel:     "Kreativitas",
		Hook:              "Kehabisan ide biasanya bukan karena topiknya habis, tapi karena kamu baru melihatnya dari satu sisi.",
		Description:       "Peragakan cara mengubah 1 topik menjadi 4 konten: kesalahan pemula, langkah cepat, perbandingan, dan cerita pengalaman pribadi.",
		Platform:          models.PlatformTikTok,
		Format:            models.FormatShortVideo,
		EstimatedDuration: "40–55 detik",
		DurationBucket:    "short",
		Audience:          "Kreator konten",
		Tags:              []string{"kreativitas", "ideasi", "angle"},
		SourceType:        "curated",
	},
	{
		Key:               "crea-komentar-jadi-konten",
		Title:             "Cara Mengubah Satu Pertanyaan di Kolom Komentar Menjadi Seri Video",
		Category:          models.CategoryCreativity,
		CategoryLabel:     "Kreativitas",
		Hook:              "Bank ide terbaikmu sering kali sudah ditulis sendiri oleh penonton di kolom komentar.",
		Description:       "Tunjukkan kebiasaan mencatat pertanyaan berulang ke Kotak Ide lalu menjawabnya dengan struktur masalah → solusi → contoh nyata.",
		Platform:          models.PlatformYouTubeShorts,
		Format:            models.FormatShortVideo,
		EstimatedDuration: "35–50 detik",
		DurationBucket:    "short",
		Audience:          "Kreator aktif",
		Tags:              []string{"kreativitas", "komunitas", "ide"},
		SourceType:        "curated",
	},
	{
		Key:               "crea-visual-pacing",
		Title:             "Pola Ritme Visual Setiap 3–5 Detik Biar Video Pendek Tidak Terasa Monoton",
		Category:          models.CategoryCreativity,
		CategoryLabel:     "Kreativitas",
		Hook:              "Menonton satu frame diam selama 40 detik bikin mata cepat lelah. Ubah ritmenya dengan 3 teknik sederhana ini.",
		Description:       "Bahaskan variasi zoom halus, teks poin singkat, dan b-roll relevan tanpa membuat layar penuh efek berlebihan.",
		Platform:          models.PlatformInstagramReels,
		Format:            models.FormatEducation,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Kreator video pendek",
		Tags:              []string{"kreativitas", "visual", "editing"},
		SourceType:        "curated",
	},
	{
		Key:               "life-keseimbangan-kreator",
		Title:             "Cara Menjaga Ritme Bikin Konten Sambil Kerja Penuh Waktu",
		Category:          models.CategoryLifestyle,
		CategoryLabel:     "Gaya Hidup",
		Hook:              "Punya kerjaan 9 sampai 5 bukan berarti tidak bisa rutin berkarya—kuncinya target mingguan yang masuk akal.",
		Description:       "Bagikan jadwal realistis 3 konten per minggu dengan memanfaatkan waktu luang malam untuk menulis naskah dan akhir pekan untuk rekaman.",
		Platform:          models.PlatformTikTok,
		Format:            models.FormatStorytelling,
		EstimatedDuration: "45–60 detik",
		DurationBucket:    "short",
		Audience:          "Pekerja & kreator paruh waktu",
		Tags:              []string{"gaya-hidup", "konsistensi", "seimbang"},
		SourceType:        "curated",
	},
	{
		Key:               "life-meja-kerja-tenang",
		Title:             "3 Perubahan Kecil di Meja Kerja yang Bikin Lebih Cepat Masuk Mode Fokus",
		Category:          models.CategoryLifestyle,
		CategoryLabel:     "Gaya Hidup",
		Hook:              "Sebelum mulai kerja, kenapa kita sering berakhir scroll HP 20 menit? Coba lihat apa yang ada di depan matamu sekarang.",
		Description:       "Tunjukkan penataan meja bebas gangguan visual, tempat khusus HP saat fokus, dan pencahayaan hangat untuk sesi menulis naskah.",
		Platform:          models.PlatformInstagramReels,
		Format:            models.FormatShortVideo,
		EstimatedDuration: "35–45 detik",
		DurationBucket:    "short",
		Audience:          "Pekerja remote & kreator",
		Tags:              []string{"gaya-hidup", "fokus", "ruang-kerja"},
		SourceType:        "curated",
	},
	{
		Key:               "life-jeda-tanpa-rasa-bersalah",
		Title:             "Tanda Kamu Butuh Jeda Produksi (dan Cara Kembali Tanpa Mulai dari Nol)",
		Category:          models.CategoryLifestyle,
		CategoryLabel:     "Gaya Hidup",
		Hook:              "Konsisten bukan berarti memaksa tayang setiap hari sampai kehilangan minat pada karyamu sendiri.",
		Description:       "Bahas cara menyiapkan 2 konten cadangan di tahap Siap sehingga kreator bisa beristirahat terencana tanpa mengacaukan ritme.",
		Platform:          models.PlatformYouTubeShorts,
		Format:            models.FormatStorytelling,
		EstimatedDuration: "1–2 menit",
		DurationBucket:    "medium",
		Audience:          "Kreator independen",
		Tags:              []string{"gaya-hidup", "burnout", "kreator"},
		SourceType:        "curated",
	},
}

type savedIdeaFingerprint struct {
	Title     string            `json:"title"`
	Category  string            `json:"category"`
	Platform  string            `json:"platform"`
	SourceKey *string           `json:"source_key"`
	Tags      db.JSON[[]string] `json:"tags"`
}

func RecommendIdeas(
	ctx context.Context,
	workspaceID uuid.UUID,
	filter IdeaRecommendationFilter,
) (IdeaRecommendationsResult, error) {
	limit := filter.Limit
	if limit <= 0 {
		limit = 3
	}
	if limit > 9 {
		limit = 9
	}

	savedRows, err := db.Table("ideas").
		WhereEq("workspace_id", workspaceID).
		WhereNull("archived_at").
		Select("title", "category", "platform", "source_key", "tags").
		Get[savedIdeaFingerprint](ctx)
	if err != nil {
		return IdeaRecommendationsResult{}, err
	}

	savedKeys := make(map[string]struct{}, len(savedRows))
	savedTitles := make(map[string]struct{}, len(savedRows))
	categoryAffinity := make(map[string]int)
	platformAffinity := make(map[string]int)
	tagAffinity := make(map[string]int)

	for _, row := range savedRows {
		if row.SourceKey != nil && strings.TrimSpace(*row.SourceKey) != "" {
			savedKeys[strings.ToLower(strings.TrimSpace(*row.SourceKey))] = struct{}{}
		}
		normalizedTitle := normalizeIdeaTitle(row.Title)
		if normalizedTitle != "" {
			savedTitles[normalizedTitle] = struct{}{}
		}
		if row.Category != "" && row.Category != string(models.CategoryGeneral) {
			categoryAffinity[row.Category]++
		}
		if row.Platform != "" {
			platformAffinity[row.Platform]++
		}
		for _, tag := range row.Tags.V {
			tagAffinity[strings.ToLower(strings.TrimSpace(tag))]++
		}
	}

	excluded := make(map[string]struct{}, len(filter.ExcludeKeys))
	for _, key := range filter.ExcludeKeys {
		k := strings.ToLower(strings.TrimSpace(key))
		if k != "" {
			excluded[k] = struct{}{}
		}
	}

	categoryFilter := strings.ToLower(strings.TrimSpace(filter.Category))
	platformFilter := strings.ToLower(strings.TrimSpace(filter.Platform))
	styleFilter := strings.ToLower(strings.TrimSpace(filter.Style))
	durationFilter := strings.ToLower(strings.TrimSpace(filter.DurationBucket))
	topicTokens := tokenizeKeywords(filter.Topic)
	audienceTokens := tokenizeKeywords(filter.Audience)

	type scoredCandidate struct {
		item  IdeaRecommendation
		score int
		index int
	}

	var matched []scoredCandidate
	var fallback []scoredCandidate

	for idx, rec := range curatedEvergreenIdeas {
		recKeyLower := strings.ToLower(rec.Key)
		if _, alreadySaved := savedKeys[recKeyLower]; alreadySaved {
			continue
		}
		if _, alreadyTitle := savedTitles[normalizeIdeaTitle(rec.Title)]; alreadyTitle {
			continue
		}

		if categoryFilter != "" && categoryFilter != "all" && string(rec.Category) != categoryFilter {
			continue
		}
		if platformFilter != "" && platformFilter != "all" && string(rec.Platform) != platformFilter {
			continue
		}
		if styleFilter != "" && styleFilter != "all" && string(rec.Format) != styleFilter {
			continue
		}
		if durationFilter != "" && durationFilter != "all" && rec.DurationBucket != durationFilter {
			continue
		}

		score := 10
		if count := categoryAffinity[string(rec.Category)]; count > 0 {
			score += min(count*4, 12)
		}
		if count := platformAffinity[string(rec.Platform)]; count > 0 {
			score += min(count*2, 6)
		}
		for _, tag := range rec.Tags {
			if count := tagAffinity[tag]; count > 0 {
				score += min(count*3, 9)
			}
		}

		searchable := strings.ToLower(
			rec.Title + " " + rec.Hook + " " + rec.Description + " " + rec.CategoryLabel + " " + rec.Audience + " " + strings.Join(rec.Tags, " "),
		)
		if len(topicTokens) > 0 {
			tokenHits := 0
			for _, token := range topicTokens {
				if strings.Contains(searchable, token) {
					tokenHits++
				}
			}
			score += tokenHits * 15
		}

		if len(audienceTokens) > 0 {
			audLower := strings.ToLower(rec.Audience + " " + rec.Description)
			for _, token := range audienceTokens {
				if strings.Contains(audLower, token) {
					score += 10
				}
			}
		}

		candidate := scoredCandidate{item: rec, score: score, index: idx}
		if _, isExcluded := excluded[recKeyLower]; isExcluded {
			fallback = append(fallback, candidate)
		} else {
			matched = append(matched, candidate)
		}
	}

	sortCandidates := func(list []scoredCandidate) {
		sort.SliceStable(list, func(i, j int) bool {
			if list[i].score != list[j].score {
				return list[i].score > list[j].score
			}
			return list[i].index < list[j].index
		})
	}
	sortCandidates(matched)
	sortCandidates(fallback)

	totalAvailable := len(matched) + len(fallback)
	selected := make([]IdeaRecommendation, 0, limit)
	usedCategories := make(map[models.IdeaCategory]int)

	// Prefer category diversity when browsing without an explicit category filter.
	if categoryFilter == "" || categoryFilter == "all" {
		for _, cand := range matched {
			if len(selected) >= limit {
				break
			}
			if usedCategories[cand.item.Category] > 0 && len(matched) > limit {
				continue
			}
			selected = append(selected, cand.item)
			usedCategories[cand.item.Category]++
		}
	}

	for _, cand := range matched {
		if len(selected) >= limit {
			break
		}
		if containsRecommendationKey(selected, cand.item.Key) {
			continue
		}
		selected = append(selected, cand.item)
	}

	// If refresh excluded everything in the current filtered slice, cycle cleanly
	// back through fallback items so refresh never renders a dead blank box.
	if len(selected) < limit {
		for _, cand := range fallback {
			if len(selected) >= limit {
				break
			}
			if containsRecommendationKey(selected, cand.item.Key) {
				continue
			}
			selected = append(selected, cand.item)
		}
	}

	return IdeaRecommendationsResult{
		Source:         "curated_evergreen",
		SourceLabel:    "Rekomendasi terkurasi evergreen",
		AIEnabled:      false,
		Categories:     recommendationCategories,
		Items:          selected,
		TotalAvailable: totalAvailable,
	}, nil
}

func normalizeIdeaTitle(title string) string {
	return strings.ToLower(strings.Join(strings.Fields(strings.TrimSpace(title)), " "))
}

func tokenizeKeywords(raw string) []string {
	cleaned := strings.NewReplacer(",", " ", ";", " ", "/", " ", "#", " ").Replace(strings.ToLower(strings.TrimSpace(raw)))
	fields := strings.Fields(cleaned)
	out := make([]string, 0, len(fields))
	for _, field := range fields {
		if len(field) < 2 || slices.Contains(out, field) {
			continue
		}
		out = append(out, field)
		if len(out) >= 8 {
			break
		}
	}
	return out
}

func containsRecommendationKey(items []IdeaRecommendation, key string) bool {
	for _, item := range items {
		if item.Key == key {
			return true
		}
	}
	return false
}
