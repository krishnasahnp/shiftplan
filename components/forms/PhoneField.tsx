'use client';
import * as React from 'react';
import { parsePhoneNumberFromString, getCountryCallingCode, type CountryCode } from 'libphonenumber-js';
import { ChevronDown, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';

const COUNTRIES: { code: CountryCode; name: string; flag: string }[] = [
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'IE', name: 'Ireland', flag: '🇮🇪' },
  { code: 'US', name: 'United States', flag: '🇺🇸' },
  { code: 'PL', name: 'Poland', flag: '🇵🇱' },
  { code: 'RO', name: 'Romania', flag: '🇷🇴' },
  { code: 'IN', name: 'India', flag: '🇮🇳' },
  { code: 'NP', name: 'Nepal', flag: '🇳🇵' },
  { code: 'PK', name: 'Pakistan', flag: '🇵🇰' },
  { code: 'BD', name: 'Bangladesh', flag: '🇧🇩' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
];

interface PhoneFieldProps {
  value: string;
  onChange: (e164: string) => void;
  defaultCountry?: CountryCode;
  disabled?: boolean;
  error?: string;
  id?: string;
}

export function PhoneField({
  value,
  onChange,
  defaultCountry = 'GB',
  disabled,
  error,
  id,
}: PhoneFieldProps) {
  const [country, setCountry] = React.useState<CountryCode>(defaultCountry);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [raw, setRaw] = React.useState(() => {
    if (!value) return '';
    const parsed = parsePhoneNumberFromString(value, defaultCountry);
    return parsed ? parsed.formatNational() : value;
  });

  React.useEffect(() => {
    if (!value) {
      setRaw('');
      return;
    }
    const parsed = parsePhoneNumberFromString(value, country);
    if (parsed) {
      if (parsed.country) setCountry(parsed.country);
      setRaw(parsed.formatNational());
    }
  }, [value, country]);

  const activeCountry = COUNTRIES.find((c) => c.code === country) ?? COUNTRIES[0];
  const dialCode = `+${getCountryCallingCode(country)}`;

  const handleInput = (next: string) => {
    setRaw(next);
    const parsed = parsePhoneNumberFromString(next, country);
    if (parsed && parsed.isValid()) {
      onChange(parsed.number);
    } else if (next.startsWith('+')) {
      onChange(next.replace(/\s+/g, ''));
    } else {
      const digits = next.replace(/\D/g, '').replace(/^0+/, '');
      onChange(digits ? `${dialCode}${digits}` : '');
    }
  };

  const filtered = COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.code.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          className="flex h-14 shrink-0 items-center gap-1.5 rounded-2xl border border-input bg-card px-3 text-sm font-semibold active:scale-95 disabled:opacity-50 cursor-pointer"
        >
          <span className="text-lg">{activeCountry.flag}</span>
          <span className="tabular-nums text-muted-foreground">{dialCode}</span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
        <Input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          disabled={disabled}
          value={raw}
          onChange={(e) => handleInput(e.target.value)}
          placeholder="07700 900123"
          className={cn(error && 'border-danger focus-visible:ring-danger')}
        />
      </div>
      {error ? <p className="text-xs font-medium text-danger">{error}</p> : null}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Select Country</DrawerTitle>
          </DrawerHeader>
          <div className="relative mb-3">
            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country..."
              className="h-11 pl-10 text-sm"
            />
          </div>
          <div className="space-y-1">
            {filtered.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => {
                  setCountry(c.code);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-2xl px-3.5 py-3 text-left text-sm font-semibold transition-colors hover:bg-muted cursor-pointer',
                  c.code === country && 'bg-primary-soft text-primary',
                )}
              >
                <span className="flex items-center gap-3">
                  <span className="text-xl">{c.flag}</span>
                  <span>{c.name}</span>
                </span>
                <span className="tabular-nums text-muted-foreground">
                  +{getCountryCallingCode(c.code)}
                </span>
              </button>
            ))}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
