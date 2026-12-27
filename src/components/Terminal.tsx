import React, { useState, useEffect, useRef } from "react";
import Image from 'next/image';
import { motion, useDragControls } from "framer-motion";
import type { fileConfigs, TerminalConfig } from "@/lib/fileConfigs";
import WindowTitleBar, { type ArchiveWindowProps } from "./WindowTitleBar";

type Project = typeof fileConfigs.projects.projects[number];
type WorkExperience = typeof fileConfigs.experience.workExperience[number];

interface TerminalProps extends ArchiveWindowProps {
  config: TerminalConfig;
  fontFamily: string;
  isMobile: boolean;
  manualPosition?: { x: number; y: number };
  stackOffset: number;
}

function activateWithSpace(event: React.KeyboardEvent<HTMLAnchorElement>) {
  if (event.key === ' ') {
    event.preventDefault();
    event.currentTarget.click();
  }
}

const Terminal: React.FC<TerminalProps> = ({ active, onActivate, onClose, config, fontFamily, isMobile, manualPosition, stackOffset }) => {
  const { headerText, pathText, branchText, infoText } = config;
  const [isMaximized, setIsMaximized] = useState('projects' in config);
  const [cursor, setCursor] = useState(0);
  const [selectedLine, setSelectedLine] = useState<number | null>(null);
  const pendingY = useRef(false);
  const terminalRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const dragControls = useDragControls();
  const wide = isMaximized && !isMobile;
  const lastLine = 1 + ('projects' in config ? config.projects : config.workExperience).length;
  const [position] = useState(() => {
    if (manualPosition) return manualPosition;
    const width = isMobile ? window.innerWidth * 0.75 : isMaximized ? 862 : 600;
    const height = isMobile ? window.innerHeight * 0.4 : isMaximized ? 700 : 400;
    return {
      x: Math.max(0, (window.innerWidth - width) / 2 + stackOffset),
      y: Math.max(24, (window.innerHeight - height) / 2 + stackOffset),
    };
  });

  useEffect(() => {
    if (cursor < 2) terminalRef.current?.scrollTo({ top: 0 });
    else itemRefs.current[cursor - 2]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [cursor]);

  useEffect(() => {
    if (!active) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, dialog')) return;
      const key = event.key.toLowerCase();
      if (key === 'escape') return onClose();
      const select = pendingY.current && key === 'y';
      pendingY.current = !select && key === 'y';
      setSelectedLine(select ? cursor : null);
      if (key === 'arrowup' || key === 'k') {
        event.preventDefault();
        setCursor(line => Math.max(0, line - 1));
      } else if (key === 'arrowdown' || key === 'j') {
        event.preventDefault();
        setCursor(line => Math.min(lastLine, line + 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [active, cursor, lastLine, onClose]);

  const getTextColor = (opacity: number) => `rgba(var(--text-rgb), ${opacity})`;
  const textSecondary = getTextColor(0.65);
  const textTertiary = getTextColor(0.55);
  const textQuaternary = getTextColor(0.35);
  const textGhost = getTextColor(0.95);
  const selectedLineStyle = { backgroundColor: 'rgba(0, 255, 247, 0.175)' };

  const renderProjectCard = (project: Project, index: number) => {
    const projectHref = project.projectLink || project.repoUrl;
    const isSelected = cursor - 2 === index;
    const imageWidthClass = wide ? 'max-w-none' : 'max-w-[420px]';

    return (
      <motion.article
        key={`${project.title}-${index}`}
        className="group rounded-[8px] px-1 py-1 text-foreground transition duration-200"
        style={isSelected ? { boxShadow: 'inset 0 0 0 1px rgba(var(--accent-color-rgb), 0.22)' } : undefined}
        whileHover={{ y: -1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 24 }}
      >
        <a
          href={projectHref}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${project.title}`}
          onKeyDown={activateWithSpace}
          className={`block w-full ${imageWidthClass} overflow-hidden rounded-[12px] transition duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30`}
          style={{ boxShadow: 'inset 0 0 0 1px rgba(var(--accent-color-rgb), 0.16)' }}
        >
          <div className="relative aspect-[16/9] w-full">
            <Image
              src={project.imageSrc}
              alt={`${project.title} screenshot`}
              fill
              className="object-cover object-center transition duration-500 ease-out group-hover:scale-[1.03]"
              sizes="(max-width: 768px) 90vw, (max-width: 1400px) 45vw, 560px"
            />
          </div>
        </a>

        <div className="mt-2 min-w-0">
          <a
            href={projectHref}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${project.title}`}
            ref={(el) => {
              itemRefs.current[index] = el;
            }}
            onKeyDown={activateWithSpace}
            className="inline-block rounded-[3px] px-1 text-[19px] font-semibold leading-tight tracking-tight transition duration-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            style={{ color: textGhost, backgroundColor: 'var(--accent-color-hover)' }}
          >
            {project.title}
          </a>
          <p className="mt-1 text-[13px] leading-6" style={{ color: textSecondary }}>
            {project.description}
          </p>
        </div>
      </motion.article>
    );
  };

  const renderExperienceCard = (experience: WorkExperience, index: number) => {
    const isSelected = cursor - 2 === index;
    const titleSizeClass = wide ? 'text-[18px]' : 'text-[20px]';
    const companySizeClass = wide ? 'text-[12px]' : 'text-[13px]';
    return (
      <motion.article key={`${experience.title}-${index}`}>
        <a
          href={experience.link}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${experience.company || experience.title}`}
          ref={(el) => {
            itemRefs.current[index] = el;
          }}
          onKeyDown={activateWithSpace}
          className={`group relative flex items-start gap-2 rounded-[6px] px-1 py-1 transition duration-200 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${isSelected ? 'bg-white/5' : ''}`}
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-start gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative -mt-1 flex h-20 w-20 shrink-0 items-start justify-start overflow-hidden rounded-[10px]">
                  <Image
                    src={experience.imageSrc}
                    alt={`${experience.company || experience.title} logo`}
                    fill
                    className="object-contain object-left p-1"
                    sizes="80px"
                  />
                </div>
                <div className="min-w-0">
                  <div className={`${titleSizeClass} whitespace-nowrap font-semibold leading-tight tracking-tight`} style={{ color: textGhost }}>
                    {experience.title}
                  </div>
                  <div className={`mt-0 ${companySizeClass}`} style={{ color: textTertiary }}>{experience.company}</div>
                  <div className="mt-1 text-[10px] uppercase tracking-[0.22em] whitespace-normal break-words leading-[1.15]" style={{ color: textQuaternary }}>
                    {experience.duration}
                  </div>
                </div>
              </div>
            </div>
            <p className="mt-2 text-[12px] leading-5 w-full whitespace-normal break-words" style={{ color: textSecondary }}>
              {experience.description}
            </p>
          </div>
        </a>
      </motion.article>
    );
  };

  return (
    <motion.div
      className={`terminal-container transition-[width,height,left,top] duration-300 ease-out ${
        isMobile ? 'w-[75vw] h-[40dvh]' : (isMaximized ? 'w-[862px] h-[700px]' : 'w-[600px] h-[400px]')
      } rounded-lg fixed z-50 text-sm border border-gray-800/50 bg-[#151515]/90 overflow-hidden`}
      onPointerDownCapture={onActivate}
      onFocusCapture={onActivate}
      style={{ zIndex: active ? 51 : 50, top: position.y, left: position.x, touchAction: 'none', fontFamily }}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2 }}
      drag
      dragControls={dragControls}
      dragListener={false}
      dragMomentum={false}
      dragElastic={0}
      whileDrag={{ cursor: "grabbing" }}
    >
      <WindowTitleBar
        onClose={onClose}
        compact={isMobile}
        onMinimize={() => setIsMaximized(false)}
        onToggleMaximize={() => setIsMaximized(m => !m)}
        onPointerDown={e => dragControls.start(e)}
      >
        <span className="flex items-center justify-center text-[12px]">
          <Image src="/icons/directory_closed.png" width={14} height={14} className="mr-1" alt="Directory" />
          <span className="truncate">{headerText}</span>
        </span>
      </WindowTitleBar>
      <div
        ref={terminalRef}
        className="p-4 bg-[#151515] text-primary select-text overflow-y-auto custom-scrollbar"
        style={{ maxHeight: "calc(100% - 32px)" }}
      >
        <div className="flex items-center" style={selectedLine === 0 ? selectedLineStyle : undefined}>
          <span className="text-gprimary mr-2">$</span>
          <span className="text-cyan-500 font-semibold">{pathText}</span>
          <span className="text-[#2CCC12] font-semibold ml-2">{branchText}</span>
          {cursor === 0 && <span className="cursor" />}
        </div>
        <div className="flex mt-4" style={selectedLine === 1 ? selectedLineStyle : undefined}>
          <span className="text-gprimary mr-2 font-mono">$</span>
          <span className="text-yellow-400 font-mono">echo</span>
          <span className="text-primary ml-2 font-mono leading-tight tracking-tight">{infoText}</span>
          {cursor === 1 && <span className="cursor" />}
        </div>
        <div className={`mt-4 grid ${wide ? 'grid-cols-2' : 'grid-cols-1'} ${'projects' in config ? 'gap-8' : 'gap-6'}`}>
          {'projects' in config ? config.projects.map(renderProjectCard) : config.workExperience.map(renderExperienceCard)}
        </div>
      </div>
    </motion.div>
  );
};

export default Terminal;
