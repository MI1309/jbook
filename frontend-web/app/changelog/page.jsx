"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { 
  ArrowLeft, 
  Sparkles, 
  Bug,
  Zap,
  Calendar,
  Tag,
} from "lucide-react";
import changelogData from "@/data/changelog.json";
import { API_URL } from "@/lib/api";
import MarkdownContent from "@/components/common/MarkdownContent";

const categoryMetadata = {
  feature: { label: "Fitur Baru", color: "emerald" },
  fix: { label: "Perbaikan Bug", color: "rose" },
  improvement: { label: "Peningkatan", color: "sky" },
};

function normalizeRelease(release) {
  const metadata = categoryMetadata[release.category] || categoryMetadata.feature;
  const releaseDate = release.release_date || "";
  const parsedDate = releaseDate ? new Date(`${releaseDate}T00:00:00`) : null;
  return {
    ...release,
    date: parsedDate && !Number.isNaN(parsedDate.getTime())
      ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(parsedDate)
      : release.date,
    release_date: releaseDate,
    categories: [{
      type: release.category,
      label: metadata.label,
      color: metadata.color,
      markdown: release.markdown,
      items: [],
    }],
  };
}

export default function ChangelogPage() {
  const [selectedFilter, setSelectedFilter] = useState("all");
  const [releases, setReleases] = useState(changelogData);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/content/changelog`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`Changelog request failed (${response.status})`);
        return response.json();
      })
      .then((publishedReleases) => {
        if (!Array.isArray(publishedReleases)) throw new Error("Invalid changelog response");
        if (cancelled) return;
        const dynamicReleases = publishedReleases.map(normalizeRelease);
        const dynamicVersions = new Set(dynamicReleases.map((release) => release.version));
        setReleases([...dynamicReleases, ...changelogData.filter((release) => !dynamicVersions.has(release.version))]);
        setLoadError(false);
      })
      .catch((error) => {
        console.error("[jbook] Could not load published changelog releases:", error);
        if (!cancelled) {
          setReleases(changelogData);
          setLoadError(true);
        }
      });

    return () => { cancelled = true; };
  }, []);

  const filterOptions = [
    { id: "all", label: "Semua Catatan", icon: Tag },
    { id: "feature", label: "Fitur Baru", icon: Sparkles, color: "text-emerald-500" },
    { id: "fix", label: "Perbaikan Bug", icon: Bug, color: "text-rose-500" },
    { id: "improvement", label: "Peningkatan", icon: Zap, color: "text-sky-500" },
  ];

  const getCategoryTheme = (color) => {
    switch (color) {
      case "emerald":
        return {
          bg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
          dot: "bg-emerald-500",
          icon: Sparkles
        };
      case "rose":
        return {
          bg: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
          dot: "bg-rose-500",
          icon: Bug
        };
      case "sky":
      default:
        return {
          bg: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
          dot: "bg-sky-500",
          icon: Zap
        };
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground py-12 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-4xl mx-auto">
        {loadError && (
          <p role="status" className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
            Rilis terbaru belum dapat dimuat. Arsip changelog ditampilkan sementara.
          </p>
        )}
        {/* Navigation & Header */}
        <div className="mb-10">
          <Link
            href="/"
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 group"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5 transition-transform group-hover:-translate-x-1" />
            Kembali ke Beranda
          </Link>
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-8">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 mb-3">
                <Sparkles className="w-3.5 h-3.5" />
                Catatan Rilis & Pembaruan
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
                Changelog JBook
              </h1>
              <p className="mt-2 text-base text-muted-foreground">
                Ikuti seluruh pembaruan fitur, perbaikan performa, dan stabilitas platform JBook.
              </p>
            </div>

            {/* Filter Buttons */}
            <div className="flex items-center gap-1.5 p-1 bg-muted/60 dark:bg-muted/40 rounded-xl border border-border overflow-x-auto max-w-full">
              {filterOptions.map((opt) => {
                const Icon = opt.icon;
                const isActive = selectedFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setSelectedFilter(opt.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-all ${
                      isActive
                        ? "bg-background text-foreground shadow-sm font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${opt.color || ""}`} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Timeline Container */}
        <div className="relative border-l-2 border-border/80 ml-3 sm:ml-6 pl-6 sm:pl-8 space-y-12">
          {releases.map((release, relIdx) => {
            // Filter categories based on selection
            const visibleCategories = release.categories.filter((cat) => {
              if (selectedFilter === "all") return true;
              return cat.type === selectedFilter;
            });

            if (visibleCategories.length === 0) return null;

            return (
              <div key={release.version} className="relative group">
                {/* Timeline Node Point */}
                <div
                  className={`absolute -left-[31px] sm:-left-[39px] top-1.5 w-4 h-4 rounded-full border-4 border-background transition-all ${
                    relIdx === 0
                      ? "bg-primary ring-4 ring-primary/20"
                      : "bg-muted-foreground/60 group-hover:bg-primary"
                  }`}
                />

                {/* Release Header */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-4">
                  <span className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                    {release.version}
                  </span>

                  {release.badge && (
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-medium border ${
                        relIdx === 0
                          ? "bg-primary/10 text-primary border-primary/20 font-semibold"
                          : "bg-muted text-muted-foreground border-border"
                      }`}
                    >
                      {release.badge}
                    </span>
                  )}

                  <div className="flex items-center text-xs text-muted-foreground gap-1 ml-auto">
                    <Calendar className="w-3.5 h-3.5" />
                    <time dateTime={release.release_date || undefined}>{release.date}</time>
                  </div>
                </div>

                {/* Main Content Card */}
                <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm hover:shadow-md transition-shadow">
                  <h2 className="text-lg font-bold text-card-foreground mb-1">
                    {release.title}
                  </h2>
                  <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
                    {release.description}
                  </p>

                  {/* Categories Breakdown */}
                  <div className="space-y-6">
                    {visibleCategories.map((category, catIdx) => {
                      const theme = getCategoryTheme(category.color);
                      const CategoryIcon = theme.icon;

                      return (
                        <div key={catIdx} className="space-y-2.5">
                          <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${theme.bg}`}>
                            <CategoryIcon className="w-3.5 h-3.5" />
                            <span>{category.label}</span>
                          </div>

                          {category.markdown ? (
                            <MarkdownContent source={category.markdown} />
                          ) : <ul className="space-y-2 pl-1">
                            {category.items.map((item, itemIdx) => {
                              const isObj = typeof item === "object" && item !== null;
                              const text = isObj ? item.text : item;
                              const href = isObj ? item.href : null;
                              const linkLabel = isObj ? (item.linkLabel || "Lihat Fitur →") : null;

                              return (
                                <li
                                  key={itemIdx}
                                  className="flex items-start gap-2.5 text-sm text-foreground/90 leading-relaxed"
                                >
                                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-muted-foreground/50 shrink-0" />
                                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span>{text}</span>
                                    {href && (
                                      <Link
                                        href={href}
                                        className="inline-flex items-center text-xs font-semibold text-primary hover:underline"
                                      >
                                        {linkLabel}
                                      </Link>
                                    )}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Note */}
        <div className="mt-16 text-center border-t border-border pt-8 text-sm text-muted-foreground">
          Punya masukan atau menemukan kendala?{" "}
          <Link
            href="/komunitas"
            className="text-primary font-medium hover:underline"
          >
            Sampaikan di Komunitas JBook
          </Link>
          .
        </div>
      </div>
    </div>
  );
}
