import React, { useState } from 'react';
import { Sprout } from 'lucide-react';

interface ProduceVisualProps {
  imageUrl?: string;
  name: string;
  className?: string;
}

const SvgIllustration: React.FC<{ kind: string; name: string }> = ({ kind, name }) => {
  if (kind === 'svg:cabbage') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#EEF4EE]">
        <svg viewBox="0 0 160 120" className="h-32 w-40" aria-label={name}>
          <ellipse cx="80" cy="64" rx="44" ry="38" fill="#5FA368" />
          <path d="M40 64 C40 38, 72 24, 96 34 C72 46, 62 72, 68 98 C50 94, 40 80, 40 64 Z" fill="#468950" />
          <path d="M120 64 C120 40, 96 26, 76 32 C98 48, 102 74, 92 98 C108 94, 120 80, 120 64 Z" fill="#74B97D" />
          <circle cx="80" cy="62" r="24" fill="#92CE9A" opacity="0.55" />
          <path d="M68 48 Q80 62 92 48" stroke="#E8F5E9" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  if (kind === 'svg:cauliflower') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F3F5F0]">
        <svg viewBox="0 0 160 120" className="h-32 w-40" aria-label={name}>
          <path d="M36 74 Q42 98 80 100 Q118 98 124 74 Q108 82 80 82 Q52 82 36 74 Z" fill="#5A9A62" />
          <circle cx="62" cy="58" r="18" fill="#FAFBF6" stroke="#DFE5D8" strokeWidth="1.5" />
          <circle cx="98" cy="58" r="18" fill="#FAFBF6" stroke="#DFE5D8" strokeWidth="1.5" />
          <circle cx="80" cy="44" r="20" fill="#FFFFFF" stroke="#DFE5D8" strokeWidth="1.5" />
          <circle cx="80" cy="64" r="19" fill="#F8FAF3" stroke="#DFE5D8" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }
  if (kind === 'svg:brinjal') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F4F2F7]">
        <svg viewBox="0 0 160 120" className="h-32 w-40" aria-label={name}>
          <path d="M84 22 C88 22, 92 32, 90 38" stroke="#3E7C47" strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M62 44 C56 64, 58 96, 84 96 C108 96, 112 66, 98 42 C92 34, 68 34, 62 44 Z" fill="#5B2D6E" />
          <path d="M60 44 Q78 34 100 42 Q88 52 80 48 Q70 52 60 44 Z" fill="#4A8B52" />
          <path d="M72 56 C70 68, 72 80, 78 86" stroke="#9D6CB3" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.55" />
        </svg>
      </div>
    );
  }
  if (kind === 'svg:cucumber') {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#EDF4EC]">
        <svg viewBox="0 0 160 120" className="h-32 w-40" aria-label={name}>
          <rect x="36" y="48" width="88" height="28" rx="14" transform="rotate(-14 80 62)" fill="#4D9354" />
          <rect x="44" y="54" width="68" height="10" rx="5" transform="rotate(-14 80 62)" fill="#72B778" opacity="0.6" />
          <circle cx="56" cy="64" r="1.8" fill="#2E6334" />
          <circle cx="76" cy="58" r="1.8" fill="#2E6334" />
          <circle cx="98" cy="53" r="1.8" fill="#2E6334" />
        </svg>
      </div>
    );
  }
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#EEF3EC] px-4 text-center text-[#2D5A38]">
      <Sprout className="h-8 w-8 opacity-70" />
      <span className="text-xs font-medium">{name}</span>
    </div>
  );
};

export const ProduceVisual: React.FC<ProduceVisualProps> = ({ imageUrl, name, className = '' }) => {
  const [failed, setFailed] = useState(false);

  if (!imageUrl || imageUrl.startsWith('svg:') || failed) {
    return (
      <div className={`overflow-hidden ${className}`}>
        <SvgIllustration kind={imageUrl || ''} name={name} />
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-[#F2F6F2] ${className}`}>
      <img
        src={imageUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
};
