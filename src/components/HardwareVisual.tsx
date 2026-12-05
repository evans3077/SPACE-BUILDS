import React from 'react';
import {
  BatteryCharging,
  Cpu,
  Headphones,
  Keyboard,
  Laptop,
  Monitor,
  Mouse,
  PenTool,
  Smartphone,
  Tv,
  Video,
  Watch,
} from 'lucide-react';

interface HardwareVisualProps {
  swapGroup: string;
  category?: string;
  title?: string;
  className?: string;
}

export const HardwareVisual: React.FC<HardwareVisualProps> = ({
  swapGroup,
  category = '',
  className = '',
}) => {
  const key = `${swapGroup} ${category}`.toLowerCase();

  let IconComponent = Monitor;
  if (key.includes('laptop')) IconComponent = Laptop;
  else if (key.includes('desktop') || key.includes('system') || key.includes('gpu') || key.includes('ram') || key.includes('nvme')) IconComponent = Cpu;
  else if (key.includes('keyboard')) IconComponent = Keyboard;
  else if (key.includes('mouse')) IconComponent = Mouse;
  else if (key.includes('tablet') || key.includes('stylus') || key.includes('drawing')) IconComponent = PenTool;
  else if (key.includes('webcam') || key.includes('light')) IconComponent = Video;
  else if (key.includes('mic') || key.includes('headset') || key.includes('audio')) IconComponent = Headphones;
  else if (key.includes('phone') || key.includes('case')) IconComponent = Smartphone;
  else if (key.includes('watch')) IconComponent = Watch;
  else if (key.includes('ups') || key.includes('dock') || key.includes('power')) IconComponent = BatteryCharging;
  else if (key.includes('monitor')) IconComponent = Tv;

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] ${className}`}
      aria-hidden="true"
    >
      <div className="sb-tech-grid absolute inset-0 opacity-60" />
      <div className="relative flex flex-col items-center justify-center gap-1.5 p-3">
        <IconComponent className="h-8 w-8 text-[var(--brand-primary)]" strokeWidth={1.6} />
      </div>
    </div>
  );
};
