// src/components/modal/userGuideContent.ts

export type UserGuideShortcut = {
    id: string;
    titleKey: string;
    fallback: string;
    keys: string[];
    separator?: '+' | '/';
};

export type GuidePage = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const USER_GUIDE_PAGE_COUNT = 7;
export const USER_GUIDE_AUTO_OPEN_VERSION: string | null = '0.8.2';
