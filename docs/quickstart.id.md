# Menjalankan GIPYU di komputer sendiri

[English](../README.md) · [Panduan API](api.md) · [Panduan pengujian](testing.md)

Untuk mencoba chat tanpa instalasi, buka [Model Lab](https://gipyu.app/lab?example=portrait) di browser yang mendukung WebGPU. Periksa ukuran unduhan model sebelum mengirim pertanyaan pertama.

Kalau ingin memakai file GGUF sendiri dari Python atau TypeScript, ikuti langkah berikut. Semua perintah dijalankan dari terminal di komputer yang sama.

## 1. Siapkan proyek

Pasang Git, Node.js 22.13 atau lebih baru, dan npm. Gunakan terminal dengan shell POSIX, misalnya di macOS atau Linux.

```sh
git clone https://github.com/gipyu/gipyu.git
cd gipyu
npm ci
```

Belum punya GPU yang cocok? [Coba ekspor gambar](#ekspor-gambar) dengan contoh bawaan.

## 2. Jalankan model

Pasang [llama.cpp](https://github.com/ggml-org/llama.cpp) dengan dukungan GPU dan soket Unix. Pastikan perintah `llama-server` tersedia di `PATH`. Pilih **satu** cara di bawah ini.

**Pakai model sendiri.** Ganti jalur di bawah dengan lokasi file GGUF untuk chat dari sumber tepercaya.

```sh
npm run models -- --model "/path/to/model.gguf" --port 4673
```

**Pakai model contoh.** Perintah pertama menggunakan curl untuk mengunduh Qwen2.5-Coder 1.5B Q4_K_M sekitar 1,12 GB dan memeriksa SHA-256 berkasnya.

```sh
npm run model:sample
npm run models -- --port 4673
```

Biarkan terminal ini terbuka. Kunjungi [Playground](http://127.0.0.1:4673/) dan kirim satu pertanyaan. Permintaan pertama memuat model ke GPU. Setelah lima menit tanpa aktivitas, GIPYU melepas model dari memori. Permintaan berikutnya akan memuatnya kembali.

## 3. Periksa GPU dan panggil API

Buka terminal kedua di folder `gipyu`. Periksa status setelah model menjawab.

```sh
curl --noproxy '*' http://127.0.0.1:4673/runtime
```

Nilai `layers` menunjukkan jumlah lapisan yang dijalankan di GPU. Bandingkan dengan `total`. Misalnya, `layers: 29` dan `total: 29` berarti GPU menjalankan seluruh 29 lapisan yang dilaporkan model itu. Kalau GIPYU gagal memverifikasi penggunaan GPU, cek dukungan GPU di `llama-server` dan kapasitas memori perangkat.

Pakai [Python 3](../examples/chat.py) untuk membaca jawaban lengkap atau [TypeScript](../examples/chat.ts) untuk menampilkan teks secara bertahap.

```sh
printf '%s\n' 'Apa itu GPU?' | python3 examples/chat.py --port 4673
printf '%s\n' 'Apa itu GPU?' | node --import tsx examples/chat.ts --port 4673
```

Buka [Local API](http://127.0.0.1:4673/#api) untuk mencoba JSON sendiri. Satu proses GIPYU menangani satu permintaan inferensi dalam satu waktu. Kalau menerima HTTP 429, tunggu permintaan yang sedang berjalan selesai.

**Privasi.** API lokal tidak meminta kata sandi. Proses lain di komputer yang sama bisa mengaksesnya. Pertahankan alamat `127.0.0.1` dan hindari membuka akses dari internet. Laporan pengujian memuat pertanyaan dan jawaban. Simpan berkas tersebut secara privat.

Tekan **Ctrl+C** di terminal pertama untuk menghentikan layanan.

## Ekspor gambar

Setelah `npm ci`, jalankan perintah ini dari folder proyek. Alat ini bekerja tanpa model atau layanan lokal.

```sh
npm run images -- --input web/public/examples/chip.webp --out .work/chip-kit
```

Buka `.work/chip-kit/picture.html` di browser. Untuk gambar contoh ini, `manifest.json` mencatat empat ukuran WebP dan empat ukuran JPEG. Setiap ekspor memerlukan folder tujuan baru. Baca [panduan gambar responsif](images.md) untuk memakai pengaturan yang sama pada satu folder foto.
