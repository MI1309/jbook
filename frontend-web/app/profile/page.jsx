'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { Camera, LoaderCircle, Trophy } from 'lucide-react';
import AppMessage from '@/components/common/AppMessage';
import AvatarCropModal from '@/components/profile/AvatarCropModal';

const MAX_SOURCE_SIZE = 15 * 1024 * 1024;
const MAX_AVATAR_SIZE = 1024 * 1024;

export default function ProfilePage() {
    const { user, loading, updateProfile } = useAuth();
    const { theme, mounted } = useTheme();
    const router = useRouter();
    const fileInputRef = useRef(null);
    const [uploading, setUploading] = useState(false);
    const [cropFile, setCropFile] = useState(null);
    const [cropOpen, setCropOpen] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [savingName, setSavingName] = useState(false);
    const dark = mounted && theme === 'dark';

    useEffect(() => {
        if (!loading && !user) {
            router.replace('/');
        }
    }, [loading, user, router]);

    useEffect(() => {
        if (user) setDisplayName(user.display_name || user.username || '');
    }, [user]);

    const handleNameSubmit = async (event) => {
        event.preventDefault();
        const nextName = displayName.trim();
        setMessage('');
        setError('');

        if (!nextName) {
            setError('Nama tidak boleh kosong.');
            return;
        }
        if (nextName.length > 150) {
            setError('Nama maksimal 150 karakter.');
            return;
        }

        setSavingName(true);
        try {
            await updateProfile({ display_name: nextName });
            setDisplayName(nextName);
            setMessage('Nama profil berhasil diperbarui.');
        } catch (updateError) {
            setError(updateError.message || 'Gagal memperbarui nama profil.');
        } finally {
            setSavingName(false);
        }
    };

    const handleFileSelect = (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        setMessage('');
        setError('');
        if (!file) return;

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            setError('Pilih gambar JPG, PNG, atau WebP.');
            return;
        }
        if (file.size > MAX_SOURCE_SIZE) {
            setError('Ukuran gambar asli maksimal 15 MB.');
            return;
        }

        setCropFile(file);
        setCropOpen(true);
    };

    const handleCroppedUpload = async (croppedFile) => {
        setUploading(true);
        setError('');
        try {
            if (croppedFile.size > MAX_AVATAR_SIZE) {
                throw new Error('Hasil crop masih lebih dari 1 MB. Gunakan zoom atau gambar sumber yang lebih kecil.');
            }

            const formData = new FormData();
            formData.append('file', croppedFile);
            const response = await fetch('/api/profile/avatar', { method: 'POST', body: formData });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Gagal mengunggah foto profil.');

            await updateProfile({ profile_image: result.url });
            setCropOpen(false);
            setCropFile(null);
            setMessage('Foto profil berhasil diperbarui.');
        } catch (uploadError) {
            setError(uploadError.message || 'Gagal mengunggah foto profil.');
        } finally {
            setUploading(false);
        }
    };

    if (loading) {
        return <div className="flex min-h-[45vh] items-center justify-center"><LoaderCircle className="h-8 w-8 animate-spin text-blue-600" /></div>;
    }

    if (!user) {
        return null;
    }

    return (
        <main className={`mx-auto max-w-3xl px-4 py-10 sm:py-14 ${dark ? 'text-white' : 'text-gray-900'}`}>
            <h1 className="text-2xl font-black">Profil</h1>
            <p className={`mt-1 text-sm ${dark ? 'text-gray-400' : 'text-gray-600'}`}>Kelola nama dan foto profil akunmu.</p>

            <section className={`mt-8 flex flex-col items-center gap-6 border-y py-8 sm:flex-row sm:items-center ${dark ? 'border-white/10' : 'border-gray-200'}`}>
                <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-full border-4 border-blue-600/20 bg-blue-600/10">
                    {user.profile_image ? (
                        <Image src={user.profile_image} alt={`Foto profil ${user.display_name || user.username}`} fill sizes="112px" unoptimized className="object-cover" />
                    ) : (
                        <div className="flex h-full w-full items-center justify-center text-3xl font-black text-blue-600">{(user.display_name || user.username)?.[0]?.toUpperCase()}</div>
                    )}
                </div>
                <div className="min-w-0 flex-1 text-center sm:text-left">
                    <h2 className="text-xl font-bold">{user.display_name || user.username}</h2>
                    <p className={`mt-1 break-all text-sm ${dark ? 'text-gray-400' : 'text-gray-600'}`}>{user.email}</p>
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
                    >
                        {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                        {uploading ? 'Mengunggah...' : user.profile_image ? 'Ganti foto' : 'Unggah foto'}
                    </button>
                    <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileSelect} className="sr-only" />
                    <p className={`mt-2 text-xs ${dark ? 'text-gray-500' : 'text-gray-500'}`}>JPG, PNG, atau WebP. Foto diperkecil hingga 512 px dan dikompres maksimal 1 MB.</p>
                </div>
            </section>

            <form onSubmit={handleNameSubmit} className={`mt-6 border-b pb-6 ${dark ? 'border-white/10' : 'border-gray-200'}`}>
                <label htmlFor="profile-display-name" className="block text-sm font-semibold">
                    Nama profil
                </label>
                <p id="profile-display-name-help" className={`mt-1 text-sm ${dark ? 'text-gray-400' : 'text-gray-600'}`}>
                    Nama ini ditampilkan di dashboard. Nama pengguna untuk login tidak berubah.
                </p>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                    <input
                        id="profile-display-name"
                        name="display_name"
                        type="text"
                        autoComplete="name"
                        maxLength={150}
                        value={displayName}
                        onChange={(event) => setDisplayName(event.target.value)}
                        aria-describedby="profile-display-name-help"
                        required
                        className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-raised)] px-3 text-base text-[var(--text-primary)]"
                    />
                    <button
                        type="submit"
                        disabled={savingName}
                        className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {savingName ? 'Menyimpan...' : 'Simpan nama'}
                    </button>
                </div>
            </form>

            <section className={`mt-6 flex items-center gap-4 border-b py-5 ${dark ? 'border-white/10' : 'border-gray-200'}`}>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
                    <Trophy className="h-5 w-5" />
                </div>
                <div>
                    <p className={`text-xs font-bold uppercase tracking-wider ${dark ? 'text-gray-400' : 'text-gray-500'}`}>Poin TTS</p>
                    <p className="text-xl font-black text-amber-600 dark:text-amber-400">{user.tts_points ?? 0}</p>
                </div>
            </section>

            {message && <AppMessage variant="success" className="mt-4">{message}</AppMessage>}
            {error && <AppMessage variant="warning" className="mt-4">{error}</AppMessage>}

            <AvatarCropModal
                file={cropFile}
                open={cropOpen}
                onCancel={() => {
                    if (!uploading) {
                        setCropOpen(false);
                        setCropFile(null);
                    }
                }}
                onSave={handleCroppedUpload}
            />
        </main>
    );
}