# Sinkronisasi Kosakata N5: File Sumber dan Database

## Status

Import dari `dataset_jbook/jlpt_n5_kosakata.json` telah selesai ke `backend/db.sqlite3`, hanya pada `content_vocab` dengan `jlpt_level=5`.

- Semua **669 baris** database N5 sekarang sama persis dengan file sumber pada kolom kata, bacaan, arti, dan `word_type`.
- Tidak ada baris duplikat persis (kata + bacaan + arti + tipe). Ada **668 pasangan kata+baca unik** karena `たいへん` tercantum dua kali dengan arti berbeda; kedua sense tetap dipertahankan.
- N4 tidak disentuh: jumlahnya tetap **1.414**.
- Arti tidak dibuat atau diterjemahkan ulang. Nilai database mengikuti `arti` dari file sumber.
- `Vocab.kanji_rel` N5 tetap 0; file sumber tidak menyediakan relasi Kanji.

## Rekonsiliasi data lama

| Tindakan | Jumlah |
|---|---:|
| Baris sumber | 669 |
| Baris lama yang dipadankan dan dipertahankan | 617 |
| Baris baru yang dibuat | 52 |
| Baris N5 lama di luar sumber yang dihapus | 4 |
| Baris lama yang kolomnya diperbarui | 236 |
| Arti lama yang diganti persis dengan arti sumber | 2 |
| Jumlah akhir N5 | 669 |

Sebanyak 12 baris lama yang sebelumnya tampak tidak cocok ternyata memiliki bagian kata/bacaan yang terpecah di antara kedua kolom. Baris tersebut dipadankan menggunakan gabungan kata dan bacaan lama, lalu diperbaiki mengikuti bentuk lengkap yang ada di sumber. ID baris yang cocok tetap dipertahankan. Sebelum menghapus baris N5 di luar sumber, import memeriksa relasi belajar dan relasi data; proses akan berhenti jika masih ada data terkait yang berisiko hilang.

Dua arti yang berbeda format tanda elipsis diperbarui mengikuti teks sumber:

| Kata | Arti lama | Arti dari sumber |
|---|---|---|
| あのー | um … | um ... |
| では | dengan itu… | dengan itu... |

Empat entri database lama yang tidak terdapat di sumber dan dihapus adalah `2.5次元`, `ヽ`, `ヾ`, dan bentuk perbandingan dengan tanda titik tengah yang berbeda dari entri sumber. Entri sumber untuk pola perbandingan tetap dimasukkan sesuai teks aslinya.

## Tipe kata

Nilai `word_type` mengikuti enum `WordType` aplikasi dan klasifikasi ulang berdasarkan bentuk/bacaan Jepang serta arti dalam file sumber:

| Tipe | Jumlah |
|---|---:|
| noun | 365 |
| godan | 77 |
| adverb | 28 |
| i_adj | 60 |
| ichidan | 30 |
| na_adj | 19 |
| counter | 31 |
| pronoun | 29 |
| suru | 5 |
| conjunction | 7 |
| interjection | 6 |
| particle | 1 |
| expression | 2 |
| other | 9 |

## Catatan arti dan sense

- `たいへん` tetap memiliki dua baris karena sumber memberi dua arti: `sangat` dan `situasi sulit`. Ini dua sense, bukan duplikat arti yang sama.
- Arti `止まる` (`untuk datang ke berhenti`) tampak janggal, tetapi sengaja dipertahankan persis dari sumber; tidak dikoreksi atau diganti dengan tebakan.
- Audit kesamaan ini memverifikasi kesetiaan pada file sumber, bukan kebenaran linguistik independen.
- Tidak ada relasi Kanji yang dibuat karena sumber tidak menyediakan datanya.

## Validasi dan penggunaan ulang

Import memvalidasi jumlah tepat 669, nomor sumber yang unik, enum tipe, batas panjang kolom, dan duplikat persis sebelum menulis. Setelah import, perbandingan seluruh baris database dengan sumber lulus; N5 berjumlah 669 dan N4 tetap 1.414. Mode `--dry-run` setelah import melaporkan 669 cocok, 0 dibuat, 0 diperbarui, dan 0 dihapus.

Jalankan dari `backend/`:

```bash
python manage.py import_jlpt_n5_source --dry-run
python manage.py import_jlpt_n5_source
```
