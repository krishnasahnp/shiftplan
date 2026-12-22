'use client';
import * as React from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerFooter } from '@/components/ui/drawer';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  avatarText?: string;
}

interface SelectFieldProps {
  value: string;
  onChange: (val: string) => void;
  options: SelectOption[];
  placeholder?: string;
  title?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
}

export function SelectField({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  title = 'Choose an option',
  searchable,
  searchPlaceholder = 'Search by name or mobile...',
}: SelectFieldProps) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');
  const selected = options.find((o) => o.value === value);

  const showSearch = searchable ?? options.length > 4;
  const filtered = options.filter(
    (o) =>
      o.label.toLowerCase().includes(q.toLowerCase()) ||
      o.sublabel?.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-14 w-full items-center justify-between rounded-2xl border border-input bg-card px-4 text-left text-base font-medium cursor-pointer"
      >
        <span className={cn('truncate', !selected && 'text-muted-foreground')}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" />
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </DrawerHeader>
          {showSearch && (
            <div className="relative mb-3">
              <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-11 pl-10 text-sm"
              />
            </div>
          )}
          <div className="space-y-1.5 pb-4">
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No matches found.</p>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left transition-colors hover:bg-muted cursor-pointer',
                    opt.value === value && 'bg-primary-soft text-primary',
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {opt.avatarText ? (
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarFallback>{opt.avatarText}</AvatarFallback>
                      </Avatar>
                    ) : null}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{opt.label}</p>
                      {opt.sublabel ? (
                        <p className="truncate text-xs text-muted-foreground tabular-nums">
                          {opt.sublabel}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  {opt.value === value ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
                </button>
              ))
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

interface MultiSelectFieldProps {
  values: string[];
  onChange: (vals: string[]) => void;
  options: SelectOption[];
  placeholder?: string;
  title?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
}

export function MultiSelectField({
  values,
  onChange,
  options,
  placeholder = 'Select items...',
  title = 'Select options',
  searchable,
  searchPlaceholder = 'Search by name or mobile...',
}: MultiSelectFieldProps) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState('');

  const showSearch = searchable ?? options.length > 4;
  const filtered = options.filter(
    (o) =>
      o.label.toLowerCase().includes(q.toLowerCase()) ||
      o.sublabel?.toLowerCase().includes(q.toLowerCase()),
  );

  const toggle = (v: string) => {
    onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  };

  const labels = options
    .filter((o) => values.includes(o.value))
    .map((o) => o.label)
    .join(', ');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-14 w-full items-center justify-between rounded-2xl border border-input bg-card px-4 py-3 text-left text-base font-medium cursor-pointer"
      >
        <span className={cn('truncate pr-2', !labels && 'text-muted-foreground')}>
          {labels || placeholder}
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" />
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </DrawerHeader>
          {showSearch && (
            <div className="relative mb-3">
              <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-11 pl-10 text-sm"
              />
            </div>
          )}
          <div className="space-y-1.5 pb-4">
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No matches found.</p>
            ) : (
              filtered.map((opt) => {
                const checked = values.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggle(opt.value)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left transition-colors cursor-pointer',
                      checked ? 'bg-primary-soft text-primary' : 'hover:bg-muted',
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {opt.avatarText ? (
                        <Avatar className="h-10 w-10 shrink-0">
                          <AvatarFallback>{opt.avatarText}</AvatarFallback>
                        </Avatar>
                      ) : null}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{opt.label}</p>
                        {opt.sublabel ? (
                          <p className="truncate text-xs text-muted-foreground tabular-nums">
                            {opt.sublabel}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border',
                        checked ? 'border-primary bg-primary text-white' : 'border-muted-foreground/40',
                      )}
                    >
                      {checked ? <Check className="h-3.5 w-3.5" /> : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={() => setOpen(false)}>
              Done ({values.length} selected)
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
