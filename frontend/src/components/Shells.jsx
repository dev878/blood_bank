import Navbar from './Navbar';

export function AuthShell({ children }) {
  return (
    <div className="min-h-dvh bg-white text-[#1C1D20]">
      {children}
    </div>
  );
}

export function AppShell({ children }) {
  return (
    <div className="min-h-dvh bg-white text-[#1C1D20] flex flex-col">
      <Navbar />
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
