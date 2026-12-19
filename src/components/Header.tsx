import { Instagram } from 'lucide-react';

interface HeaderProps {
  onNavigateHome: (sectionId?: string) => void;
}

export function Header({ onNavigateHome }: HeaderProps) {
  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    sectionId?: string,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigateHome(sectionId);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#272623] bg-[#0C0C0B]/92 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
        <a
          href="/"
          onClick={(e) => handleNavClick(e)}
          className="font-serif text-xl font-semibold tracking-tight text-[#F3F1EC] whitespace-nowrap shrink-0 transition-colors hover:text-[#EB634E]"
        >
          Howard Eats Food
        </a>

        <a
          href="https://www.instagram.com/howard.eats.food/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-[#9B968C] whitespace-nowrap shrink-0 transition-colors hover:text-[#F3F1EC]"
        >
          <Instagram className="h-4 w-4 text-[#EB634E]" aria-hidden="true" />
          @howard.eats.food
        </a>
      </div>
    </header>
  );
}
