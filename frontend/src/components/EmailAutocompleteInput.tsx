"use client";

import React, { useId, useMemo, useRef, useState } from "react";

const COMMON_DOMAINS = [
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "icloud.com",
];

interface EmailAutocompleteInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}

export default function EmailAutocompleteInput({
  id,
  name,
  value,
  onChange,
  onBlur,
  className,
  placeholder,
  required,
  disabled,
  readOnly,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: EmailAutocompleteInputProps) {
  const autoId = useId();
  const inputId = id || autoId;
  const listboxId = `${inputId}-email-suggestions`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const blurTimer = useRef<number | null>(null);

  const suggestions = useMemo(() => {
    const atIndex = value.indexOf("@");
    if (atIndex <= 0 || value.indexOf("@", atIndex + 1) !== -1) return [];
    const localPart = value.slice(0, atIndex);
    const typedDomain = value.slice(atIndex + 1).toLowerCase();
    if (!localPart || /\s/.test(localPart)) return [];
    const matches = COMMON_DOMAINS.filter(
      (domain) => domain.startsWith(typedDomain) && domain !== typedDomain,
    );
    return matches.map((domain) => `${localPart}@${domain}`);
  }, [value]);

  const isExpanded = open && suggestions.length > 0 && !disabled && !readOnly;

  function acceptSuggestion(suggestion: string) {
    if (blurTimer.current) {
      window.clearTimeout(blurTimer.current);
      blurTimer.current = null;
    }
    onChange(suggestion);
    setOpen(false);
    setActiveIndex(0);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!isExpanded) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter" && activeIndex >= 0 && suggestions[activeIndex]) {
      event.preventDefault();
      acceptSuggestion(suggestions[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <input
        id={inputId}
        name={name}
        type="email"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isExpanded}
        aria-controls={listboxId}
        aria-activedescendant={isExpanded ? `${listboxId}-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        autoComplete="email"
        value={value}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        className={className}
        onChange={(event) => {
          onChange(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onFocus={() => {
          if (blurTimer.current) {
            window.clearTimeout(blurTimer.current);
            blurTimer.current = null;
          }
          setOpen(true);
        }}
        onBlur={(event) => {
          blurTimer.current = window.setTimeout(() => setOpen(false), 120);
          onBlur?.(event);
        }}
        onKeyDown={handleKeyDown}
      />
      {isExpanded && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-40 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg dark:border-slate-600 dark:bg-slate-800"
        >
          {suggestions.map((suggestion, index) => {
            const active = index === activeIndex;
            return (
              <li
                key={suggestion}
                id={`${listboxId}-${index}`}
                role="option"
                aria-selected={active}
                onMouseDown={(event) => {
                  event.preventDefault();
                  acceptSuggestion(suggestion);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`cursor-pointer px-3 py-2 ${
                  active
                    ? "bg-teal-50 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200"
                    : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {suggestion}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
