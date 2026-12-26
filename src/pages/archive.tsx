import HitCounter from "@/components/HitCounter";
import ShortcutHint from "@/components/ShortcutHint";
import Footer from "@/components/Footer";
import File from "@/components/File";
import React, { useEffect, useState, useRef, startTransition } from "react";
import dynamic from "next/dynamic";
import type { TerminalConfig } from "@/lib/fileConfigs";
import Link from '@/components/Link';
import Head from 'next/head';
import { fileManifest } from '@/lib/fileManifest';
import { calculateAge } from '@/utils/age';
import { useArchiveAppearance, type BgStyle } from "@/components/versions/useArchiveAppearance";

const bgStyleConfig: Record<BgStyle, { image: string; size?: string }> = {
  grid: {
    image: 'linear-gradient(rgba(var(--accent-color-rgb),0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(var(--accent-color-rgb),0.06) 1px, transparent 1px)',
    size: '40px 40px'
  },
  dots: {
    image: 'radial-gradient(circle at 1px 1px, rgba(var(--accent-color-rgb),0.16) 1px, transparent 0)',
    size: '26px 26px'
  },
  none: { image: 'none' },
  stripes: {
    image: 'repeating-linear-gradient(-45deg, transparent, transparent 12px, rgba(var(--accent-color-rgb),0.07) 12px, rgba(var(--accent-color-rgb),0.07) 13px)'
  },
  crosshatch: {
    image: 'repeating-linear-gradient(0deg, transparent, transparent 12px, rgba(var(--accent-color-rgb),0.05) 12px, rgba(var(--accent-color-rgb),0.05) 13px), repeating-linear-gradient(90deg, transparent, transparent 12px, rgba(var(--accent-color-rgb),0.05) 12px, rgba(var(--accent-color-rgb),0.05) 13px)'
  },
  polka: {
    image: 'radial-gradient(circle at 30% 30%, rgba(var(--accent-color-rgb),0.1) 2px, transparent 2px), radial-gradient(circle at 80% 80%, rgba(var(--accent-color-rgb),0.1) 2px, transparent 2px)',
    size: '30px 30px'
  },
  diamond: {
    image: 'repeating-linear-gradient(45deg, transparent, transparent 16px, rgba(var(--accent-color-rgb),0.04) 16px, rgba(var(--accent-color-rgb),0.04) 17px), repeating-linear-gradient(-45deg, transparent, transparent 16px, rgba(var(--accent-color-rgb),0.04) 16px, rgba(var(--accent-color-rgb),0.04) 17px)'
  },
};

const Terminal = dynamic(() => import("@/components/Terminal"), { ssr: false });
const DrawTerminal = dynamic(() => import("@/components/DrawTerminal"), { ssr: false });
const InternetTerminal = dynamic(() => import("@/components/InternetTerminal"), { ssr: false });
const CommandPalette = dynamic(() => import("@/components/versions/V2CommandPalette"), { ssr: false });

type FileId = (typeof fileManifest)[number]['id'];
function prefetch(fileId: FileId) {
  if (fileId === 'internet') void import('@/components/InternetTerminal');
  else if (fileId === 'draw') void import('@/components/DrawTerminal');
  else {
    void import('@/lib/fileConfigs');
    void import('@/components/Terminal');
  }
}

interface TerminalState {
  id: number;
  config: TerminalConfig;
  stackOffset: number;
  manualPosition?: { x: number; y: number };
}

type ArchiveWindow = TerminalState | { id: 'draw' } | { id: 'internet' };

const structuredData = {
  "@context": "https://schema.org",
  "@type": "Person",
  "name": "Advay Chandorkar",
  "url": "https://advay.ca/",
  "image": "https://advay.ca/meta.png",
  "sameAs": [
    "https://github.com/advayc",
    "https://linkedin.com/in/advay"
  ],
  "jobTitle": "Full Stack Developer",
  "worksFor": {
    "@type": "Organization",
    "name": "Self-Employed"
  }
};

const webFonts = ['Inter', 'Space Mono', 'JetBrains Mono', 'Roboto Mono'];

const BIRTH_DATE = new Date(2008, 11, 16);
const AGE = calculateAge(BIRTH_DATE);

export default function Archive() {
  const nextId = useRef(0);
  const [windows, setWindows] = useState<ArchiveWindow[]>([]);
  const [focused, setFocused] = useState<ArchiveWindow['id']>();
  const active = windows.find(item => item.id === focused) ?? windows.at(-1);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const preferences = useArchiveAppearance('site');
  const { accentColor, fontFamily, bgColor, bgStyle } = preferences.appearance;

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 700);
    check();
    window.addEventListener('resize', check, { passive: true });
    return () => window.removeEventListener('resize', check);
  }, []);

  async function openTerminal(fileId: FileId) {
    if (fileId === 'draw' || fileId === 'internet') {
      setWindows(prev => prev.some(item => item.id === fileId) ? prev : [...prev, { id: fileId }]);
      setFocused(fileId);
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const x = Number(params.get('tx') ?? NaN);
    const y = Number(params.get('ty') ?? NaN);
    const manualPosition = Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 ? { x, y } : undefined;
    const { fileConfigs } = await import('@/lib/fileConfigs');
    const id = nextId.current++;
    startTransition(() => {
      setWindows(prev => [...prev, { id, config: fileConfigs[fileId], stackOffset: prev.length * 32, manualPosition }]);
      setFocused(id);
    });
  }

  const webFont = webFonts.find(name => fontFamily.includes(name))?.replaceAll(' ', '+');
  const bgCfg = bgStyleConfig[bgStyle] ?? bgStyleConfig.none;
  const backgroundStyle = { backgroundColor: bgColor, backgroundImage: bgCfg.image, backgroundSize: bgCfg.size, fontFamily };

  return (
    <main className="flex items-center justify-center min-h-screen">
      <Head>
        <title>archive</title>
        <link rel="shortcut icon" href="/favicon.png" />
        {webFont && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link href={`https://fonts.googleapis.com/css2?family=${webFont}:wght@400;500;600;700&display=swap`} rel="stylesheet" />
          </>
        )}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </Head>

      <div
        className="min-h-screen min-h-[100dvh] w-full relative flex items-center justify-center px-3 sm:px-0"
        style={backgroundStyle}
      >
        <div className="relative w-full max-w-[1100px] pb-20 sm:pb-0">
          <h1 className="text-3xl sm:text-5xl font-bold text-center text-foreground mb-4 sm:mb-6 tracking-tight">
            advay chandorkar
          </h1>
          <div className="flex flex-col items-center justify-center space-y-2">
            <div className="flex flex-col leading-relaxed text-primary text-center text-[14px] sm:text-base px-1" style={{ fontFamily }}>
              <p>
                i&apos;m a {AGE} year old full-stack developer from{' '}
                <Link href="https://www.google.com/maps/search/Toronto,%20Ontario,%20Canada">Toronto, ON</Link>{' '}
                and i like building things and solving problems
              </p>
              <p className="mt-1">
                right now, i&apos;m an incoming first year ce student @ <Link href="https://queensu.ca">queens university</Link> and i&apos;m working on <Link href="https://github.com/Seva-Eats">seva eats</Link>
              </p>
              <p className="mt-1">
                to learn more about me, click the files - or view my resume <Link href="/advay_resume.pdf">here</Link> or check out the resume <Link target="_self" href="/">here</Link> !
              </p>
              <div className="mt-2">
                <HitCounter id="home" variant="hero" fontFamily={fontFamily} />
              </div>
            </div>
          </div>
          <div className="mt-2 flex w-full flex-wrap justify-center gap-3 px-2 sm:absolute sm:gap-4">
            {fileManifest.map((file, index) => (
              <File
                key={file.id}
                setWindowOpen={() => openTerminal(file.id)}
                className="px-1 sm:px-2"
                filename={file.filename}
                imageSrc={file.imageSrc}
                id={file.id}
                eager={index < 2}
                onPrefetch={() => prefetch(file.id)}
              />
            ))}
          </div>
        </div>
        {windows.map(item => {
          const props = {
            active: item === active && !isPaletteOpen,
            onActivate: () => setFocused(item.id),
            onClose: () => setWindows(prev => prev.filter(other => other.id !== item.id)),
          };
          if (item.id === 'internet') return <InternetTerminal key={item.id} {...props} />;
          if (item.id === 'draw') return <DrawTerminal key={item.id} {...props} />;
          return (
            <Terminal
              key={item.id}
              {...props}
              config={item.config}
              fontFamily={fontFamily}
              isMobile={isMobile}
              stackOffset={isMobile ? 0 : item.stackOffset}
              manualPosition={isMobile ? undefined : item.manualPosition}
            />
          );
        })}
      </div>
      <Footer accentColor={accentColor} setAccentColor={color => preferences.update({ accentColor: color })} />
      <ShortcutHint onOpen={() => setIsPaletteOpen(true)} />
      {isPaletteOpen && (
        <CommandPalette {...preferences} onClose={() => setIsPaletteOpen(false)} />
      )}
    </main>
  );
}
