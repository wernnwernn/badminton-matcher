interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  if (!message) return null;
  return (
    <div className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] bg-[#1C1917] text-[#F5F5F0] px-5 py-3 text-xs sm:text-sm tracking-wide border border-[#1C1917]">
      {message}
    </div>
  );
}
