'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useMemo } from 'react';

export const authLabelClass = 'mb-2 block text-sm font-semibold text-[var(--foreground)]';
export const authInputClass = 'w-full rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 py-3 text-sm text-[var(--foreground)] placeholder:text-gray-400 focus:border-[var(--auth-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--auth-accent)]/25 transition-colors duration-200';
export const authButtonClass = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--auth-accent)] px-4 py-3 text-sm font-bold text-[var(--auth-accent-contrast)] transition-all duration-200 hover:bg-[var(--auth-accent-hover)] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--auth-accent)] disabled:cursor-not-allowed disabled:opacity-60';
export const authIconButtonClass = 'absolute inset-y-1 right-1 inline-flex w-10 items-center justify-center rounded-lg text-[var(--auth-muted)] transition-colors hover:bg-black/5 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--auth-accent)] dark:hover:bg-white/5';
export const authLinkClass = 'font-semibold text-[var(--auth-accent)] hover:underline underline-offset-2';

const QUOTES = [
    { jp: '七転び八起き', romaji: 'Nana korobi ya oki', meaning: 'Jatuh tujuh kali, bangkit delapan kali.' },
    { jp: '継続は力なり', romaji: 'Keizoku wa chikara nari', meaning: 'Ketekunan adalah kekuatan.' },
    { jp: '習うより慣れろ', romaji: 'Narau yori narero', meaning: 'Terbiasa lebih baik dari belajar teori.' },
    { jp: '千里の道も一歩から', romaji: 'Senri no michi mo ippo kara', meaning: 'Perjalanan seribu mil dimulai dari satu langkah.' },
    { jp: '急がば回れ', romaji: 'Isogaba maware', meaning: 'Kalau terburu-buru, putar jalan yang aman.' },
];

const FEATURES = [
    '500+ Kanji terstruktur N5 hingga N1',
    '1.000+ Kosakata dengan audio pengucapan',
    'Latihan soal interaktif & pelacak progres',
    'Tata bahasa (文法) dengan contoh kalimat',
];

export default function AuthLayout({ eyebrow, title, description, children }) {
    const quote = useMemo(() => QUOTES[Math.floor(Math.random() * QUOTES.length)], []);

    return (
        <div className="min-h-svh bg-[var(--auth-background)] px-4 py-5 sm:px-8 sm:py-8">
            <div className="mx-auto grid min-h-[calc(100svh-2.5rem)] max-w-6xl overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] shadow-[0_24px_80px_-40px_var(--auth-shadow)] sm:min-h-[calc(100svh-4rem)] lg:grid-cols-[0.9fr_1.1fr]">

                {/* Left Illustration Panel */}
                <aside className="relative hidden flex-col justify-between overflow-hidden bg-[var(--auth-illustration)] p-10 text-white lg:flex xl:p-14">
                    {/* Decorative kanji background */}
                    <div className="absolute -right-16 top-1/4 select-none font-japanese text-[18rem] leading-none text-white/[0.04]" aria-hidden="true">学</div>
                    <div className="absolute -left-10 bottom-20 select-none font-japanese text-[10rem] leading-none text-white/[0.03]" aria-hidden="true">語</div>

                    {/* Logo */}
                    <div className="relative z-10 flex items-center gap-3">
                        <div className="rounded-xl bg-white/10 p-2 backdrop-blur-sm border border-white/15">
                            <Image src="/icon-192.png" alt="" width={40} height={40} priority className="h-9 w-9 rounded-lg" />
                        </div>
                        <div>
                            <span className="text-xl font-black tracking-tight">JBook</span>
                            <p className="text-[11px] text-white/50 font-medium">Belajar Bahasa Jepang</p>
                        </div>
                    </div>

                    {/* Peribahasa Quote (berganti random) */}
                    <div className="relative z-10 max-w-sm py-8">
                        <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[var(--auth-illustration-copy)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--auth-illustration-copy)]" />
                            ことわざ Peribahasa
                        </div>
                        <p className="font-japanese text-3xl font-bold leading-tight xl:text-4xl mb-2">{quote.jp}</p>
                        <p className="text-sm text-white/50 italic mb-3">{quote.romaji}</p>
                        <p className="text-base font-semibold text-white/80 leading-relaxed">{quote.meaning}</p>
                    </div>

                    {/* Feature List */}
                    <div className="relative z-10 border-t border-white/10 pt-6">
                        <p className="text-[11px] font-bold uppercase tracking-widest text-[var(--auth-illustration-copy)] mb-4">Tersedia di JBook</p>
                        <ul className="space-y-2.5">
                            {FEATURES.map((f) => (
                                <li key={f} className="flex items-center gap-2.5 text-sm text-white/80">
                                    <svg className="h-4 w-4 shrink-0 text-[var(--auth-illustration-copy)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                    </svg>
                                    {f}
                                </li>
                            ))}
                        </ul>
                        {/* Level bar */}
                        <div className="mt-5 flex items-center justify-between text-[11px] font-bold text-white/40 mb-2">
                            <span>JLPT</span><span>N5 → N1</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1" aria-hidden="true">
                            {['#a8b8f0', '#7a94e8', '#263b91', '#c69214', '#e43b35'].map((color) => (
                                <span key={color} className="h-1.5 rounded-full" style={{ backgroundColor: color }} />
                            ))}
                        </div>
                    </div>
                </aside>

                {/* Right Form Panel */}
                <section aria-labelledby="auth-title" className="flex min-w-0 flex-col justify-center px-5 py-8 sm:px-10 lg:px-14 xl:px-20 animate-in fade-in slide-in-from-bottom-3 duration-500">
                    <div className="mx-auto w-full max-w-md">
                        {/* Mobile logo */}
                        <Link href="/" className="mb-8 inline-flex items-center gap-2.5 text-sm font-bold text-[var(--foreground)] lg:hidden">
                            <Image src="/icon-192.png" alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
                            JBook
                        </Link>

                        <p className="text-xs font-bold uppercase tracking-widest text-[var(--auth-accent)]">{eyebrow}</p>
                        <h1 id="auth-title" className="mt-2 text-3xl font-black leading-tight text-[var(--foreground)] sm:text-4xl">{title}</h1>
                        <p className="mt-3 text-sm leading-6 text-[var(--auth-muted)]">{description}</p>

                        <div className="mt-8">{children}</div>

                        <div className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] pt-5 text-xs font-semibold text-gray-400">
                            <Link href="/privacy-security" className="transition-colors hover:text-[var(--auth-accent)]">Privasi &amp; Keamanan</Link>
                            <Link href="/" className="transition-colors hover:text-[var(--auth-accent)]">Kembali ke beranda</Link>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
