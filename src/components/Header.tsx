interface HeaderProps {
  onAddRestaurant: () => void;
  onNavigateHome: (sectionId?: string) => void;
}

export function Header({ onAddRestaurant, onNavigateHome }: HeaderProps) {
  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    sectionId?: string,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigateHome(sectionId);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#E6E4DD] bg-[#FAF9F6]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="/"
          onClick={(e) => handleNavClick(e)}
          className="font-serif text-xl font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0"
        >
          Howard Eats Food
        </a>

        {/* Zone 2: 3 clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57554F]"
        >
          <a
            href="/#journal"
            onClick={(e) => handleNavClick(e, 'journal')}
            className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#141413] hover:underline underline-offset-4"
          >
            Journal
          </a>
          <a
            href="/#archive"
            onClick={(e) => handleNavClick(e, 'archive')}
            className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#141413] hover:underline underline-offset-4"
          >
            Archive
          </a>
          <a
            href="/#instagram"
            onClick={(e) => handleNavClick(e, 'instagram')}
            className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#141413] hover:underline underline-offset-4"
          >
            Instagram
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onAddRestaurant}
            className="min-h-[40px] rounded-md bg-[#141413] px-4 py-2 text-sm font-medium text-[#FAF9F6] whitespace-nowrap shrink-0 transition-colors duration-150 hover:bg-[#C83E2B] cursor-pointer"
          >
            Add Restaurant
          </button>
        </div>
      </div>
    </header>
  );
}
