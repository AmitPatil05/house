import { motion } from 'framer-motion';
import { BookOpen, Disc3, Grid3X3, Sliders, Sparkles, type LucideIcon } from 'lucide-react';
import { ROOMS, type RoomId } from '../types/room';

const ROOM_ICONS: Record<RoomId, LucideIcon> = {
  pantheon: Disc3,
  booth: Sliders,
  groovelab: Grid3X3,
  boiler: Sparkles,
  manual: BookOpen,
};

interface NavigationDockProps {
  activeRoom: RoomId;
  onSelectRoom: (roomId: RoomId) => void;
}

export function NavigationDock({ activeRoom, onSelectRoom }: NavigationDockProps) {
  return (
    <nav
      aria-label="Archive rooms"
      className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 px-4"
    >
      <div className="flex items-center gap-1 rounded-full border border-white/10 bg-surface/75 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        {ROOMS.map((room) => {
          const Icon = ROOM_ICONS[room.id];
          const isActive = room.id === activeRoom;

          return (
            <button
              key={room.id}
              type="button"
              onClick={() => onSelectRoom(room.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 sm:px-4 ${
                isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="active-room-pill"
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 34,
                    mass: 0.8,
                  }}
                  className={`absolute inset-0 rounded-full border ${room.accentBorder} ${room.accentPillBg} backdrop-blur-md`}
                />
              )}
              <Icon
                className={`relative z-10 h-4 w-4 shrink-0 transition-colors duration-200 ${
                  isActive ? room.accentText : 'text-zinc-500'
                }`}
                strokeWidth={1.8}
              />
              <span className="relative z-10 hidden whitespace-nowrap tracking-wide sm:inline">
                {room.label}
              </span>
              <span className="relative z-10 font-mono text-[10px] tracking-wider opacity-60 sm:hidden">
                {room.index}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
