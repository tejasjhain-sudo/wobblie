import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#151515] flex flex-col items-center justify-center px-6 text-center space-y-4">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#3457D5]">404</p>
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-[#777777] max-w-md">
        The page you are looking for does not exist.
      </p>
      <Link
        href="/"
        className="px-5 py-2.5 rounded-full bg-[#3457D5] text-white text-sm font-semibold hover:bg-[#2946B3] transition-colors"
      >
        Back to FlixStudios
      </Link>
    </div>
  );
}
