'use client';

import { useState, useMemo } from 'react';
import { useTranslation } from "@/context/i18n.context";
import { GenerateCrudProps } from "./generate-crud.types";
import { DynamicTable } from "../DynamicTable/DynamicTable";
import { useHandlerCrud } from "@/shared/hooks/crud/useHandlerCrud";
import { useModalStore } from "@/shared/store/ui/useModalStore";
import { DynamicRenderForm } from "../DynamicForm/DynamicRenderForm";
import { DeleteAlert } from "./AlertDelete";
import { DynamicFilter } from "./DynamicFilter";
import { Pagination } from "../../molecules/Pagination";
import { Button } from "../../atoms/Button";
import { Plus } from "lucide-react";
import { Text } from "../../atoms/Text";

export function GenerateCrud<T>({
    path,
    fichaComponent,
    handlers,
    title: manualTitle,
    onReload,
    renderCell,
    tabs,
    extraActions,
    userPermits = [],
    openModal: externalOpenModal,
    actionsOverride,
    onTabChange,
}: GenerateCrudProps) {
    const { t } = useTranslation();

    // Active tab state (first tab by default)
    const [activeTabIndex, setActiveTabIndex] = useState(0);
    const activeTab = tabs?.[activeTabIndex];

    // Memoize extraParams to avoid infinite re-renders / request loop
    const extraParams = useMemo(() => activeTab?.queryParam ?? {}, [activeTab]);

    // Use external openModal if provided, otherwise use internal store
    const internalStore = useModalStore();
    const openModal = externalOpenModal ?? internalStore.openModal;
    const closeModal = internalStore.closeModal;

    const {
        actions: apiActions,
        column,
        list,
        page,
        title,
        ChangePage,
        ManagementDelte,
        Reload: InternalReload,
        ManagementSearch,
        currentFilters,
        filterConfig,
        isLoading
    } = useHandlerCrud<T>({
        path: path.list,
        extraParams,
    });

    // Merge API actions with overrides (e.g., hide view/update for archived tab)
    const actions = useMemo(
        () => actionsOverride ? { ...apiActions, ...actionsOverride } : apiActions,
        [apiActions, actionsOverride]
    );

    const Reload = () => {
        InternalReload();
        if (onReload) onReload();
    }

    // ------ PAGINATION CHANGE ------ //
    const HandleNext = () => ChangePage(page.current + 1);
    const HandlePrev = () => ChangePage(page.current - 1);
    const HandleChangePage = (p: number) => ChangePage(p);

    // ------ ACTIONS ------ //
    const HandleAction = (actionKey: string, item: unknown) => {
        const id = (item as { id?: string }).id as string;
        if (actionKey === 'view') ViewExecute(id)
        else if (actionKey === 'update') UpdateExecute(id);
        else if (actionKey === 'delete') ExecuteDelete(id);
    }
    const HandleSearch = () => { }
    const HandleDelete = (id: string) => ManagementDelte(path.delete(id));
    const HandleCreate = () => {
        if (handlers?.create) handlers.create({}, () => { })
        else openModal(<DynamicRenderForm cb={() => { closeModal(); Reload() }} path={path.create} pathSend={path.sendCreate} />);
    }

    const ExecuteDelete = (id: string) => {
        openModal(<DeleteAlert isOpen={true} onClose={() => { closeModal(); Reload() }} onConfirm={() => { HandleDelete(id); Reload() }} />);
    }

    const ViewExecute = (id: string) => {
        fichaComponent(id, ExecuteDelete, UpdateExecute);
    }

    const UpdateExecute = (id: string) => {
        openModal(<DynamicRenderForm cb={() => { closeModal(); Reload() }} path={path.update(id)} />)
    }

    const displayTitle = manualTitle || title;

    // Build extraActions per row, passing openModal so they can open modals
    const renderExtraActions = (item: T) =>
        extraActions ? extraActions(item, openModal, Reload) : null;

    return (
        <section className="mt-2 w-full overflow-hidden rounded-md border border-base-300 bg-base-100">
            {/* Header: title and primary action on one administrative strip */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 px-4 py-3">
                {displayTitle && (
                    <Text variant="h2" className="text-base-content text-base sm:text-lg font-semibold tracking-tight">
                        {t(displayTitle)}
                    </Text>
                )}
                <Button onClick={HandleCreate} variant="primary" size="sm" className="shrink-0">
                    <Plus size={16} />
                    {t('dashboard.entities.common.create')}
                </Button>
            </header>

            {/* Tab bar — underline tabs, only when the consumer declares them */}
            {tabs && tabs.length > 0 && (
                <div className="flex items-center gap-1 border-b border-base-300 bg-base-200/30 px-4">
                    {tabs.map((tab, idx) => (
                        <button
                            key={idx}
                            onClick={() => { setActiveTabIndex(idx); onTabChange?.(idx); }}
                            className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                                activeTabIndex === idx
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-base-content/60 hover:text-base-content'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            )}

            {/* Filter toolbar: filters left, cleared state right */}
            {filterConfig?.fields?.length ? (
                <div className="border-b border-base-300 bg-base-200/30 px-4 py-3">
                    <DynamicFilter
                        config={filterConfig}
                        currentFilters={currentFilters}
                        onFilter={ManagementSearch}
                    />
                </div>
            ) : null}

            {/* Table — full bleed so the grid owns its own edges */}
            <DynamicTable
                tableDef={{
                    columns: column,
                    limit: page.limit,
                    list,
                    title,
                    total: page.totalPages,
                    currentPage: page.current
                }}
                actions={actions}
                isLoading={isLoading}
                renderCell={renderCell}
                handleChangePage={HandleChangePage}
                handleNext={HandleNext}
                handlePrev={HandlePrev}
                handleAction={HandleAction}
                handleSearch={HandleSearch}
                handleCreate={HandleCreate}
                extraActions={renderExtraActions}
            />

            {/* Bottom Pagination */}
            {page.totalPages > 1 && (
                <div className="flex justify-end border-t border-base-300 px-4 py-2">
                    <Pagination
                        currentPage={page.current}
                        totalPages={page.totalPages}
                        handleChangePage={HandleChangePage}
                        handleNext={HandleNext}
                        handlePrev={HandlePrev}
                    />
                </div>
            )}
        </section>
    )
}
