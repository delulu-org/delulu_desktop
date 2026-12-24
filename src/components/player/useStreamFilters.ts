import { useCallback, useEffect, useMemo, useState } from 'react';
import type { StreamItem as ShellStreamItem } from '@delulu/shell';
import { parseCoreStream, type RankedStream, type TypedStream } from '../../utils/streamSelector';
import type { DrawerDropdownOption } from './DrawerDropdown';
import {
    DEFAULT_STREAM_FILTERS,
    matchesStreamFilters,
    type StreamFilters,
} from './StreamFilterMenu';

export interface NormalizedStreamItem {
    stream: ShellStreamItem;
    ranked?: RankedStream;
    typed: TypedStream;
    addonName: string;
}

export function useStreamFilterState(
    rankedStreams: RankedStream[],
    availableStreams: ShellStreamItem[],
    isLoadingStreams: boolean,
) {
    const allItems = useMemo<NormalizedStreamItem[]>(() => {
        if (rankedStreams.length > 0) {
            return rankedStreams.map((ranked) => ({
                stream: ranked.stream,
                ranked,
                typed: ranked.typed,
                addonName: ranked.typed.addonName || 'Other',
            }));
        }
        return availableStreams.map((stream) => {
            const typed = parseCoreStream(stream);
            return {
                stream,
                ranked: undefined,
                typed,
                addonName: typed.addonName || 'Other',
            };
        });
    }, [rankedStreams, availableStreams]);

    const addonOptions = useMemo<DrawerDropdownOption<string>[]>(() => {
        const seen = new Set<string>();
        const list: DrawerDropdownOption<string>[] = [{ value: 'All', label: 'All' }];
        for (const item of allItems) {
            if (item.addonName && !seen.has(item.addonName)) {
                seen.add(item.addonName);
                list.push({ value: item.addonName, label: item.addonName });
            }
        }
        return list;
    }, [allItems]);

    const [selectedAddon, setSelectedAddon] = useState<string>('All');
    const [streamFilters, setStreamFilters] = useState<StreamFilters>(DEFAULT_STREAM_FILTERS);

    const filteredItems = useMemo(
        () =>
            allItems.filter((item) => {
                if (selectedAddon !== 'All' && item.addonName !== selectedAddon) return false;
                return matchesStreamFilters(item.typed, streamFilters);
            }),
        [allItems, selectedAddon, streamFilters],
    );

    useEffect(() => {
        if (
            !isLoadingStreams &&
            selectedAddon !== 'All' &&
            !addonOptions.some((opt) => opt.value === selectedAddon)
        ) {
            setSelectedAddon('All');
        }
    }, [isLoadingStreams, selectedAddon, addonOptions]);

    const resetFilters = useCallback(() => {
        setSelectedAddon('All');
        setStreamFilters(DEFAULT_STREAM_FILTERS);
    }, []);

    return {
        allItems,
        addonOptions,
        selectedAddon,
        setSelectedAddon,
        streamFilters,
        setStreamFilters,
        filteredItems,
        resetFilters,
    };
}
