import { create } from 'zustand';
import { engineApi, type AccountInfo } from '@delulu/shell';

interface AccountStore {
    account: AccountInfo | null;
    isInitialized: boolean;
    setAccount: (account: AccountInfo | null) => void;
    clearAccount: () => void;
    fetchAccount: () => Promise<AccountInfo | null>;
}

export const useAccountStore = create<AccountStore>((set, get) => ({
    account: null,
    isInitialized: false,
    setAccount: (account) => set({ account, isInitialized: true }),
    clearAccount: () => set({ account: null, isInitialized: true }),
    fetchAccount: async () => {
        try {
            const res = await engineApi.getAccount();
            const acc = res && res.account ? (res.account as unknown as AccountInfo) : null;
            set({ account: acc, isInitialized: true });
            return acc;
        } catch (err) {
            console.warn('[useAccountStore] fetchAccount error:', err);
            return get().account;
        }
    },
}));


