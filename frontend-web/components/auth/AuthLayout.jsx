'use client';

import Image from 'next/image';
import Link from 'next/link';

export const authLabelClass = 'mb-2 block text-sm font-semibold text-[var(--foreground)]';
export const authInputClass = 'w-full rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 py-3 text-sm text-[var(--foreground)] placeholder:text-gray-400 focus:border-[var(--auth-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--auth-accent)]/25 transition-colors duration-200';
export const authButtonClass = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--auth-accent)] px-4 py-3 text-sm font-bold text-[var(--auth-accent-contrast)] transition-all duration-200 hover:bg-[var(--auth-accent-hover)] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--auth-accent)] disabled:cursor-not-allowed disabled:opacity-60';
export const authIconButtonClass = 'absolute inset-y-1 right-1 inline-flex w-10 items-center justify-center rounded-lg text-[var(--auth-muted)] transition-colors hover:bg-black/5 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--auth-accent)] dark:hover:bg-white/5';
export const authLinkClass = 'font-semibold text-[var(--auth-accent)] hover:underline underline-offset-2';

const FEATURES = [
    { title: 'Bookmark materi', detail: 'Simpan Kanji, Kotoba, dan Bunpo.' },
    { title: 'Kanji JLPT', detail: 'Materi terstruktur N5 hingga N1.' },
    { title: 'Kosakata audio', detail: '1.000+ kosakata dengan audio.' },
    { title: 'Latihan interaktif', detail: 'Soal dan pelacak progres belajar.' },
    { title: 'Tata bahasa', detail: 'Bunpo dengan contoh kalimat.' },
];

export default function AuthLayout({ eyebrow, title, description, children }) {
    return (
        <div className="min-h-svh bg-[var(--auth-background)] p-3 sm:p-5 lg:p-6">
            <div className="mx-auto grid min-h-[calc(100svh-1.5rem)] max-w-7xl overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] shadow-[0_24px_80px_-40px_var(--auth-shadow)] sm:min-h-[calc(100svh-2.5rem)] lg:grid-cols-[0.92fr_1.08fr]">
                <aside className="relative hidden min-h-full grid-rows-[auto_1fr] gap-4 overflow-hidden bg-[var(--auth-illustration)] p-5 text-white lg:grid xl:p-6 2xl:p-8">
                    <div className="absolute -right-16 top-1/4 select-none font-japanese text-[18rem] leading-none text-white/[0.04]" aria-hidden="true">学</div>
                    <div className="absolute -left-10 bottom-20 select-none font-japanese text-[10rem] leading-none text-white/[0.03]" aria-hidden="true">語</div>

                    <div className="relative z-10 flex items-center gap-3">
                        <div className="rounded-xl bg-white/10 p-2 backdrop-blur-sm border border-white/15">
                            <Image src="/icon-192.png" alt="" width={40} height={40} priority className="h-9 w-9 rounded-lg" />
                        </div>
                        <div>
                            <span className="text-xl font-black tracking-tight">JBook</span>
                            <p className="text-[11px] text-white/50 font-medium">Belajar Bahasa Jepang</p>
                        </div>
                    </div>

                    <div className="relative z-10 flex flex-col justify-center">
                        <div className="mb-4 max-w-md">
                            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--auth-illustration-copy)]">Belajar lebih terarah</p>
                            <h2 className="mt-3 text-3xl font-black leading-tight xl:text-4xl">Semua materi belajarmu, dalam satu akun.</h2>
                            <p className="mt-3 max-w-sm text-sm leading-6 text-white/65">Simpan materi penting dan lanjutkan belajar kapan saja.</p>
                        </div>
                        <ul className="grid gap-2.5 xl:grid-cols-2">
                            {FEATURES.map(({ title: featureTitle, detail }) => (
                                <li key={featureTitle} className="flex min-h-0 items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.06] p-2.5">
                                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[var(--auth-illustration-copy)]" aria-hidden="true">
                                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                        </svg>
                                    </span>
                                    <span>
                                        <span className="block text-[13px] font-bold leading-5 text-white">{featureTitle}</span>
                                        <span className="mt-0.5 block text-[11px] leading-4 text-white/60">{detail}</span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>

                </aside>

                <section aria-labelledby="auth-title" className="flex min-w-0 flex-col justify-center px-5 py-3 sm:px-10 sm:py-5 lg:px-12 lg:py-3 xl:px-16 2xl:px-20 animate-in fade-in slide-in-from-bottom-3 duration-500">
                    <div className="mx-auto flex w-full max-w-lg flex-col justify-center">
                        <div>
                            <Link href="/" className="mb-7 inline-flex items-center gap-2.5 text-sm font-bold text-[var(--foreground)] lg:hidden">
                                <Image src="/icon-192.png" alt="" width={32} height={32} className="h-8 w-8 rounded-lg" />
                                JBook
                            </Link>

                            {eyebrow === 'ようこそ' ? (
                                <p className="font-japanese text-lg font-black tracking-[0.12em] text-[var(--auth-accent)]">{eyebrow}</p>
                            ) : (
                                <p className="text-xs font-bold uppercase tracking-widest text-[var(--auth-accent)]">{eyebrow}</p>
                            )}
                            <h1 id="auth-title" className="mt-2 text-3xl font-black leading-tight text-[var(--foreground)] sm:text-4xl">{title}</h1>
                            <p className="mt-3 text-sm leading-6 text-[var(--auth-muted)]">{description}</p>
                            <p className="mt-4 rounded-xl border border-[var(--border-color)] bg-[var(--auth-background)] px-4 py-3 text-sm leading-6 text-[var(--auth-muted)] lg:hidden">
                                Dengan akun JBook, simpan Kanji, Kotoba, dan Bunpo untuk dipelajari lagi kapan saja.
                            </p>
                        </div>

                        <div className="mt-7 sm:mt-8">{children}</div>

                        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] pt-5 text-xs font-semibold text-gray-400 sm:mt-9">
                            <Link href="/privacy-security" className="transition-colors hover:text-[var(--auth-accent)]">Privasi &amp; Keamanan</Link>
                            <Link href="/" className="transition-colors hover:text-[var(--auth-accent)]">Kembali ke beranda</Link>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
