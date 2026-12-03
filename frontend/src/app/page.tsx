import { Navbar } from '@/components/landing/Navbar';
import { Hero } from '@/components/landing/Hero';
import { BentoGrid } from '@/components/landing/BentoGrid';
import { RolePortals } from '@/components/landing/RolePortals';
import { Footer } from '@/components/landing/Footer';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1D1D1F]">
      <Navbar />
      <main className="flex-1 bg-white">
        <Hero />
        <BentoGrid />
        <RolePortals />
      </main>
      <Footer />
    </div>
  );
}
