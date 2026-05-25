import { MapShell } from "@/components/map/MapShell";
import { FloatingHUD } from "@/components/hud/FloatingHUD";

export default function HomePage() {
  return (
    <main className="fixed inset-0 overflow-hidden">
      <MapShell />
      <FloatingHUD />
    </main>
  );
}
