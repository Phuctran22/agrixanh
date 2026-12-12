import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import AIChatbotWidget from '../components/AIChatbotWidget';
import '../storefront.css';

export default function UserLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F0FDF4] text-[#14532D] relative overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#15803D] focus:text-white focus:font-semibold focus:shadow-lg"
      >
        Chuyển tới nội dung chính
      </a>

      {/* Subtle organic botanical backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(34,197,94,0.12),transparent_70%)]"
      />

      <Navbar />

      <main id="main-content" className="flex-grow relative z-10">
        <Outlet />
      </main>

      <Footer />

      <AIChatbotWidget portalScope="buyer" />
    </div>
  );
}
