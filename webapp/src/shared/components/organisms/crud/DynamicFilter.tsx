'use client';

import { FilterConfig, FilterField } from "@/types/filter.type";
import { Search, X, Calendar } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { useTranslation } from "@/context/i18n.context";
import { ensureString } from "@/shared/lib/utils";

interface Props {
    config: FilterConfig | null;
    currentFilters: Record<string, unknown>;
    onFilter: (newFilters: Record<string, unknown>) => void;
}

/**
 * Shared constants so every control in the bar has the same height, radius
 * and focus treatment. Alignment comes from the bar, not from each field.
 */
const CONTROL =
    'h-9 w-full rounded-md border border-base-300 bg-base-100 px-3 text-sm text-base-content outline-none transition-colors placeholder:text-base-content/40 hover:border-base-content/25 focus:border-primary focus:ring-2 focus:ring-primary/15';

const LABEL = 'text-[11px] font-semibold uppercase tracking-wider text-base-content/50';

export const DynamicFilter = ({ config, currentFilters, onFilter }: Props) => {
    const { t } = useTranslation();
    const [localFilters, setLocalFilters] = useState<Record<string, unknown>>({});
    const debounceRef = useRef<NodeJS.Timeout | null>(null);

    // Patrón "adjust state when props change" (react.dev): sincroniza los filtros
    // locales cuando cambia la identidad de currentFilters, sin un effect.
    const [prevCurrentFilters, setPrevCurrentFilters] = useState(currentFilters);
    if (currentFilters !== prevCurrentFilters) {
        setPrevCurrentFilters(currentFilters);
        if (currentFilters) {
            setLocalFilters(currentFilters);
        }
    }

    useEffect(() => {
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, []);

    if (!config || !config.fields || config.fields.length === 0) return null;

    const handleChange = (field: FilterField, value: string) => {
        const newFilters = { ...localFilters, [field.name]: value };

        if (value === '' || value === null || value === undefined) {
            delete newFilters[field.name];
        }

        setLocalFilters(newFilters);

        if (debounceRef.current) {
            clearTimeout(debounceRef.current);
        }

        if (field.type === 'search') {
            debounceRef.current = setTimeout(() => {
                onFilter(newFilters);
            }, 500);
        } else {
            onFilter(newFilters);
        }
    };

    const handleSearchSubmit = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (debounceRef.current) clearTimeout(debounceRef.current);
        onFilter(localFilters);
    };

    const handleClear = () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        setLocalFilters({});
        onFilter({});
    };

    return (
        <div className="w-full">
            <form
                onSubmit={handleSearchSubmit}
                className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
            >
                {config.fields.map((field) => (
                    <div
                        key={field.name}
                        className={`flex flex-col gap-1 ${
                            field.type === 'search'
                                ? 'min-w-0 flex-1 basis-64'
                                : 'w-full shrink-0 sm:w-44'
                        }`}
                    >
                        {field.label && (
                            <label htmlFor={`filter-${field.name}`} className={LABEL}>
                                {ensureString(t(field.label))}
                            </label>
                        )}

                        {/* --- TYPE: SEARCH --- */}
                        {field.type === 'search' && (
                            <div className="relative w-full">
                                <Search
                                    size={15}
                                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-base-content/40"
                                />
                                <input
                                    id={`filter-${field.name}`}
                                    type="search"
                                    name={field.name}
                                    placeholder={ensureString(t(field.placeholder || 'Buscar...'))}
                                    value={(localFilters[field.name] as string) || ''}
                                    onChange={(e) => handleChange(field, e.target.value)}
                                    className={`${CONTROL} pl-8 pr-9 [&::-webkit-search-cancel-button]:appearance-none`}
                                />
                                <button
                                    type="submit"
                                    aria-label={ensureString(t('Buscar'))}
                                    className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1.5 text-base-content/40 transition-colors hover:text-primary"
                                >
                                    <Search size={15} />
                                </button>
                            </div>
                        )}

                        {/* --- TYPE: SELECT --- */}
                        {field.type === 'select' && (
                            <select
                                id={`filter-${field.name}`}
                                name={field.name}
                                value={(localFilters[field.name] as string) || ''}
                                onChange={(e) => handleChange(field, e.target.value)}
                                className={`${CONTROL} cursor-pointer pr-8`}
                            >
                                <option value="">{ensureString(t(field.placeholder || 'Todos'))}</option>
                                {field.options?.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {ensureString(t(opt.label))}
                                    </option>
                                ))}
                            </select>
                        )}

                        {/* --- TYPE: DATE --- */}
                        {field.type === 'date' && (
                            <div className="relative w-full">
                                <input
                                    id={`filter-${field.name}`}
                                    type="date"
                                    name={field.name}
                                    value={(localFilters[field.name] as string) || ''}
                                    onChange={(e) => handleChange(field, e.target.value)}
                                    className={CONTROL}
                                />
                                {!localFilters[field.name] && (
                                    <Calendar
                                        size={15}
                                        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-base-content/40"
                                    />
                                )}
                            </div>
                        )}
                    </div>
                ))}

                {/* BOTÓN DE LIMPIAR */}
                {Object.keys(localFilters).length > 0 && (
                    <button
                        type="button"
                        onClick={handleClear}
                        title="Limpiar filtros"
                        aria-label="Limpiar filtros"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-base-300 bg-base-100 text-base-content/50 transition-colors hover:border-error/40 hover:text-error"
                    >
                        <X size={15} />
                    </button>
                )}
            </form>
        </div>
    );
};