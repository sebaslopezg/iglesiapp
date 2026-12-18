import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface CustomSelectProps {
  id?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  searchable?: boolean;
  searchLabel?: string;
  emptyText?: string;
  size?: "sm" | "md";
  className?: string;
  ariaLabel?: string;
  placeholder?: string;
}

function normalizeForSearch(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function findInitialHighlightIndex(
  options: CustomSelectOption[],
  selectedValue: string,
  preferSelected: boolean
): number {
  if (preferSelected) {
    const selectedIndex = options.findIndex(
      (option) => option.value === selectedValue && !option.disabled
    );
    if (selectedIndex >= 0) return selectedIndex;
  }
  return options.findIndex((option) => !option.disabled);
}

function getNextEnabledIndex(
  options: CustomSelectOption[],
  currentIndex: number,
  direction: 1 | -1
): number {
  if (options.length === 0) return -1;
  const startIndex =
    currentIndex < 0 ? (direction === 1 ? -1 : 0) : currentIndex;

  for (let step = 1; step <= options.length; step++) {
    const candidate =
      (startIndex + direction * step + options.length) % options.length;
    if (!options[candidate].disabled) {
      return candidate;
    }
  }
  return -1;
}

export function CustomSelect({
  id,
  value,
  options,
  onChange,
  disabled = false,
  searchable = false,
  searchLabel,
  emptyText,
  size = "md",
  className = "",
  ariaLabel,
  placeholder,
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [openUpward, setOpenUpward] = useState(false);
  const [alignRight, setAlignRight] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const clearButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const generatedId = useId();
  const baseId = id ?? generatedId;
  const listboxId = `${baseId}-listbox`;
  const searchInputId = `${baseId}-search`;

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeForSearch(searchQuery).trim();
    if (!normalizedQuery) return options;

    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    return options.filter((option) => {
      const searchableText = normalizeForSearch(
        [option.label, option.description ?? "", option.value].join(" ")
      );
      return tokens.every((token) => searchableText.includes(token));
    });
  }, [options, searchQuery]);

  const effectiveHighlightedIndex =
    highlightedIndex >= 0 && highlightedIndex < filteredOptions.length
      ? highlightedIndex
      : -1;

  const highlightedOptionId =
    isOpen && effectiveHighlightedIndex >= 0
      ? `${baseId}-option-${effectiveHighlightedIndex}`
      : undefined;

  const openMenu = useCallback(() => {
    if (disabled) return;
    setSearchQuery("");
    setHighlightedIndex(findInitialHighlightIndex(options, value, true));
    setIsOpen(true);
  }, [disabled, options, value]);

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setIsOpen(false);
    setSearchQuery("");
    setHighlightedIndex(-1);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const selectOption = useCallback(
    (option: CustomSelectOption) => {
      if (option.disabled) return;
      onChange(option.value);
      closeMenu(true);
    },
    [onChange, closeMenu]
  );

  const updateMenuPosition = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;

    const measuredHeight = menuRef.current?.offsetHeight ?? 0;
    const estimatedHeight =
      measuredHeight > 0 ? measuredHeight : searchable ? 304 : 256;

    setOpenUpward(spaceBelow < estimatedHeight + 12 && spaceAbove > spaceBelow);

    const menuWidth = menuRef.current?.offsetWidth ?? rect.width;
    const overflowsRight = rect.left + menuWidth > viewportWidth - 8;
    const fitsIfAlignedRight = rect.right - menuWidth >= 8;
    setAlignRight(overflowsRight && fitsIfAlignedRight);
  }, [searchable]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return;

    function handleResize() {
      updateMenuPosition();
    }

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen || !searchable) return;
    searchInputRef.current?.focus({ preventScroll: true });
  }, [isOpen, searchable]);

  useEffect(() => {
    if (!isOpen) return;

    function handleMouseDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        closeMenu(false);
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [isOpen, closeMenu]);

  useEffect(() => {
    if (!isOpen) return;

    // Capture Escape before the global window projector shortcut can handle it.
    function handleWindowKeyDownCapture(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
    }

    window.addEventListener("keydown", handleWindowKeyDownCapture, true);
    return () =>
      window.removeEventListener("keydown", handleWindowKeyDownCapture, true);
  }, [isOpen, closeMenu]);

  useEffect(() => {
    if (!isOpen || effectiveHighlightedIndex < 0) return;
    optionRefs.current[effectiveHighlightedIndex]?.scrollIntoView({
      block: "nearest",
    });
  }, [isOpen, effectiveHighlightedIndex]);

  function handleSearchChange(nextQuery: string) {
    setSearchQuery(nextQuery);
    const normalized = normalizeForSearch(nextQuery).trim();
    if (!normalized) {
      setHighlightedIndex(findInitialHighlightIndex(options, value, true));
      return;
    }

    const tokens = normalized.split(/\s+/).filter(Boolean);
    const nextFiltered = options.filter((option) => {
      const searchableText = normalizeForSearch(
        [option.label, option.description ?? "", option.value].join(" ")
      );
      return tokens.every((token) => searchableText.includes(token));
    });
    setHighlightedIndex(findInitialHighlightIndex(nextFiltered, value, false));
  }

  function handleMenuNavigationKey(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      setHighlightedIndex((prev) =>
        getNextEnabledIndex(filteredOptions, prev, 1)
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      setHighlightedIndex((prev) =>
        getNextEnabledIndex(filteredOptions, prev, -1)
      );
      return;
    }

    if (event.key === "Enter") {
      if (event.target === clearButtonRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (effectiveHighlightedIndex >= 0) {
        const option = filteredOptions[effectiveHighlightedIndex];
        if (option && !option.disabled) {
          selectOption(option);
        }
      }
    }
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    if (!isOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        openMenu();
      }
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      event.stopPropagation();
      setHighlightedIndex(getNextEnabledIndex(filteredOptions, -1, 1));
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      event.stopPropagation();
      setHighlightedIndex(getNextEnabledIndex(filteredOptions, -1, -1));
      return;
    }

    if (event.key === " " && !searchable) {
      event.preventDefault();
      event.stopPropagation();
      if (effectiveHighlightedIndex >= 0) {
        const option = filteredOptions[effectiveHighlightedIndex];
        if (option && !option.disabled) {
          selectOption(option);
        }
      }
      return;
    }

    handleMenuNavigationKey(event);
  }

  const sizeClasses =
    size === "sm"
      ? "px-3 py-1.5 text-xs font-semibold"
      : "px-3.5 py-2.5 text-sm font-medium";

  const chevronSizeClasses = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  const triggerDisplayText =
    selectedOption?.label ??
    (value.trim() ? value : (placeholder ?? ""));
  const showPlaceholder = !selectedOption && !value.trim() && Boolean(placeholder);

  return (
    <div
      ref={containerRef}
      onBlur={(event) => {
        if (
          isOpen &&
          event.relatedTarget &&
          !containerRef.current?.contains(event.relatedTarget as Node)
        ) {
          closeMenu(false);
        }
      }}
      className={`relative min-w-0 ${className}`}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={
          isOpen && filteredOptions.length > 0 ? listboxId : undefined
        }
        aria-activedescendant={highlightedOptionId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (isOpen ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border text-left shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:border-primary-400 dark:focus:bg-slate-900 ${sizeClasses} ${
          isOpen
            ? "border-primary-500 bg-white text-slate-900 ring-2 ring-primary-500/30 dark:border-primary-400 dark:bg-slate-900 dark:text-slate-100"
            : "border-slate-300 bg-slate-50 text-slate-900 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600"
        }`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            showPlaceholder ? "text-slate-400 dark:text-slate-500" : ""
          }`}
        >
          {triggerDisplayText || "\u00A0"}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`shrink-0 text-slate-500 transition-transform duration-150 dark:text-slate-400 ${chevronSizeClasses} ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          ref={menuRef}
          className={`absolute z-50 w-max max-w-[max(100%,min(26rem,calc(100vw-2rem)))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900 ${
            searchable ? "min-w-[max(100%,14rem)]" : "min-w-full"
          } ${openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"} ${
            alignRight ? "right-0" : "left-0"
          }`}
        >
          {searchable && (
            <div className="border-b border-slate-200 p-2 dark:border-slate-800">
              <label htmlFor={searchInputId} className="sr-only">
                {searchLabel || "Buscar opción"}
              </label>
              <div className="relative flex items-center">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500"
                />
                <input
                  ref={searchInputRef}
                  id={searchInputId}
                  type="text"
                  value={searchQuery}
                  onChange={(event) => handleSearchChange(event.target.value)}
                  onKeyDown={handleMenuNavigationKey}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder=""
                  aria-controls={
                    filteredOptions.length > 0 ? listboxId : undefined
                  }
                  aria-activedescendant={highlightedOptionId}
                  className={`w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-8 text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900 ${
                    size === "sm" ? "text-xs" : "text-sm"
                  }`}
                />
                {searchQuery && (
                  <button
                    ref={clearButtonRef}
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      handleSearchChange("");
                      searchInputRef.current?.focus({ preventScroll: true });
                    }}
                    className="absolute right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}

          {filteredOptions.length > 0 ? (
            <div
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              className="max-h-60 overflow-y-auto p-1"
            >
              {filteredOptions.map((option, index) => {
                const isSelected = option.value === value;
                const isHighlighted = index === effectiveHighlightedIndex;

                return (
                  <button
                    key={option.value}
                    ref={(element) => {
                      optionRefs.current[index] = element;
                    }}
                    id={`${baseId}-option-${index}`}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={isSelected}
                    disabled={option.disabled}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => {
                      if (!option.disabled) {
                        setHighlightedIndex(index);
                      }
                    }}
                    onClick={() => selectOption(option)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg text-left transition-colors ${
                      size === "sm"
                        ? "px-2.5 py-1.5 text-xs"
                        : "px-3 py-2 text-sm"
                    } ${
                      option.disabled
                        ? "cursor-not-allowed text-slate-400 opacity-50 dark:text-slate-500"
                        : isSelected
                          ? "bg-primary-50 font-semibold text-primary-700 dark:bg-primary-950/70 dark:text-primary-300"
                          : isHighlighted
                            ? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                            : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{option.label}</span>
                      {option.description && (
                        <span
                          className={`mt-0.5 block truncate text-xs font-normal ${
                            isSelected
                              ? "text-primary-600/80 dark:text-primary-300/80"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {option.description}
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <Check
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              role="status"
              className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400"
            >
              {emptyText || "Sin resultados"}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
