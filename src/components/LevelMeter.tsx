import { useEffect, useRef } from 'react';
import { useStudio } from '../context/StudioContext';

const BAR_COUNT = 5;
const BAR_RANGES: Array<[number, number]> = [
  [0, 3],   // sub / kick
  [3, 8],   // bass
  [8, 20],  // low-mid
  [20, 48], // mid
  [48, 96], // air / hats
];

export function LevelMeter() {
  const { audioReady, engine } = useStudio();
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    if (!audioReady) {
      for (const bar of barRefs.current) {
        if (bar) {
          bar.style.transform = 'scaleY(0.18)';
          bar.style.opacity = '0.45';
        }
      }
      return;
    }

    const buffer = new Uint8Array(new ArrayBuffer(1024));
    let rafId = 0;

    const tick = () => {
      engine.getFrequencyData(buffer);

      for (let i = 0; i < BAR_COUNT; i++) {
        const bar = barRefs.current[i];
        if (!bar) continue;

        const [start, end] = BAR_RANGES[i];
        let sum = 0;
        for (let bin = start; bin < end; bin++) {
          sum += buffer[bin];
        }
        const avg = sum / Math.max(1, end - start) / 255;
        const level = Math.min(1, Math.max(0.16, Math.pow(avg, 0.85) * 1.15));

        bar.style.transform = `scaleY(${level.toFixed(3)})`;
        bar.style.opacity = (0.45 + level * 0.55).toFixed(2);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [audioReady, engine]);

  return (
    <span
      className="inline-flex h-3 items-end gap-[2px]"
      aria-hidden="true"
    >
      {Array.from({ length: BAR_COUNT }).map((_, index) => (
        <span
          key={index}
          ref={(el) => {
            barRefs.current[index] = el;
          }}
          className="h-full w-[2px] origin-bottom rounded-full bg-emerald-400 transition-opacity duration-150"
          style={{ transform: 'scaleY(0.18)', opacity: 0.45 }}
        />
      ))}
    </span>
  );
}
