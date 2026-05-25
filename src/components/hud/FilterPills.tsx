"use client";

import { motion } from "framer-motion";
import { useTripStore } from "@/lib/store";
import type { Category, Transport } from "@/lib/types";

const CATS: { id: Category; label: string; emoji: string }[] = [
  { id: "temple", label: "Temples", emoji: "🛕" },
  { id: "food", label: "Food", emoji: "🍛" },
  { id: "hills", label: "Hills", emoji: "🌄" },
  { id: "shopping", label: "Shopping", emoji: "🛍️" },
];

const TRANS: { id: Transport; label: string; emoji: string }[] = [
  { id: "bus", label: "Bus", emoji: "🚌" },
  { id: "bike", label: "Bike", emoji: "🏍️" },
  { id: "car", label: "Car", emoji: "🚗" },
  { id: "walk", label: "Walk", emoji: "🚶" },
  { id: "train", label: "Train", emoji: "🚆" },
];

export function FilterPills() {
  const filters = useTripStore((s) => s.filters);
  const toggleCategory = useTripStore((s) => s.toggleCategory);
  const toggleTransport = useTripStore((s) => s.toggleTransport);

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
      className="glass flex flex-col gap-2 p-2">
      <Row>
        {CATS.map((c) => (
          <Pill key={c.id} active={filters.categories.has(c.id)} onClick={() => toggleCategory(c.id)}>
            <span>{c.emoji}</span><span className="text-xs">{c.label}</span>
          </Pill>
        ))}
      </Row>
      <Row>
        {TRANS.map((t) => (
          <Pill key={t.id} active={filters.transports.has(t.id)} onClick={() => toggleTransport(t.id)}>
            <span>{t.emoji}</span><span className="text-xs">{t.label}</span>
          </Pill>
        ))}
      </Row>
    </motion.div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="flex gap-1.5">{children}</div>;
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <motion.button
      whileTap={{ scale: 0.94 }} whileHover={{ y: -1 }}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? "bg-gray-900 text-white shadow-sm"
          : "bg-white/60 text-gray-500 border border-gray-200 hover:bg-white"
      }`}>
      {children}
    </motion.button>
  );
}
